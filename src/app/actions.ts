"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseServerClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { serverEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import {
  commentSchema,
  firstIssue,
  profileUpdateSchema,
  registerSchema,
  reviewSchema,
} from "@/lib/validation";
import type { ActionResult } from "@/types/domain";
import type { Database } from "@/types/database";
import { z } from "zod";

/**
 * Server actions: every mutation the client can invoke.
 *
 * Three rules apply to all of them, and they are non-negotiable:
 *   1. Authenticate with getUser() — never getSession(), which does not verify
 *      the JWT signature and can be forged.
 *   2. Validate the payload with the shared Zod schema before touching the DB.
 *   3. Return a discriminated ActionResult rather than throwing, so the UI can
 *      render a specific message instead of an unhandled rejection.
 *
 * Proxy (src/proxy.ts) refreshes the session cookie, but it is not an
 * authorization boundary: each action re-checks its own caller, because a
 * matcher change can silently drop proxy coverage.
 */

/** Service-role client, used only where RLS cannot express the operation. */
function getAdminClient() {
  if (!serverEnv.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
  }
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    serverEnv.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

/**
 * Register with a single-use invite code.
 *
 * The code is claimed *before* the user is created (consume_invitation_code does
 * an atomic UPDATE ... WHERE is_used = false RETURNING). The previous
 * implementation did SELECT → check → create → UPDATE, which let N concurrent
 * requests with one code all succeed.
 */
export async function register(
  _prev: unknown,
  formData: FormData,
): Promise<ActionResult<{ email: string }>> {
  const parsed = registerSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    username: formData.get("username"),
    inviteCode: formData.get("inviteCode"),
  });

  if (!parsed.success) return { ok: false, ...firstIssue(parsed.error) };

  const { email, password, username, inviteCode } = parsed.data;

  // Deliberately identical message for "unknown", "used" and "malformed":
  // distinct messages turn this endpoint into a code-existence oracle.
  const GENERIC_CODE_ERROR = "邀请码无效或已被使用";

  let admin;
  try {
    admin = getAdminClient();
  } catch (error) {
    logger.error("register: admin client unavailable", { error });
    return { ok: false, error: "服务暂时不可用，请联系管理员" };
  }

  const claim = await admin.rpc("consume_invitation_code", { p_code: inviteCode });
  if (claim.error) {
    logger.error("register: claim failed", { error: claim.error.message });
    return { ok: false, error: GENERIC_CODE_ERROR, field: "inviteCode" };
  }
  if (!claim.data || claim.data.length === 0) {
    return { ok: false, error: GENERIC_CODE_ERROR, field: "inviteCode" };
  }

  const inviterId = claim.data[0]?.generated_by ?? null;

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { username, invited_by: inviterId },
  });

  if (createError || !created.user) {
    // Release the claim so a transient failure does not burn the invite.
    await admin.rpc("release_invitation_code", { p_code: inviteCode });
    logger.warn("register: user creation failed", { message: createError?.message });
    // Do not echo Supabase's message: "User already registered" is an email
    // enumeration oracle.
    return { ok: false, error: "注册失败，请检查信息后重试" };
  }

  await admin.rpc("finalize_invitation_code", {
    p_code: inviteCode,
    p_user_id: created.user.id,
  });

  logger.info("register: success", { userId: created.user.id });
  revalidatePath("/");
  return { ok: true, data: { email } };
}

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

export async function updateProfile(input: {
  username: string;
  bio: string | null;
}): Promise<ActionResult> {
  const user = await getAuthenticatedUser();
  if (!user) return { ok: false, error: "请先登录" };

  const parsed = profileUpdateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, ...firstIssue(parsed.error) };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("profiles")
    .update({ username: parsed.data.username, bio: parsed.data.bio ?? null })
    .eq("id", user.id);

  if (error) {
    logger.error("updateProfile failed", { error: error.message });
    if (error.code === "23514") return { ok: false, error: "用户名长度不符合要求" };
    return { ok: false, error: "保存失败，请重试" };
  }

  revalidatePath("/profile");
  revalidatePath(`/user/${user.id}`);
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Reviews
// ---------------------------------------------------------------------------

