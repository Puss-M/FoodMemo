"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { FeedPage, FeedReview } from "@/types/domain";
import { fetchFeedPage } from "@/app/feed-actions";
import ReviewCard from "@/components/ReviewCard";
import { useComposerStore } from "@/store/useComposerStore";

interface FeedListProps {
  initialItems: FeedReview[];
  initialCursor: { createdAt: string; id: string } | null;
  query: { tag?: string; cuisine?: string; q?: string };
  currentUserId?: string;
}

/**
 * Paginated review list.
 *
 * The first page is server-rendered (so it is in the HTML for SEO and first
 * paint); subsequent pages load on scroll through a server action. Before, the
 * feed fetched *every* review in one unbounded query and rendered all of them.
 *
 * Also removes a review from the list locally after deletion rather than
 * calling `window.location.reload()`, which threw away scroll position and was
 * a full re-download.
 */
export default function FeedList({
  initialItems,
  initialCursor,
  query,
  currentUserId,
}: FeedListProps) {
  const [items, setItems] = useState<FeedReview[]>(initialItems);
  const [cursor, setCursor] = useState(initialCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const { setDraft } = useComposerStore();

  const loadMore = useCallback(async () => {
    if (!cursor || loading) return;
    setLoading(true);
    setError(null);
    try {
      const page: FeedPage = await fetchFeedPage({
        ...query,
        cursor: cursor.createdAt,
        cursorId: cursor.id,
      });
      setItems((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        return [...prev, ...page.items.filter((item) => !seen.has(item.id))];
      });
      setCursor(page.nextCursor);
    } catch {
      setError("加载更多失败");
      toast.error("加载更多失败，请重试");
    } finally {
      setLoading(false);
    }
  }, [cursor, loading, query]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !cursor) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadMore();
        }
      },
      { rootMargin: "400px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [cursor, loadMore]);

  function handleDeleted(id: string) {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }

  function handleWithdraw(review: FeedReview) {
    setDraft({
      content: review.content,
      tags: review.tags,
      imageUrls: review.image_urls,
      locationName: review.locationName,
      locationCoords: review.locationCoords,
    });
    toast.success("内容已撤回至编辑栏");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div>
      {items.map((review) => (
        <ReviewCard
          key={review.id}
          review={review}
          currentUserId={currentUserId}
          onDeleted={handleDeleted}
          onWithdraw={handleWithdraw}
        />
      ))}

      <div ref={sentinelRef} className="h-1" />

      {loading && (
        <div className="flex items-center justify-center gap-2 py-6 text-sm text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          加载中…
        </div>
      )}

      {!loading && !cursor && items.length > 0 && (
        <p className="py-8 text-center text-sm text-zinc-400">已经到底啦</p>
      )}

      {error && (
        <div className="pb-6 text-center">
          <button
            type="button"
            onClick={() => void loadMore()}
            className="rounded-lg bg-zinc-100 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-200"
          >
            重试
          </button>
        </div>
      )}
    </div>
  );
}
