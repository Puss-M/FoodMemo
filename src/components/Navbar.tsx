"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { LogOut, Utensils } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useEffect, useState } from "react";

interface ProfileLite {
  username: string;
  avatar_url: string | null;
}

/**
 * Mobile top bar.
 *
 * The session arrives as a server prop instead of being refetched with
 * `supabase.auth.getUser()` on mount, which used to cost a round trip on every
 * page before the avatar could render. Only the display fields are fetched
 * client-side, and only once.
 */
export default function Navbar({ currentUser }: { currentUser: User | null }) {
  const router = useRouter();
  const [profile, setProfile] = useState<ProfileLite | null>(null);

  useEffect(() => {
    if (!currentUser) return;
    let cancelled = false;

    void (async () => {
      const supabase = getSupabaseBrowserClient();
      const { data } = await supabase
        .from("profiles")
        .select("username, avatar_url")
        .eq("id", currentUser.id)
        .maybeSingle();
      if (!cancelled) setProfile(data);
    })();

    return () => {
      cancelled = true;
    };
  }, [currentUser]);

  async function handleLogout() {
    await getSupabaseBrowserClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <nav
      aria-label="主导航"
      className="fixed inset-x-0 top-0 z-50 flex h-14 items-center justify-center border-b border-zinc-100 bg-white/80 backdrop-blur-md lg:hidden"
    >
      <div className="flex w-full max-w-2xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold text-orange-600">
          <Utensils className="h-5 w-5" aria-hidden="true" />
          <span>FoodMemo</span>
        </Link>

        <div className="flex items-center gap-3">
          <Link href="/profile" aria-label="我的主页">
            <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-zinc-200">
              {profile?.avatar_url ? (
                <Image
                  src={profile.avatar_url}
                  alt={`${profile.username} 的头像`}
                  width={32}
                  height={32}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-sm font-bold text-zinc-500">
                  {profile?.username?.[0]?.toUpperCase() ?? "U"}
                </span>
              )}
            </span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            aria-label="退出登录"
            className="rounded-full p-2 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
          >
            <LogOut className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </nav>
  );
}
