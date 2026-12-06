"use client";

import { Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { CUISINES } from "@/lib/tags";

/**
 * Search + cuisine filter.
 *
 * Uses the shared CUISINES list (it had drifted from the composer's) and keeps
 * existing filters when one changes, so picking a cuisine no longer silently
 * drops the active search term.
 */
export default function SearchBar() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlTerm = searchParams.get("q") ?? "";
  const [term, setTerm] = useState(urlTerm);

  // Re-sync only when the URL's q actually changes (a real navigation), not on
  // every render. Remounting the input on a query change is the cheap way to
  // do this without an effect that calls setState.
  const [syncedTerm, setSyncedTerm] = useState(urlTerm);
  if (urlTerm !== syncedTerm) {
    setSyncedTerm(urlTerm);
    setTerm(urlTerm);
  }

  const activeCuisine = searchParams.get("cuisine");

  function navigate(updates: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === "") params.delete(key);
      else params.set(key, value);
    }
    const queryString = params.toString();
    router.push(queryString ? `/?${queryString}` : "/");
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    navigate({ q: term.trim() || null });
  }

  return (
    <div className="mb-6 space-y-4">
      <form onSubmit={handleSubmit} className="relative" role="search">
        <label htmlFor="feed-search" className="sr-only">
          搜索广场里的评价
        </label>
        <Search
          className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-zinc-400"
          aria-hidden="true"
        />
        <input
          id="feed-search"
          type="search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="搜索评价内容…"
          className="w-full rounded-xl border border-zinc-200 bg-white py-3 pr-20 pl-12 text-zinc-800 placeholder:text-zinc-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!term.trim()}
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg bg-orange-500 px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          搜索
        </button>
      </form>

      <div
        role="group"
        aria-label="按菜系筛选"
        className="scrollbar-hide flex items-center gap-2 overflow-x-auto pb-2"
      >
        <button
          type="button"
          onClick={() => navigate({ cuisine: null })}
          aria-pressed={!activeCuisine}
          className={`rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
            !activeCuisine
              ? "bg-orange-500 text-white"
              : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
          }`}
        >
          全部
        </button>
        {CUISINES.map((cuisine) => (
          <button
            key={cuisine}
            type="button"
            onClick={() => navigate({ cuisine: activeCuisine === cuisine ? null : cuisine })}
            aria-pressed={activeCuisine === cuisine}
            className={`rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
              activeCuisine === cuisine
                ? "bg-orange-500 text-white"
                : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
            }`}
          >
            {cuisine}
          </button>
        ))}
      </div>
    </div>
  );
}
