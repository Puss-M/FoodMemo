import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type {
  AchievementWithUnlock,
  Coords,
  Comment,
  FeedPage,
  FeedReview,
  InvitationCode,
  PublicProfile,
  UserStats,
} from "@/types/domain";

/**
 * Feed / profile read layer.
 *
 * All Postgres access for server components goes through here so that query
 * shape (pagination, joins, ordering) lives in one place instead of being
 * re-implemented in every page and component.
 *
 * Every function takes an already-authenticated client, which keeps RLS in
 * charge: these helpers cannot widen what the caller is allowed to see.
 */
type Client = SupabaseClient<Database>;

function coordsFromJson(value: unknown): Coords | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Record<string, unknown>;
  const lat = Number(candidate.lat);
  const lng = Number(candidate.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

export interface FeedQuery {
  limit?: number;
  cursor?: string;
  cursorId?: string;
  tag?: string;
  cuisine?: string;
  q?: string;
  author?: string;
}

/**
 * One round trip per page — likes, comment counts, my own like/bookmark/follow
 * state all come back pre-joined. Previously this was 5N+1 requests.
 */
export async function getFeed(client: Client, query: FeedQuery = {}): Promise<FeedPage> {
  const limit = Math.min(Math.max(query.limit ?? 20, 1), 50);

  const { data, error } = await client.rpc("get_feed", {
    p_limit: limit,
    // The generated Args type uses optional (undefined), not nullable.
    p_cursor_time: query.cursor ?? undefined,
    p_cursor_id: query.cursorId ?? undefined,
    p_tag: query.tag ?? undefined,
    p_cuisine: query.cuisine ?? undefined,
    p_search: query.q ?? undefined,
    p_author: query.author ?? undefined,
  });

  if (error) throw new Error(`get_feed failed: ${error.message}`);

  const rows = data ?? [];
  const items: FeedReview[] = rows.map((row) => ({
    id: row.id,
    user_id: row.user_id,
    content: row.content,
    image_urls: row.image_urls ?? [],
    tags: row.tags ?? [],
    locationName: row.location_name,
    locationCoords: coordsFromJson(row.location_coords),
    createdAt: row.created_at,
    author: {
      id: row.user_id,
      username: row.author_username,
      avatar_url: row.author_avatar,
    },
    likeCount: Number(row.like_count ?? 0),
    commentCount: Number(row.comment_count ?? 0),
    likedByMe: row.liked_by_me ?? false,
    bookmarkedByMe: row.bookmarked_by_me ?? false,
    followingAuthor: row.following_author ?? false,
  }));

  const last = rows.at(-1);
  const hasMore = rows.length === limit;

  return {
    items,
    nextCursor: hasMore && last ? { createdAt: last.created_at, id: last.id } : null,
  };
}

export async function getProfile(client: Client, userId: string): Promise<PublicProfile | null> {
  const { data, error } = await client
    .from("profiles")
    .select("id, username, avatar_url, bio, created_at, updated_at")
    .eq("id", userId)
    .maybeSingle();

  if (error) throw new Error(`getProfile failed: ${error.message}`);
  return data;
}

export async function getUserStats(client: Client, userId: string): Promise<UserStats> {
  const { data, error } = await client.rpc("get_user_stats", { p_user_id: userId });
  if (error) throw new Error(`get_user_stats failed: ${error.message}`);

  const row = data?.[0];
  return {
    totalPosts: Number(row?.total_posts ?? 0),
    totalLikesReceived: Number(row?.total_likes_received ?? 0),
    totalBookmarksMade: Number(row?.total_bookmarks_made ?? 0),
    followersCount: Number(row?.followers_count ?? 0),
    followingCount: Number(row?.following_count ?? 0),
  };
}

export async function getAchievements(
  client: Client,
  userId: string,
): Promise<AchievementWithUnlock[]> {
  const { data, error } = await client
    .from("user_achievements")
    .select("unlocked_at, achievements(*)")
    .eq("user_id", userId)
    .order("unlocked_at", { ascending: false });

  if (error) throw new Error(`getAchievements failed: ${error.message}`);

  return (data ?? [])
    .filter((row) => row.achievements !== null)
    .map((row) => ({
      achievement: row.achievements!,
      unlockedAt: row.unlocked_at,
    }));
}

export async function getComments(client: Client, reviewId: string): Promise<Comment[]> {
  const { data, error } = await client
    .from("comments")
    .select(
      "id, content, created_at, user_id, reply_to_user_id, profiles!comments_user_id_fkey(username, avatar_url), reply_to_user:profiles!comments_reply_to_user_id_fkey(username)",
    )
    .eq("review_id", reviewId)
    .order("created_at", { ascending: true })
    .limit(200);

  if (error) throw new Error(`getComments failed: ${error.message}`);

  return (data ?? []).map((row) => ({
    id: row.id,
    content: row.content,
    createdAt: row.created_at,
    author: {
      id: row.user_id,
      username: row.profiles?.username ?? "未知用户",
      avatar_url: row.profiles?.avatar_url ?? null,
    },
    replyToUsername: row.reply_to_user?.username ?? null,
  }));
}

export async function getInvitationCodes(
  client: Client,
  userId: string,
): Promise<(InvitationCode & { inviteeUsername: string | null; inviteeAvatar: string | null })[]> {
  const { data, error } = await client
    .from("fm_invitation_codes")
    .select("*, invitee:profiles!fm_invitation_codes_used_by_fkey(username, avatar_url)")
    .eq("generated_by", userId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`getInvitationCodes failed: ${error.message}`);

  return (data ?? []).map((row) => ({
    ...row,
    inviteeUsername: row.invitee?.username ?? null,
    inviteeAvatar: row.invitee?.avatar_url ?? null,
  }));
}

export async function getTrendingTags(
  client: Client,
  limit = 5,
): Promise<{ tag: string; uses: number }[]> {
  const { data, error } = await client.rpc("get_trending_tags", { p_limit: limit });
  if (error) throw new Error(`get_trending_tags failed: ${error.message}`);
  return (data ?? []).map((row) => ({ tag: row.tag, uses: Number(row.uses) }));
}

export async function getTopAuthors(client: Client, limit = 3) {
  const { data, error } = await client.rpc("get_top_authors", { p_limit: limit });
  if (error) throw new Error(`get_top_authors failed: ${error.message}`);
  return (data ?? []).map((row) => ({
    id: row.user_id,
    username: row.username,
    avatarUrl: row.avatar_url,
    postCount: Number(row.post_count),
  }));
}

export async function getFollowers(client: Client, userId: string) {
  const { data, error } = await client
    .from("follows")
    .select("follower:profiles!follows_follower_id_fkey(id, username, avatar_url)")
    .eq("following_id", userId);

  if (error) throw new Error(`getFollowers failed: ${error.message}`);
  return (data ?? []).map((row) => row.follower).filter((p) => p !== null);
}

export async function getFollowing(client: Client, userId: string) {
  const { data, error } = await client
    .from("follows")
    .select("following:profiles!follows_following_id_fkey(id, username, avatar_url)")
    .eq("follower_id", userId);

  if (error) throw new Error(`getFollowing failed: ${error.message}`);
  return (data ?? []).map((row) => row.following).filter((p) => p !== null);
}