export async function createReview(input: {
  content: string;
  tags: string[];
  imageUrls: string[];
  locationName: string | null;
  locationCoords: { lat: number; lng: number } | null;
}): Promise<ActionResult<{ id: string }>> {
  const user = await getAuthenticatedUser();
  if (!user) return { ok: false, error: "请先登录" };

  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return { ok: false, ...firstIssue(parsed.error) };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("reviews")
    .insert({
      user_id: user.id,
      content: parsed.data.content,
      tags: parsed.data.tags,
      image_urls: parsed.data.imageUrls,
      location_name: parsed.data.locationName,
      location_coords: parsed.data.locationCoords,
    })
    .select("id")
    .single();

  if (error) {
    logger.error("createReview failed", { error: error.message, code: error.code });
    return { ok: false, error: "发布失败，请重试" };
  }

  revalidatePath("/");
  revalidatePath(`/user/${user.id}`);
  return { ok: true, data: { id: data.id } };
}

export async function deleteReview(reviewId: string): Promise<ActionResult> {
  const user = await getAuthenticatedUser();
  if (!user) return { ok: false, error: "请先登录" };

  if (!z.uuid().safeParse(reviewId).success) {
    return { ok: false, error: "参数无效" };
  }

  const supabase = await createSupabaseServerClient();
  // The user_id filter is belt-and-braces on top of the RLS DELETE policy; it
  // also turns a silent 0-row "success" into a detectable error.
  const { error, count } = await supabase
    .from("reviews")
    .delete({ count: "exact" })
    .eq("id", reviewId)
    .eq("user_id", user.id);

  if (error) {
    logger.error("deleteReview failed", { error: error.message });
    return { ok: false, error: "删除失败，请重试" };
  }
  if (count === 0) return { ok: false, error: "评价不存在或无权删除" };

  revalidatePath("/");
  revalidatePath(`/user/${user.id}`);
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Social
// ---------------------------------------------------------------------------

export async function toggleLike(
  reviewId: string,
  shouldLike: boolean,
): Promise<ActionResult<{ liked: boolean }>> {
  const user = await getAuthenticatedUser();
  if (!user) return { ok: false, error: "请先登录" };
  if (!z.uuid().safeParse(reviewId).success) return { ok: false, error: "参数无效" };

  const supabase = await createSupabaseServerClient();

  if (shouldLike) {
    const { error } = await supabase
      .from("fm_likes")
      .insert({ user_id: user.id, review_id: reviewId });
    // 23505 = already liked; treat as success so the UI converges.
    if (error && error.code !== "23505") {
      return { ok: false, error: "操作失败" };
    }
  } else {
    const { error } = await supabase
      .from("fm_likes")
      .delete()
      .eq("user_id", user.id)
      .eq("review_id", reviewId);
    if (error) return { ok: false, error: "操作失败" };
  }

  return { ok: true, data: { liked: shouldLike } };
}

export async function toggleBookmark(
  reviewId: string,
  shouldBookmark: boolean,
): Promise<ActionResult<{ bookmarked: boolean }>> {
  const user = await getAuthenticatedUser();
  if (!user) return { ok: false, error: "请先登录" };
  if (!z.uuid().safeParse(reviewId).success) return { ok: false, error: "参数无效" };

  const supabase = await createSupabaseServerClient();

  if (shouldBookmark) {
    const { error } = await supabase
      .from("fm_bookmarks")
      .insert({ user_id: user.id, review_id: reviewId });
    if (error && error.code !== "23505") return { ok: false, error: "操作失败" };
  } else {
    const { error } = await supabase
      .from("fm_bookmarks")
      .delete()
      .eq("user_id", user.id)
      .eq("review_id", reviewId);
    if (error) return { ok: false, error: "操作失败" };
  }

  revalidatePath("/profile");
  return { ok: true, data: { bookmarked: shouldBookmark } };
}

export async function toggleFollow(
  targetUserId: string,
  shouldFollow: boolean,
): Promise<ActionResult<{ following: boolean }>> {
  const user = await getAuthenticatedUser();
  if (!user) return { ok: false, error: "请先登录" };
  if (!z.uuid().safeParse(targetUserId).success) return { ok: false, error: "参数无效" };
  if (user.id === targetUserId) return { ok: false, error: "不能关注自己" };

  const supabase = await createSupabaseServerClient();

  if (shouldFollow) {
    const { error } = await supabase
      .from("follows")
      .insert({ follower_id: user.id, following_id: targetUserId });
    if (error && error.code !== "23505") return { ok: false, error: "操作失败" };
  } else {
    const { error } = await supabase
      .from("follows")
      .delete()
      .eq("follower_id", user.id)
      .eq("following_id", targetUserId);
    if (error) return { ok: false, error: "操作失败" };
  }

  revalidatePath(`/user/${targetUserId}`);
  return { ok: true, data: { following: shouldFollow } };
}

// ---------------------------------------------------------------------------
// Comments
// ---------------------------------------------------------------------------

export async function createComment(input: {
  reviewId: string;
  content: string;
  replyToUserId: string | null;
}): Promise<ActionResult> {
  const user = await getAuthenticatedUser();
  if (!user) return { ok: false, error: "请先登录" };

  const parsed = commentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, ...firstIssue(parsed.error) };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("comments").insert({
    review_id: parsed.data.reviewId,
    user_id: user.id,
    content: parsed.data.content,
    reply_to_user_id: parsed.data.replyToUserId,
  });

  if (error) {
    logger.error("createComment failed", { error: error.message });
    return { ok: false, error: "评论失败，请重试" };
  }

  revalidatePath("/");
  return { ok: true, data: undefined };
}

