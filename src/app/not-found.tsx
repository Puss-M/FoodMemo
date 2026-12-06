import Link from "next/link";
import { UtensilsCrossed } from "lucide-react";

export default function NotFound() {
  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-zinc-100">
        <UtensilsCrossed className="h-7 w-7 text-zinc-400" aria-hidden="true" />
      </div>
      <div>
        <h1 className="text-lg font-bold text-zinc-900">这一桌没有菜</h1>
        <p className="mt-1 text-sm text-zinc-500">你访问的内容不存在或已被删除。</p>
      </div>
      <Link
        href="/"
        className="rounded-xl bg-orange-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-orange-600"
      >
        回到广场
      </Link>
    </main>
  );
}
