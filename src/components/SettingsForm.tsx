"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Moon, Sun, LogOut, Loader2 } from "lucide-react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { updateProfile } from "@/app/actions";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import AvatarUpload from "@/components/AvatarUpload";
import { usernameSchema } from "@/lib/validation";

interface SettingsFormProps {
  initialUsername: string;
  initialBio: string;
  email: string;
}

export default function SettingsForm({ initialUsername, initialBio, email }: SettingsFormProps) {
  const router = useRouter();
  const { setTheme, resolvedTheme } = useTheme();
  const [username, setUsername] = useState(initialUsername);
  const [bio, setBio] = useState(initialBio);
  const [saving, setSaving] = useState(false);

  // `useTheme` returns undefined until hydration; rendering the toggle only
  // after mount avoids a hydration mismatch without an effect that setStates.
  const [mounted, setMounted] = useState(false);
  if (!mounted && typeof window !== "undefined") {
    // Runs once during the first client render, before the browser paints.
    setMounted(true);
  }

  const isDark = mounted && resolvedTheme === "dark";
  const usernameError =
    username === initialUsername
      ? null
      : (() => {
          const parsed = usernameSchema.safeParse(username);
          return parsed.success ? null : (parsed.error.issues[0]?.message ?? "用户名无效");
        })();

  async function handleSave() {
    const parsed = usernameSchema.safeParse(username);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "用户名无效");
      return;
    }

    setSaving(true);
    const result = await updateProfile({ username: parsed.data, bio: bio.trim() || null });
    setSaving(false);

    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("资料已保存");
    router.refresh();
  }

  async function handleLogout() {
    await getSupabaseBrowserClient().auth.signOut();
    router.push("/login");
    toast.success("已退出登录");
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-900">
      <header className="sticky top-0 z-10 border-b border-zinc-100 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto flex max-w-2xl items-center gap-4 px-4 py-4">
          <Link href="/profile" aria-label="返回个人主页">
            <ArrowLeft className="h-6 w-6 text-zinc-700 dark:text-zinc-300" aria-hidden="true" />
          </Link>
          <h1 className="text-xl font-bold text-zinc-900 dark:text-white">设置</h1>
        </div>
      </header>

      <div className="mx-auto max-w-2xl space-y-6 px-4 py-6">
        <section className="rounded-2xl border border-zinc-100 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-800/50">
          <h2 className="mb-4 text-sm font-bold text-zinc-900 dark:text-white">头像</h2>
          <AvatarUpload />
        </section>

        <section className="space-y-4 rounded-2xl border border-zinc-100 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-800/50">
          <h2 className="text-sm font-bold text-zinc-900 dark:text-white">个人资料</h2>

          <div>
            <label
              htmlFor="username"
              className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              用户名
            </label>
            <input
              id="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              maxLength={20}
              aria-invalid={usernameError ? true : undefined}
              aria-describedby={usernameError ? "username-error" : undefined}
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            />
            {usernameError && (
              <p id="username-error" className="mt-1 text-xs text-red-600">
                {usernameError}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="bio"
              className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              简介
            </label>
            <textarea
              id="bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={160}
              rows={3}
              className="w-full resize-none rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            />
            <p className="mt-1 text-right text-xs text-zinc-400">{bio.length}/160</p>
          </div>

          <div>
            <span className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              邮箱
            </span>
            <p className="rounded-xl bg-zinc-100 px-3 py-2 text-sm text-zinc-500 dark:bg-zinc-900">
              {email}
            </p>
          </div>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving || Boolean(usernameError)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-500 py-2 text-sm font-medium text-white transition-colors hover:bg-orange-600 disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            保存资料
          </button>
        </section>

        <section className="rounded-2xl border border-zinc-100 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-800/50">
          <h2 className="mb-3 text-sm font-bold text-zinc-900 dark:text-white">外观</h2>
          <button
            type="button"
            onClick={() => setTheme(isDark ? "light" : "dark")}
            className="flex w-full items-center justify-between rounded-xl bg-zinc-50 px-4 py-3 text-sm dark:bg-zinc-900"
          >
            <span className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300">
              {isDark ? (
                <Moon className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Sun className="h-4 w-4" aria-hidden="true" />
              )}
              {isDark ? "深色模式" : "浅色模式"}
            </span>
            <span
              role="switch"
              aria-checked={isDark}
              className={`relative h-6 w-11 rounded-full transition-colors ${isDark ? "bg-orange-500" : "bg-zinc-300"}`}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${isDark ? "translate-x-5" : "translate-x-0.5"}`}
              />
            </span>
          </button>
        </section>

        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-50 py-3 text-sm font-medium text-red-600 transition-colors hover:bg-red-100"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          退出登录
        </button>
      </div>
    </div>
  );
}
