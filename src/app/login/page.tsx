"use client";

import { useState, useTransition, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Loader2,
  Lock,
  Mail,
  KeyRound,
  AlertCircle,
  User,
  UtensilsCrossed,
  ArrowRight,
} from "lucide-react";
import { toast } from "sonner";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { register } from "@/app/actions";
import { loginSchema, registerSchema } from "@/lib/validation";

/**
 * Login / register form.
 *
 * Validation runs against the *same* Zod schema the server action uses, so the
 * client shows errors inline instead of waiting for a round trip — and the two
 * can never disagree about what is valid.
 */
function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const prefillCode = searchParams.get("code")?.toUpperCase() ?? "";
  const nextPath = searchParams.get("next");
  const [mode, setMode] = useState<"login" | "register">(prefillCode ? "register" : "login");
  const [form, setForm] = useState({
    email: "",
    password: "",
    username: "",
    inviteCode: prefillCode,
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loading = busy || isPending;

  function update(key: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleLogin() {
    const parsed = loginSchema.safeParse({ email: form.email, password: form.password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "请检查输入");
      return;
    }

    const { error: authError } = await getSupabaseBrowserClient().auth.signInWithPassword(
      parsed.data,
    );
    if (authError) {
      // Supabase returns the same message for wrong password and unknown user,
      // so this does not leak account existence.
      setError("邮箱或密码不正确");
      return;
    }

    toast.success("登录成功");
    const target = nextPath && nextPath.startsWith("/") ? nextPath : "/";
    startTransition(() => {
      router.replace(target);
      router.refresh();
    });
  }

  async function handleRegister() {
    const parsed = registerSchema.safeParse({
      email: form.email,
      password: form.password,
      username: form.username,
      inviteCode: form.inviteCode,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "请检查输入");
      return;
    }

    const formData = new FormData();
    formData.set("email", parsed.data.email);
    formData.set("password", parsed.data.password);
    formData.set("username", parsed.data.username);
    formData.set("inviteCode", parsed.data.inviteCode);

    const result = await register(null, formData);
    if (!result.ok) {
      setError(result.error);
      return;
    }

    const { error: signInError } = await getSupabaseBrowserClient().auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });
    if (signInError) {
      setError("注册成功，请手动登录");
      setMode("login");
      return;
    }

    toast.success("注册成功，欢迎加入");
    startTransition(() => {
      router.replace("/");
      router.refresh();
    });
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (loading) return;
    setError(null);
    setBusy(true);
    try {
      await (mode === "login" ? handleLogin() : handleRegister());
    } catch (err) {
      setError(err instanceof Error ? err.message : "发生未知错误");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#fbf7f1] p-4">
      <div className="w-full max-w-md rounded-[28px] border border-orange-100/80 bg-white p-7 shadow-[0_28px_60px_-36px_rgba(120,53,15,0.4)]">
        <div className="mb-7 flex flex-col items-center text-center">
          <span className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-orange-500 text-white shadow-[0_14px_28px_-14px_rgba(234,88,12,0.85)]">
            <UtensilsCrossed className="h-5 w-5" aria-hidden="true" />
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">FoodMemo</h1>
          <p className="mt-1.5 text-sm text-zinc-500">
            {mode === "register" ? "使用邀请码加入内部美食圈" : "只有真话的美食圈 · 欢迎回来"}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {error && (
            <p
              role="alert"
              className="flex items-center gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {error}
            </p>
          )}

          {mode === "register" && (
            <>
              <Field
                id="inviteCode"
                label="邀请码"
                icon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
                value={form.inviteCode}
                onChange={(v) => update("inviteCode", v.toUpperCase())}
                placeholder="6-12 位邀请码"
                autoComplete="off"
              />
              <Field
                id="username"
                label="用户名"
                icon={<User className="h-4 w-4" aria-hidden="true" />}
                value={form.username}
                onChange={(v) => update("username", v)}
                placeholder="大家怎么称呼你"
                autoComplete="nickname"
              />
            </>
          )}

          <Field
            id="email"
            label="邮箱"
            type="email"
            icon={<Mail className="h-4 w-4" aria-hidden="true" />}
            value={form.email}
            onChange={(v) => update("email", v)}
            placeholder="name@example.com"
            autoComplete="email"
          />

          <Field
            id="password"
            label="密码"
            type="password"
            icon={<Lock className="h-4 w-4" aria-hidden="true" />}
            value={form.password}
            onChange={(v) => update("password", v)}
            placeholder={mode === "register" ? "至少 8 位，含字母和数字" : "••••••••"}
            autoComplete={mode === "register" ? "new-password" : "current-password"}
          />

          <button
            type="submit"
            disabled={loading}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-orange-500 py-2.5 font-medium text-white shadow-lg shadow-orange-500/20 transition-colors hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {mode === "register" ? "注册账号" : "登录"}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => {
              setMode(mode === "login" ? "register" : "login");
              setError(null);
            }}
            className="text-sm text-zinc-500 transition-colors hover:text-zinc-800"
          >
            {mode === "login" ? "没有账号？使用邀请码注册" : "已有账号？去登录"}
          </button>
        </div>

        <div className="mt-4 text-center">
          <Link href="/guidelines" className="text-xs text-orange-600 hover:text-orange-700">
            查看用户须知 & 社区公约
          </Link>
        </div>

        <div className="mt-5 border-t border-orange-50 pt-5">
          <Link
            href="/demo"
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-orange-200 bg-orange-50/60 px-4 py-2.5 text-sm font-medium text-orange-700 transition-colors hover:bg-orange-50"
          >
            先逛逛访客演示
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <p className="mt-2 text-center text-[11px] text-zinc-400">
            无需登录 · 示例数据，不会写入服务器
          </p>
        </div>
      </div>
    </div>
  );
}

function Field({
  id,
  label,
  icon,
  value,
  onChange,
  placeholder,
  type = "text",
  autoComplete,
}: {
  id: string;
  label: string;
  icon: React.ReactNode;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  autoComplete?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 ml-1 block text-xs font-medium text-zinc-600">
        {label}
      </label>
      <div className="relative">
        <span className="absolute top-1/2 left-3 -translate-y-1/2 text-zinc-400">{icon}</span>
        <input
          id={id}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2 pr-4 pl-10 transition-all placeholder:text-zinc-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
        />
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-zinc-50 text-zinc-500">
          加载中…
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
