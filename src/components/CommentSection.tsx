"use client";

import { useState } from "react";
import Link from "next/link";
import { MessageCircle, Send, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { Comment } from "@/types/domain";
import { timeAgo } from "@/lib/format";
import { createComment } from "@/app/actions";
import { fetchComments } from "@/app/feed-actions";

interface CommentSectionProps {
  reviewId: string;
  initialCount: number;
}

/**
 * Comments, loaded on demand.
 *
 * The count is passed in from the feed query instead of being fetched per card
 * on mount. The list itself is fetched only when expanded, so a feed of 20
 * reviews costs zero comment requests until the reader actually opens one.
 */
export default function CommentSection({ reviewId, initialCount }: CommentSectionProps) {
  const [expanded, setExpanded] = useState(false);
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [count, setCount] = useState(initialCount);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<{ userId: string; username: string } | null>(null);

  async function handleExpand() {
    const next = !expanded;
    setExpanded(next);
    if (next && comments === null) {
      setLoading(true);
      try {
        const list = await fetchComments(reviewId);
        setComments(list);
        setCount(list.length);
      } catch {
        toast.error("评论加载失败");
      } finally {
        setLoading(false);
      }
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const content = text.trim();
    if (!content || submitting) return;

    setSubmitting(true);
    const result = await createComment({
      reviewId,
      content,
      replyToUserId: replyTo?.userId ?? null,
    });

    if (!result.ok) {
      toast.error(result.error);
      setSubmitting(false);
      return;
    }

    // Optimistic append: no refetch of the whole list.
    setComments((prev) =>
      prev
        ? [
            ...prev,
            {
              id: `local-${Date.now()}`,
              content,
              createdAt: new Date().toISOString(),
              author: { id: "me", username: "我", avatar_url: null },
              replyToUsername: replyTo?.username ?? null,
            },
          ]
        : prev,
    );
    setCount((c) => c + 1);
    setText("");
    setReplyTo(null);
    setSubmitting(false);
    toast.success(replyTo ? "回复成功" : "评论成功");
  }

  return (
    <section className="mt-3 border-t border-zinc-50 pt-3">
      <button
        type="button"
        onClick={handleExpand}
        aria-expanded={expanded}
        className="flex items-center gap-1.5 text-sm text-zinc-500 transition-colors hover:text-orange-600"
      >
        <MessageCircle className="h-4 w-4" aria-hidden="true" />
        {count > 0 ? `${count} 条评论` : "评论"}
      </button>

      {expanded && (
        <div className="mt-3 space-y-3">
          {loading ? (
            <div className="flex justify-center py-4">
              <Loader2 className="h-5 w-5 animate-spin text-zinc-400" aria-label="加载中" />
            </div>
          ) : comments && comments.length > 0 ? (
            <ul className="space-y-2 rounded-lg bg-zinc-50 p-3">
              {comments.map((comment) => (
                <li key={comment.id} className="text-sm">
                  <button
                    type="button"
                    onClick={() =>
                      setReplyTo({ userId: comment.author.id, username: comment.author.username })
                    }
                    className="block w-full rounded px-2 py-1 text-left transition-colors hover:bg-zinc-100"
                  >
                    <Link
                      href={`/user/${comment.author.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="font-medium text-zinc-900 hover:text-orange-600"
                    >
                      {comment.author.username}
                    </Link>
                    {comment.replyToUsername && (
                      <>
                        <span className="mx-1 text-zinc-500">回复</span>
                        <span className="font-medium text-zinc-900">{comment.replyToUsername}</span>
                      </>
                    )}
                    <span className="text-zinc-500">：</span>
                    <span className="text-zinc-700">{comment.content}</span>
                    <time className="ml-2 text-xs text-zinc-400">{timeAgo(comment.createdAt)}</time>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-2 text-center text-sm text-zinc-500">还没有评论</p>
          )}

          <form onSubmit={handleSubmit} className="flex gap-2">
            <label htmlFor={`comment-${reviewId}`} className="sr-only">
              写评论
            </label>
            <div className="relative flex-1">
              <input
                id={`comment-${reviewId}`}
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={500}
                placeholder={replyTo ? `回复 @${replyTo.username}…` : "说点什么…"}
                className="w-full rounded-lg border border-zinc-200 px-3 py-2 pr-20 text-sm focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
              />
              {replyTo && (
                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-xs text-zinc-500 hover:text-zinc-700"
                >
                  取消回复
                </button>
              )}
            </div>
            <button
              type="submit"
              disabled={!text.trim() || submitting}
              aria-label="发送评论"
              className="rounded-lg bg-orange-500 px-3 py-2 text-white transition-colors hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
