"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Calendar, Settings, Award, UserPlus, UserCheck, Ticket } from "lucide-react";
import type { AchievementWithUnlock, FeedReview, PublicProfile, UserStats } from "@/types/domain";
import { formatDate } from "@/lib/format";
import { toggleFollow } from "@/app/actions";
import { toast } from "sonner";
import ReviewCard from "@/components/ReviewCard";
import FollowsModal from "@/components/FollowsModal";

type InvitationCode = {
  code: string;
  is_used: boolean;
  inviteeUsername: string | null;
};

interface ProfileShellProps {
  profile: PublicProfile;
  stats: UserStats;
  achievements: AchievementWithUnlock[];
  inviteCodes: InvitationCode[];
  initialReviews: FeedReview[];
  isOwner: boolean;
  currentUserId?: string;
  onGenerateInvite?: () => Promise<string | null>;
}

/**
 * The one profile view.
 *
 * Replaces both ProfileView and PublicProfileView, which had drifted into
 * ~300-line near-duplicates (same stats card, same tabs, same achievement wall).
 * Tab content is no longer refetched on switch: the server already supplied the
 * first page of each list, and the shell only re-queries on explicit demand.
 */
export default function ProfileShell({
  profile,
  stats,
  achievements,
  inviteCodes,
  initialReviews,
  isOwner,
  currentUserId,
}: ProfileShellProps) {
  const [reviews, setReviews] = useState(initialReviews);
  const [following, setFollowing] = useState(
    initialReviews.some((r) => r.followingAuthor) || false,
  );
  const [followLoading, setFollowLoading] = useState(false);
  const [modal, setModal] = useState<"followers" | "following" | null>(null);

  async function handleFollow() {
    if (!currentUserId) {
      toast.error("请先登录");
      return;
    }
    setFollowLoading(true);
    const next = !following;
    try {
      const result = await toggleFollow(profile.id, next);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setFollowing(next);
    } finally {
      setFollowLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-zinc-100 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-4">
          <Image
            src={
              profile.avatar_url ??
              `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(profile.username)}`
            }
            alt={`${profile.username} 的头像`}
            width={80}
            height={80}
            className="h-20 w-20 rounded-full bg-zinc-100 object-cover"
          />

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h1 className="truncate text-xl font-bold text-zinc-900">{profile.username}</h1>
                <p className="flex items-center gap-1 text-xs text-zinc-500">
                  <Calendar className="h-3 w-3" aria-hidden="true" />
                  加入于 {formatDate(profile.created_at)}
                </p>
              </div>

              {isOwner ? (
                <Link
                  href="/settings"
                  className="flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-sm text-zinc-700 transition-colors hover:bg-zinc-200"
                >
                  <Settings className="h-4 w-4" aria-hidden="true" />
                  设置
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={handleFollow}
                  disabled={followLoading}
                  aria-pressed={following}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-60 ${
                    following
                      ? "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                      : "bg-orange-500 text-white hover:bg-orange-600"
                  }`}
                >
                  {following ? (
                    <UserCheck className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                  )}
                  {following ? "已关注" : "关注"}
                </button>
              )}
            </div>

            {profile.bio && <p className="mt-2 text-sm text-zinc-600">{profile.bio}</p>}

            <dl className="mt-4 flex gap-6">
              <Stat label="发布" value={stats.totalPosts} />
              <Stat label="获赞" value={stats.totalLikesReceived} />
              <button
                type="button"
                onClick={() => setModal("followers")}
                className="text-left transition-opacity hover:opacity-70"
              >
                <Stat label="粉丝" value={stats.followersCount} />
              </button>
              <button
                type="button"
                onClick={() => setModal("following")}
                className="text-left transition-opacity hover:opacity-70"
              >
                <Stat label="关注" value={stats.followingCount} />
              </button>
            </dl>
          </div>
        </div>
      </section>

      {achievements.length > 0 && (
        <section className="rounded-2xl border border-zinc-100 bg-white p-5 shadow-sm">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-zinc-900">
            <Award className="h-4 w-4 text-amber-500" aria-hidden="true" />
            已解锁成就 · {achievements.length}
          </h2>
          <ul className="flex flex-wrap gap-2">
            {achievements.map(({ achievement, unlockedAt }) => (
              <li
                key={achievement.id}
                title={`${achievement.description}（${formatDate(unlockedAt)}解锁）`}
                className="flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-sm text-amber-900"
              >
                <span aria-hidden="true">{achievement.icon}</span>
                {achievement.title}
              </li>
            ))}
          </ul>
        </section>
      )}

      {isOwner && inviteCodes.length > 0 && (
        <section className="rounded-2xl border border-zinc-100 bg-white p-5 shadow-sm">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-zinc-900">
            <Ticket className="h-4 w-4 text-orange-500" aria-hidden="true" />
            我的邀请码
          </h2>
          <ul className="space-y-2">
            {inviteCodes.map((invite) => (
              <li
                key={invite.code}
                className="flex items-center justify-between rounded-lg bg-zinc-50 px-3 py-2 text-sm"
              >
                <code className="font-mono font-bold tracking-wider text-zinc-900">
                  {invite.code}
                </code>
                <span className="text-xs text-zinc-500">
                  {invite.is_used ? `已被 ${invite.inviteeUsername ?? "某人"} 使用` : "未使用"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="评价列表" className="space-y-4">
        <h2 className="px-1 text-sm font-bold text-zinc-500">评价 · {reviews.length}</h2>
        {reviews.length > 0 ? (
          reviews.map((review) => (
            <ReviewCard
              key={review.id}
              review={review}
              currentUserId={currentUserId}
              onDeleted={(id) => setReviews((prev) => prev.filter((r) => r.id !== id))}
            />
          ))
        ) : (
          <p className="py-16 text-center text-sm text-zinc-500">还没有发布评价</p>
        )}
      </section>

      <FollowsModal
        open={modal !== null}
        type={modal ?? "followers"}
        userId={profile.id}
        onClose={() => setModal(null)}
      />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dd className="text-lg font-bold text-zinc-900">{value}</dd>
      <dt className="text-xs text-zinc-500">{label}</dt>
    </div>
  );
}
