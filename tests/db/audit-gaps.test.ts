/**
 * Regression tests for the three gaps closed in 20260101000500_close_audit_gaps.
 *
 * These were real dead features, not polish:
 *   - `user_achievements` had a read path and a seeded catalogue but nothing
 *     ever wrote a row, so every achievement wall was permanently empty.
 *   - any authenticated user could mint unlimited invite codes straight through
 *     PostgREST, which made the invite-only gate decorative.
 *   - `messages` was missing from the realtime publication, so the chat
 *     subscription could never fire.
 *
 * Run with: npm run test:db (requires `supabase start`).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/types/database";
import { LOCAL_URL as URL, localKeys } from "./local-supabase";

type Client = SupabaseClient<Database>;

const run = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const email = `gaps-${run}@foodmemo.test`;
const password = "test-password-123";

let admin: Client;
let user: Client;
let userId: string;
let anonKey: string;

beforeAll(async () => {
  const keys = localKeys();
  anonKey = keys.anonKey;
  admin = createClient<Database>(URL, keys.serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { username: `gaps${run}`.slice(0, 28) },
  });
  expect(error).toBeNull();
  userId = data.user!.id;

  user = createClient<Database>(URL, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error: signInError } = await user.auth.signInWithPassword({ email, password });
  expect(signInError).toBeNull();
}, 30_000);

afterAll(async () => {
  if (userId) await admin.auth.admin.deleteUser(userId).catch(() => {});
});

describe("achievement unlocking", () => {
  it("starts with no achievements for a fresh user", async () => {
    const { data } = await admin
      .from("user_achievements")
      .select("achievement_id")
      .eq("user_id", userId);
    expect(data ?? []).toHaveLength(0);
  });

  it("grants first_bite after the first review", async () => {
    const { error } = await user
      .from("reviews")
      .insert({ user_id: userId, content: `achievement probe ${run}` });
    expect(error).toBeNull();

    const { data } = await admin
      .from("user_achievements")
      .select("achievements(code)")
      .eq("user_id", userId);

    const codes = (data ?? []).map(
      (r) => (r as unknown as { achievements: { code: string } | null }).achievements?.code,
    );
    expect(codes).toContain("first_bite");
    // 10 reviews are required for the next tier; one is not enough.
    expect(codes).not.toContain("foodie_10");
  });

  it("credits likes to the review author, not the liker", async () => {
    const { data: rv } = await user
      .from("reviews")
      .insert({ user_id: userId, content: `like target ${run}` })
      .select("id")
      .single();

    // A second user likes it.
    const likerEmail = `liker-${run}@foodmemo.test`;
    const { data: liker } = await admin.auth.admin.createUser({
      email: likerEmail,
      password,
      email_confirm: true,
      user_metadata: { username: `lk${run}`.slice(0, 28) },
    });
    try {
      const likerClient = createClient<Database>(URL, anonKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      await likerClient.auth.signInWithPassword({ email: likerEmail, password });
      await likerClient.from("fm_likes").insert({ user_id: liker!.user!.id, review_id: rv!.id });

      // The author gains nothing at 1 like (liked_10 needs 10), but the trigger
      // must not crash and must not credit the liker.
      const { data: likerAchievements } = await admin
        .from("user_achievements")
        .select("achievement_id")
        .eq("user_id", liker!.user!.id);
      expect(likerAchievements ?? []).toHaveLength(0);
    } finally {
      await admin.auth.admin.deleteUser(liker!.user!.id).catch(() => {});
    }
  });
});

describe("invitation quota", () => {
  it("allows up to 3 live codes then rejects the 4th", async () => {
    const codes = ["AAAAAA01", "AAAAAA02", "AAAAAA03", "AAAAAA04"];
    for (const code of codes.slice(0, 3)) {
      const { error } = await user
        .from("fm_invitation_codes")
        .insert({ code, generated_by: userId });
      expect(error, `inserting ${code} should succeed`).toBeNull();
    }

    const { error } = await user
      .from("fm_invitation_codes")
      .insert({ code: codes[3], generated_by: userId });
    expect(error, "the 4th live code must breach the quota").not.toBeNull();
  });

  it("frees a slot once a code is consumed", async () => {
    const live = await user
      .from("fm_invitation_codes")
      .select("code")
      .eq("generated_by", userId)
      .eq("is_used", false);
    const first = live.data![0].code;

    const { error: consumeError } = await admin.rpc("consume_invitation_code", {
      p_code: first,
    });
    expect(consumeError).toBeNull();

    const { error } = await user
      .from("fm_invitation_codes")
      .insert({ code: "AAAAAA05", generated_by: userId });
    expect(error).toBeNull();
  });
});

describe("realtime publication", () => {
  it("includes public.messages so postgres_changes can fire", async () => {
    const { data, error } = await user.rpc("list_realtime_tables");
    expect(error).toBeNull();
    const names = (data ?? []).map((r) => (r as unknown as { tablename: string }).tablename);
    expect(names).toContain("messages");
  });
});
