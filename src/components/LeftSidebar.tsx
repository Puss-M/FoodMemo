import Link from "next/link";
import Image from "next/image";
import { Utensils, Home, FileText } from "lucide-react";
import { getAuthenticatedUser, createSupabaseServerClient } from "@/lib/supabase/server";
import { getProfile, getUserStats } from "@/services/feed";
import LogoutButton from "@/components/LogoutButton";

/**
 * Desktop sidebar. Server component: profile and stats come down with the page,
 * so there is no loading placeholder and no extra round trips. The stats used to
 * be two separate `count` queries issued from the browser, and the "获赞" number
 * was hardcoded to 0.
 */
export default async function LeftSidebar() {
  const user = await getAuthenticatedUser();
  const supabase = await createSupabaseServerClient();

  const [profile, stats] = user
    ? await Promise.all([getProfile(supabase, user.id), getUserStats(supabase, user.id)])
    : [null, null];

  return (
    <aside className="sticky top-4 hidden h-[calc(100vh-2rem)] w-64 flex-col gap-6 lg:flex">
      <Link
        href="/"
        className="flex items-center gap-2 px-4 py-2 text-2xl font-bold text-orange-600"
      >
        <Utensils className="h-8 w-8" aria-hidden="true" />
        <span>FoodMemo</span>
      </Link>

      <nav aria-label="侧边导航" className="flex-1 space-y-1">
        <Link
          href="/"
          className="flex items-center gap-4 rounded-full bg-orange-50 px-4 py-3 text-lg font-bold text-orange-600"
        >
          <Home className="h-7 w-7" aria-hidden="true" />
          广场首页
        </Link>
        <Link
          href="/guidelines"
          className="flex items-center gap-4 rounded-full px-4 py-3 text-lg font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
        >
          <FileText className="h-7 w-7" aria-hidden="true" />
          用户须知
        </Link>
      </nav>

      <div className="rounded-2xl border border-zinc-100 bg-white p-4 shadow-sm">
        <Link href="/profile" className="mb-4 flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-zinc-100">
            {profile?.avatar_url ? (
              <Image
                src={profile.avatar_url}
                alt=""
                width={48}
                height={48}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="font-bold text-zinc-500">
                {profile?.username?.[0]?.toUpperCase() ?? "U"}
              </span>
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-lg font-bold text-zinc-900">
              {profile?.username ?? "未登录"}
            </span>
            <span className="block text-xs text-zinc-500">
              {profile ? `@${profile.username}` : ""}
            </span>
          </span>
        </Link>

        <dl className="mb-3 flex border-t border-zinc-50 pt-3">
          <div className="flex-1 border-r border-zinc-50 text-center">
            <dd className="text-xl font-bold text-zinc-900">{stats?.totalPosts ?? 0}</dd>
            <dt className="text-xs text-zinc-500">发布</dt>
          </div>
          <div className="flex-1 text-center">
            <dd className="text-xl font-bold text-zinc-900">{stats?.totalLikesReceived ?? 0}</dd>
            <dt className="text-xs text-zinc-500">获赞</dt>
          </div>
        </dl>

        <LogoutButton />
      </div>
    </aside>
  );
}
