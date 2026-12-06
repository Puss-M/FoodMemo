import type { Database } from "@/types/database";

/**
 * Domain types.
 *
 * `types/database.ts` is generated and describes Postgres rows. This file
 * describes what the *application* passes around — joined rows, read-model
 * outputs and view models — so components never need `any`.
 */

type Tables = Database["public"]["Tables"];

export type Profile = Tables["profiles"]["Row"];

/**
 * The subset of a profile the app is allowed to hand to a client component.
 *
 * `invited_by` is deliberately excluded: it is relationship data, and the old
 * code passed whole rows (`select('*')`) into client props, which leaked it.
 */
export type PublicProfile = Pick<Profile, "id" | "username" | "avatar_url" | "bio" | "created_at">;
export type ProfileUpdate = Tables["profiles"]["Update"];
export type ReviewRow = Tables["reviews"]["Row"];
export type ReviewInsert = Tables["reviews"]["Insert"];
export type CommentRow = Tables["comments"]["Row"];
export type MessageRow = Tables["messages"]["Row"];
export type Achievement = Tables["achievements"]["Row"];
export type UserAchievementRow = Tables["user_achievements"]["Row"];
export type InvitationCode = Tables["fm_invitation_codes"]["Row"];

/** Coordinates are stored as jsonb; this is the shape the app writes. */
export interface Coords {
  lat: number;
  lng: number;
}

/** A review as rendered in a card: author joined, per-viewer state resolved. */
export interface FeedReview {
  id: string;
  user_id: string;
  content: string;
  image_urls: string[];
  tags: string[];
  locationName: string | null;
  locationCoords: Coords | null;
  createdAt: string;
  author: Pick<Profile, "id" | "username" | "avatar_url">;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  bookmarkedByMe: boolean;
  followingAuthor: boolean;
}

export interface UserStats {
  totalPosts: number;
  totalLikesReceived: number;
  totalBookmarksMade: number;
  followersCount: number;
  followingCount: number;
}

export interface AchievementWithUnlock {
  achievement: Achievement;
  unlockedAt: string;
}

export interface Comment {
  id: string;
  content: string;
  createdAt: string;
  author: Pick<Profile, "id" | "username" | "avatar_url">;
  replyToUsername: string | null;
}

export interface ConversationMessage {
  id: string;
  senderId: string;
  receiverId: string;
  content: string;
  isRead: boolean;
  createdAt: string;
}

export interface ChatTarget {
  id: string;
  username: string;
  avatar_url: string | null;
}

/** Page of feed rows plus the cursor needed to request the next one. */
export interface FeedPage {
  items: FeedReview[];
  nextCursor: { createdAt: string; id: string } | null;
}

/** Every server action returns this discriminated union instead of throwing. */
export type ActionResult<T = void> =
  { ok: true; data: T } | { ok: false; error: string; field?: string };
