import { notFound } from "next/navigation";
import { getAuthenticatedUser, createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getProfile,
  getUserStats,
  getAchievements,
  getInvitationCodes,
  getFeed,
} from "@/services/feed";
import { logger } from "@/lib/logger";
import Navbar from "@/components/Navbar";
import LeftSidebar from "@/components/LeftSidebar";
import RightSidebar from "@/components/RightSidebar";
import MobileNavbar from "@/components/MobileNavbar";
import ProfileShell from "@/components/profile/ProfileShell";
import type { FeedReview } from "@/types/domain";

/**
 * Own profile (`/profile`).
 *
 * Shares ProfileShell with /user/[id]; the two used to be ~300-line
 * near-identical components that both refetched the same profile, achievements
 * and tab content from the browser. All of it now resolves on the server in one
 * concurrent pass.
 */
export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const viewer = await getAuthenticatedUser();
  if (!viewer) notFound();

  const supabase = await createSupabaseServerClient();

  let profile, stats, achievements, inviteCodes, initialReviews: FeedReview[];
  try {
    [profile, stats, achievements, inviteCodes, initialReviews] = await Promise.all([
      getProfile(supabase, viewer.id),
      getUserStats(supabase, viewer.id),
      getAchievements(supabase, viewer.id),
      getInvitationCodes(supabase, viewer.id),
      getFeed(supabase, { author: viewer.id, limit: 20 }).then((page) => page.items),
    ]);
  } catch (error) {
    logger.error("profile: load failed", { error, userId: viewer.id });
    throw error;
  }

  if (!profile) notFound();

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
            inviteCodes={inviteCodes}
            initialReviews={initialReviews}
            isOwner
            currentUserId={viewer.id}
          />
        </div>

        <RightSidebar trending={[]} topAuthors={[]} />
      </div>

      <MobileNavbar />
    </main>
  );
}
