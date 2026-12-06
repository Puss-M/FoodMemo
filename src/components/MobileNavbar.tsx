"use client";

import Link from "next/link";
import { Home, Plus, User } from "lucide-react";

/**
 * Mobile bottom navigation.
 *
 * The "+" button used to dispatch a custom window event that the publisher
 * listened for — an untyped, undiscoverable coupling. It now scrolls to and
 * focuses the composer through a stable DOM id.
 */
export default function MobileNavbar() {
  function focusComposer() {
    const trigger = document.getElementById("composer-trigger");
    trigger?.scrollIntoView({ behavior: "smooth", block: "center" });
    trigger?.focus();
  }

  return (
    <nav
      aria-label="底部导航"
      className="fixed inset-x-0 bottom-0 z-40 flex h-16 items-center justify-around border-t border-zinc-100 bg-white/90 backdrop-blur-md lg:hidden"
    >
      <Link href="/" className="flex flex-col items-center gap-0.5 text-orange-600">
        <Home className="h-6 w-6" aria-hidden="true" />
        <span className="text-[10px]">广场</span>
      </Link>

      <button
        type="button"
        onClick={focusComposer}
        aria-label="发布评价"
        className="flex h-11 w-11 items-center justify-center rounded-full bg-orange-500 text-white shadow-lg shadow-orange-500/30"
      >
        <Plus className="h-6 w-6" aria-hidden="true" />
      </button>

      <Link href="/profile" className="flex flex-col items-center gap-0.5 text-zinc-500">
        <User className="h-6 w-6" aria-hidden="true" />
        <span className="text-[10px]">我的</span>
      </Link>
    </nav>
  );
}
