"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

/**
 * Route-level error boundary.
 *
 * There was none before, so any thrown render error (an undefined join, a bad
 * date) blanked the whole app. Next 16 hands us `retry` (newer name for
 * `reset`) so the user can recover without a hard reload.
 */
export default function Error({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error("[route error]", error);
  }, [error]);

  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-50">
        <AlertTriangle className="h-7 w-7 text-red-500" aria-hidden="true" />
      </div>
      <div>
        <h1 className="text-lg font-bold text-zinc-900">页面出了点问题</h1>
        <p className="mt-1 text-sm text-zinc-500">请稍后重试。如果反复出现，请联系管理员。</p>
        {error.digest && (
          <p className="mt-2 font-mono text-xs text-zinc-400">错误编号 {error.digest}</p>
        )}
      </div>
      <button
        onClick={retry}
        className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-orange-600"
      >
        <RotateCcw className="h-4 w-4" aria-hidden="true" />
        重新加载
      </button>
    </main>
  );
}