/** Persist a freshly uploaded avatar URL, after validating it. */
export async function updateAvatarUrl(avatarUrl: string): Promise<ActionResult> {
  const user = await getAuthenticatedUser();
  if (!user) return { ok: false, error: "请先登录" };

  const parsed = z.url().safeParse(avatarUrl);
  if (!parsed.success) return { ok: false, error: "图片地址无效" };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("profiles")
    .update({ avatar_url: parsed.data })
    .eq("id", user.id);

  if (error) {
    logger.error("updateAvatarUrl failed", { error: error.message });
    return { ok: false, error: "保存失败" };
  }

  revalidatePath("/profile");
  revalidatePath(`/user/${user.id}`);
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Invitations
// ---------------------------------------------------------------------------

export async function generateInviteCode(): Promise<ActionResult<{ code: string }>> {
  const user = await getAuthenticatedUser();
  if (!user) return { ok: false, error: "请先登录" };

  // crypto-based draw: Math.random() is not a CSPRNG and reduced the effective
  // entropy of the code.
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no I/O/0/1
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  const code = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("fm_invitation_codes")
    .insert({ code, generated_by: user.id });

  if (error) {
    if (error.code === "23505") return { ok: false, error: "生成冲突，请再试一次" };
    logger.error("generateInviteCode failed", { error: error.message });
    return { ok: false, error: "生成失败，请重试" };
  }

  revalidatePath("/profile");
  return { ok: true, data: { code } };
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export async function signOutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}

// ---------------------------------------------------------------------------
// AI clustering
// ---------------------------------------------------------------------------

/**
 * Cluster the caller's visible reviews into themes.
 *
 * Authenticated on purpose: this action spends money at a third-party LLM API,
 * and the previous version was callable anonymously with no limits, so anyone
 * could drain the key's quota.
 */
export async function clusterReviewsAction(
  limit = 30,
): Promise<ActionResult<{ clusters: unknown[] }>> {
  const user = await getAuthenticatedUser();
  if (!user) return { ok: false, error: "请先登录" };

  if (!serverEnv.AI_API_KEY) {
    return { ok: false, error: "AI 功能未配置" };
  }

  const { clusterContent } = await import("@/lib/ai");
  const supabase = await createSupabaseServerClient();

  const { data: reviews, error } = await supabase
    .from("reviews")
    .select("id, content, tags, location_name")
    .order("created_at", { ascending: false })
    .limit(Math.min(limit, 50));

  if (error) return { ok: false, error: "读取评价失败" };
  if (!reviews || reviews.length < 3) {
    return { ok: false, error: "至少需要 3 条评价才能分析" };
  }

  try {
    const result = await clusterContent(
      reviews.map((r) => ({
        id: r.id,
        content: r.content,
        tags: r.tags,
        location: r.location_name,
      })),
      serverEnv.AI_API_KEY,
      serverEnv.AI_BASE_URL,
      serverEnv.AI_MODEL,
    );
    return { ok: true, data: result };
  } catch (error) {
    logger.error("clusterReviewsAction failed", { error });
    return { ok: false, error: "AI 分析失败，请稍后再试" };
  }
}
