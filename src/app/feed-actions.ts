"use server";

import { createSupabaseServerClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { getFeed } from "@/services/feed";
import { feedQuerySchema } from "@/lib/validation";
import { logger } from "@/lib/logger";
import type { FeedPage } from "@/types/domain";

/**
 * Fetch one page of the feed for infinite scroll.
 *
 * This is a server action rather than a route handler so it reuses the same
 * cookie-bound client and the same schema as the initial server render — one
 * query path, one validation path, no duplicated parsing.
 */
export async function fetchFeedPage(input: {
  cursor?: string;
  cursorId?: string;
  tag?: string;
  cuisine?: string;
  q?: string;
  limit?: number;
}): Promise<FeedPage> {
  const user = await getAuthenticatedUser();
  if (!user) throw new Error("unauthorized");

  const parsed = feedQuerySchema.safeParse(input);
  if (!parsed.success) throw new Error("invalid query");

  const supabase = await createSupabaseServerClient();

  try {
    return await getFeed(supabase, {
      limit: parsed.data.limit ?? 20,
      cursor: parsed.data.cursor,
      cursorId: parsed.data.cursorId,
      tag: parsed.data.tag,
      cuisine: parsed.data.cuisine,
      q: parsed.data.q,
    });
  } catch (error) {
    logger.error("fetchFeedPage failed", { error });
    throw new Error("feed fetch failed");
  }
}

/** Comments for one review, fetched only when the reader expands the section. */
export async function fetchComments(reviewId: string) {
  const user = await getAuthenticatedUser();
  if (!user) throw new Error("unauthorized");

  const supabase = await createSupabaseServerClient();
  const { getComments } = await import("@/services/feed");
  return getComments(supabase, reviewId);
}

/** Followers / following lists for the profile modal. */
export async function fetchFollowers(userId: string) {
  const user = await getAuthenticatedUser();
  if (!user) throw new Error("unauthorized");
  const supabase = await createSupabaseServerClient();
  const { getFollowers } = await import("@/services/feed");
  return getFollowers(supabase, userId);
}

export async function fetchFollowing(userId: string) {
  const user = await getAuthenticatedUser();
  if (!user) throw new Error("unauthorized");
  const supabase = await createSupabaseServerClient();
  const { getFollowing } = await import("@/services/feed");
  return getFollowing(supabase, userId);
}
