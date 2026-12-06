"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Heart, Bookmark, MessageCircle, MapPin, Trash2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import type { FeedReview } from "@/types/domain";
import { timeAgo } from "@/lib/format";
import { classifyTag, TAG_STYLES } from "@/lib/tags";
import { toggleLike, toggleBookmark, toggleFollow, deleteReview } from "@/app/actions";
import CommentSection from "@/components/CommentSection";
import ImageLightbox from "@/components/ImageLightbox";

interface ReviewCardProps {
  review: FeedReview;
  currentUserId?: string;
  onDeleted?: (id: string) => void;
  onWithdraw?: (review: FeedReview) => void;
}

/**
 * A single review.
 *
 * Previously each card fired four queries on mount (my like, my bookmark, am I
 * following, total likes) plus one for the comment count — so a 30-item feed was
 * ~151 requests. Every one of those values now arrives with the review itself.
 *
 * Interaction is optimistic: state flips immediately and rolls back if the
 * server action fails, so a like feels instant on a slow connection.
 */
export default function ReviewCard({
  review,
  currentUserId,
  onDeleted,
  onWithdraw,
}: ReviewCardProps) {
  const [liked, setLiked] = useState(review.likedByMe);
  const [likeCount, setLikeCount] = useState(review.likeCount);
  const [bookmarked, setBookmarked] = useState(review.bookmarkedByMe);
  const [following, setFollowing] = useState(review.followingAuthor);
  const [expanded, setExpanded] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const isAuthor = currentUserId === review.user_id;
  const isLong = review.content.length > 200;
  const images = review.image_urls;

  async function handleLike() {
    if (!currentUserId) {
      toast.error("请先登录");
      return;
    }
    const next = !liked;
    setLiked(next);
    setLikeCount((c) => c + (next ? 1 : -1));

    const result = await toggleLike(review.id, next);
    if (!result.ok) {
      setLiked(!next);
      setLikeCount((c) => c + (next ? -1 : 1));
      toast.error(result.error);
    }
  }

  async function handleBookmark() {
    if (!currentUserId) {
      toast.error("请先登录");
      return;
    }
    const next = !bookmarked;
    setBookmarked(next);

    const result = await toggleBookmark(review.id, next);
    if (!result.ok) {
      setBookmarked(!next);
      toast.error(result.error);
    } else {
      toast.success(next ? "已收藏" : "已取消收藏");
    }
  }

  async function handleFollow() {
    if (!currentUserId) {
      toast.error("请先登录");
      return;
    }
    const next = !following;
    setFollowing(next);

    const result = await toggleFollow(review.user_id, next);
    if (!result.ok) {
      setFollowing(!next);
      toast.error(result.error);
    }
  }

  async function handleDelete() {
    if (!confirm("确定要删除这条评价吗？")) return;
    setDeleting(true);
    const result = await deleteReview(review.id);
    if (!result.ok) {
      toast.error(result.error);
      setDeleting(false);
      return;
    }
    toast.success("已删除");
    onDeleted?.(review.id);
  }

  return (
    <article
      className="mb-4 rounded-2xl border border-zinc-100 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
      aria-busy={deleting || undefined}
    >
      <div className="flex gap-4">
        <Link href={`/user/${review.user_id}`} className="shrink-0">
          <Image
            src={
              review.author.avatar_url ??
              `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(review.author.username)}`
            }
            alt={`${review.author.username} 的头像`}
            width={40}
            height={40}
            className="h-10 w-10 rounded-full bg-zinc-100 object-cover"
          />
        </Link>

        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Link
                href={`/user/${review.user_id}`}
                className="truncate font-bold text-zinc-900 hover:text-orange-600"
              >
                {review.author.username}
              </Link>
              <time
                dateTime={review.createdAt}
                title={new Date(review.createdAt).toLocaleString("zh-CN")}
                className="text-xs whitespace-nowrap text-zinc-500"
              >
                · {timeAgo(review.createdAt)}
              </time>
              {review.locationName && (
                <span className="flex items-center gap-0.5 rounded-md bg-orange-50 px-1.5 py-0.5 text-xs text-orange-700">
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  {review.locationName}
                </span>
              )}
            </div>

            {currentUserId && !isAuthor && (
              <button
                type="button"
                onClick={handleFollow}
                aria-pressed={following}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  following
                    ? "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
                    : "bg-orange-500 text-white hover:bg-orange-600"
                }`}
              >
                {following ? "已关注" : "+ 关注"}
              </button>
            )}
          </div>

          <div className="mb-3 text-[15px] leading-relaxed text-zinc-900">
            <p className={!expanded && isLong ? "line-clamp-4" : undefined}>{review.content}</p>
            {isLong && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-expanded={expanded}
                className="mt-1 text-sm font-medium text-orange-600 hover:text-orange-700"
              >
                {expanded ? "收起" : "展开"}
              </button>
            )}
          </div>

          {images.length > 0 && (
            <div
              className={`mt-2 mb-3 grid gap-1 ${
                images.length === 1 ? "" : images.length === 2 ? "grid-cols-2" : "grid-cols-3"
              }`}
            >
              {images.map((url, index) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => setLightboxIndex(index)}
                  aria-label={`查看第 ${index + 1} 张图片`}
                  className={`relative overflow-hidden rounded-lg ${
                    images.length === 1 ? "aspect-video" : "aspect-square"
                  }`}
                >
                  <Image
                    src={url}
                    alt=""
                    fill
                    sizes={images.length === 1 ? "(max-width:768px) 100vw, 600px" : "200px"}
                    className="bg-zinc-50 object-cover"
                  />
                </button>
              ))}
            </div>
          )}

          {lightboxIndex !== null && (
            <ImageLightbox
              images={images}
              initialIndex={lightboxIndex}
              onClose={() => setLightboxIndex(null)}
            />
          )}

          {review.tags.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {review.tags.map((tag) => (
                <li key={tag}>
                  <Link
                    href={`/?tag=${encodeURIComponent(tag)}`}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${TAG_STYLES[classifyTag(tag)]}`}
                  >
                    {tag}
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {currentUserId && (
            <CommentSection reviewId={review.id} initialCount={review.commentCount} />
          )}

          <div className="mt-3 flex items-center justify-between border-t border-zinc-50 pt-2">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={handleLike}
                aria-pressed={liked}
                aria-label={liked ? "取消点赞" : "点赞"}
                className="flex items-center gap-1.5 text-zinc-500 transition-colors hover:text-red-600"
              >
                <Heart
                  className={`h-4 w-4 ${liked ? "scale-110 fill-red-500 text-red-500" : ""}`}
                  aria-hidden="true"
                />
                <span className={`text-xs font-medium ${liked ? "text-red-600" : ""}`}>
                  {likeCount > 0 ? likeCount : "赞"}
                </span>
              </button>

              <button
                type="button"
                onClick={handleBookmark}
                aria-pressed={bookmarked}
                aria-label={bookmarked ? "取消收藏" : "收藏"}
                className="flex items-center gap-1.5 text-zinc-500 transition-colors hover:text-orange-600"
              >
                <Bookmark
                  className={`h-4 w-4 ${bookmarked ? "scale-110 fill-orange-500 text-orange-500" : ""}`}
                  aria-hidden="true"
                />
                <span className={`text-xs font-medium ${bookmarked ? "text-orange-600" : ""}`}>
                  {bookmarked ? "已收藏" : "收藏"}
                </span>
              </button>

              {review.commentCount > 0 && (
                <span className="flex items-center gap-1.5 text-xs text-zinc-500">
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  {review.commentCount}
                </span>
              )}
            </div>

            {isAuthor && (
              <div className="flex items-center gap-1">
                {onWithdraw && (
                  <button
                    type="button"
                    onClick={() => onWithdraw(review)}
                    aria-label="撤回并编辑"
                    title="撤回并编辑"
                    className="p-1 text-zinc-400 transition-colors hover:text-blue-600"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  aria-label="删除评价"
                  title="删除"
                  className="p-1 text-zinc-400 transition-colors hover:text-red-600 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
