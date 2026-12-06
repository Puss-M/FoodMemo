import { notFound } from "next/navigation";
import { getAuthenticatedUser, createSupabaseServerClient } from "@/lib/supabase/server";
import { getProfile, getUserStats, getAchievements, getFeed } from "@/services/feed";
import { logger } from "@/lib/logger";
import Navbar from "@/components/Navbar";
import LeftSidebar from "@/components/LeftSidebar";
import RightSidebar from "@/components/RightSidebar";
import MobileNavbar from "@/components/MobileNavbar";
import ProfileShell from "@/components/profile/ProfileShell";
import type { FeedReview } from "@/types/domain";

/**
 * Public profile. Shares ProfileShell with /profile.
 *
 * The old version issued seven sequential queries here — including a
 * subquery-then-`in()` for likes that silently counted 0 when the first query
 * failed. Stats now come from a single RPC and reviews from `get_feed`.
 */
export const dynamic = "force-dynamic";

export default async function UserProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getAuthenticatedUser();
  const supabase = await createSupabaseServerClient();

  let profile, stats, achievements, initialReviews: FeedReview[];
  try {
    [profile, stats, achievements, initialReviews] = await Promise.all([
      getProfile(supabase, id),
      getUserStats(supabase, id),
      getAchievements(supabase, id),
      getFeed(supabase, { author: id, limit: 20 }).then((page) => page.items),
    ]);
  } catch (error) {
    logger.error("user profile: load failed", { error, userId: id });
    throw error;
  }

  if (!profile) notFound();

  const isOwner = viewer?.id === id;

  return (
    <main className="min-h-screen bg-zinc-50">
      <Navbar currentUser={viewer} />

      <div className="mx-auto flex max-w-7xl gap-6 px-4 pt-20 lg:py-8">
        <LeftSidebar />

        <div className="mx-auto w-full max-w-2xl min-w-0 flex-1">
          <ProfileShell
            profile={profile}
            stats={stats}
            achievements={achievements}
            inviteCodes={[]}
            initialReviews={initialReviews}
            isOwner={isOwner}
            currentUserId={viewer?.id}
          />
        </div>

        <RightSidebar trending={[]} topAuthors={[]} />
      </div>

      <MobileNavbar />
    </main>
  );
}
