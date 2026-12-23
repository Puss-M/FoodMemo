"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Heart,
  MessageCircle,
  Share2,
  Star,
  UtensilsCrossed,
  X,
} from "lucide-react";

type Filter = "全部" | "轻食" | "请客" | "夜宵";

function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

interface DemoReview {
  id: string;
  author: string;
  initial: string;
  avatarBg: string;
  badge: string;
  place: string;
  time: string;
  dish: string;
  rating: number;
  content: string;
  images: string[];
  tags: string[];
  category: Exclude<Filter, "全部">;
  likes: number;
  comments: number;
  liked: boolean;
  bookmarked: boolean;
}

const FILTERS: Filter[] = ["全部", "轻食", "请客", "夜宵"];

const INITIAL_REVIEWS: DemoReview[] = [
  {
    id: "r1",
    author: "林小满",
    initial: "满",
    avatarBg: "#d97706",
    badge: "舍友",
    place: "春熙路 · 青禾轻食",
    time: "2 小时前",
    dish: "牛油果鹰嘴豆沙拉碗",
    rating: 4.7,
    content:
      "一碗就饱，而且下午不会犯困。牛油果给得很足，鹰嘴豆是烤过的，酱汁记得选油醋而不是凯撒。工作日下午两点后去不用排队。",
    images: ["/demo/salad.jpg"],
    tags: ["轻食", "回头客", "清爽"],
    category: "轻食",
    likes: 28,
    comments: 6,
    liked: false,
    bookmarked: true,
  },
  {
    id: "r2",
    author: "周野",
    initial: "野",
    avatarBg: "#c2410c",
    badge: "同学",
    place: "建设路 · Forno 小窑炉",
    time: "昨天 20:14",
    dish: "玛格丽特披萨",
    rating: 4.9,
    content:
      "饼边是灵魂，发得刚好，咬下去有气孔和麦香。番茄酱不抢戏，罗勒是上桌才放的。两个人点一张 12 寸加一份沙拉刚刚好，建议提前订位。",
    images: ["/demo/pizza.jpg"],
    tags: ["请客", "约会", "碳水快乐"],
    category: "请客",
    likes: 41,
    comments: 12,
    liked: true,
    bookmarked: false,
  },
  {
    id: "r3",
    author: "阿栗",
    initial: "栗",
    avatarBg: "#9a3412",
    badge: "同事",
    place: "玉林 · 一乐拉面",
    time: "昨天 22:40",
    dish: "豚骨拉面",
    rating: 4.6,
    content:
      "汤底是真的熬了很久，浓但不腻，喝完不口渴。叉烧两片，肥瘦各半。晚上九点后去只要等十分钟，加一份溏心蛋很值。",
    images: ["/demo/ramen.jpg"],
    tags: ["夜宵", "面食", "排队 10 分钟"],
    category: "夜宵",
    likes: 19,
    comments: 4,
    liked: false,
    bookmarked: false,
  },
  {
    id: "r4",
    author: "陈一",
    initial: "一",
    avatarBg: "#b45309",
    badge: "朋友的朋友",
    place: "太古里 · Green Table",
    time: "3 天前",
    dish: "地中海烤蔬菜碗",
    rating: 4.5,
    content:
      "不吃草也能开心。烤南瓜和红椒有焦糖味，酸奶酱很加分。份量偏小，男生可能要点加量版，或者加一份烤肉。",
    images: ["/demo/bowl.jpg"],
    tags: ["轻食", "素食友好", "加量"],
    category: "轻食",
    likes: 15,
    comments: 3,
    liked: false,
    bookmarked: false,
  },
];

function DemoLightbox({
  images,
  alt,
  initialIndex,
  onClose,
}: {
  images: string[];
  alt: string;
  initialIndex: number;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(initialIndex);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") setIndex((i) => (i + 1) % images.length);
      if (event.key === "ArrowLeft") setIndex((i) => (i - 1 + images.length) % images.length);
    };
    const previousOverflow = document.body.style.overflow;
    window.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [images.length, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${alt} 图片预览`}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-4"
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="关闭图片预览"
        className="absolute top-4 right-4 grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
      >
        <X size={20} />
      </button>
      <div className="relative h-[70vh] w-full max-w-md" onClick={(e) => e.stopPropagation()}>
        <Image
          src={images[index]}
          alt={alt}
          fill
          sizes="(max-width: 480px) 100vw, 448px"
          className="rounded-2xl object-contain"
        />
      </div>
      {images.length > 1 && (
        <>
          <button
            type="button"
            aria-label="上一张"
            onClick={(e) => {
              e.stopPropagation();
              setIndex((i) => (i - 1 + images.length) % images.length);
            }}
            className="absolute top-1/2 left-3 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white"
          >
            <ChevronLeft size={20} />
          </button>
          <button
            type="button"
            aria-label="下一张"
            onClick={(e) => {
              e.stopPropagation();
              setIndex((i) => (i + 1) % images.length);
            }}
            className="absolute top-1/2 right-3 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white"
          >
            <ChevronRight size={20} />
          </button>
        </>
      )}
    </div>
  );
}

export default function DemoClient() {
  const [reviews, setReviews] = useState<DemoReview[]>(INITIAL_REVIEWS);
  const [filter, setFilter] = useState<Filter>("全部");
  const [notice, setNotice] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ images: string[]; alt: string } | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    },
    [],
  );

  const visible = useMemo(
    () => (filter === "全部" ? reviews : reviews.filter((review) => review.category === filter)),
    [reviews, filter],
  );

  function showNotice(message: string) {
    setNotice(message);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 3000);
  }

  function toggleLike(id: string) {
    setReviews((prev) =>
      prev.map((review) =>
        review.id === id
          ? { ...review, liked: !review.liked, likes: review.likes + (review.liked ? -1 : 1) }
          : review,
      ),
    );
  }

  function toggleBookmark(id: string) {
    setReviews((prev) =>
      prev.map((review) =>
        review.id === id ? { ...review, bookmarked: !review.bookmarked } : review,
      ),
    );
  }

  return (
    <div className="min-h-dvh bg-[#fbf7f1] text-stone-900">
      <div className="mx-auto w-full max-w-md px-5 pt-6 pb-12">
        <header className="flex items-center justify-between">
          <Link href="/demo" className="flex items-center gap-2.5" aria-label="FoodMemo 访客演示">
            <span className="grid h-9 w-9 place-items-center rounded-[13px] bg-orange-500 text-white shadow-[0_10px_24px_-12px_rgba(234,88,12,0.9)]">
              <UtensilsCrossed size={17} strokeWidth={2} />
            </span>
            <span className="text-[18px] font-semibold tracking-[-0.02em]">FoodMemo</span>
          </Link>
          <Link
            href="/login"
            className="rounded-full border border-orange-200 bg-white px-4 py-2 text-[12px] font-medium text-orange-700 transition-colors hover:bg-orange-50"
          >
            登录 / 加入
          </Link>
        </header>

        <section className="animate-rise relative mt-6 overflow-hidden rounded-[32px] bg-[#2a1c14] px-6 pt-7 pb-7 text-[#fbf3e8] shadow-[0_30px_60px_-34px_rgba(67,32,10,0.8)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-[radial-gradient(circle,rgba(249,115,22,0.55),transparent_65%)]"
          />
          <div className="relative flex items-center justify-between">
            <span className="text-[10.5px] font-medium tracking-[0.18em] text-[#f2c7a2]">
              INVITE-ONLY FOOD CIRCLE
            </span>
            <span className="rounded-full border border-white/15 px-2.5 py-1 text-[10.5px] text-[#f2c7a2]">
              访客演示
            </span>
          </div>
          <h1 className="relative mt-6 text-[34px] leading-[1.14] font-semibold tracking-[-0.04em]">
            只相信
            <br />
            朋友说真话。
          </h1>
          <p className="relative mt-3.5 max-w-[18rem] text-[13px] leading-relaxed text-[#d8c3b2]">
            一个邀请制的熟人美食圈：没有刷榜和水军，只有你认识的人认真吃过之后的真实评价。
          </p>
          <div className="relative mt-6 flex flex-wrap gap-2 text-[11px] text-[#f1dbcb]">
            <span className="rounded-full bg-white/[0.08] px-3 py-1.5">邀请制</span>
            <span className="rounded-full bg-white/[0.08] px-3 py-1.5">熟人信息流</span>
            <span className="rounded-full bg-white/[0.08] px-3 py-1.5">不刷榜</span>
          </div>
        </section>

        <div className="mt-4 flex items-start gap-2 rounded-2xl border border-orange-100 bg-white/70 px-4 py-3 text-[11.5px] leading-relaxed text-stone-500">
          <span className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full bg-orange-400" />
          这是可交互的访客演示：点赞、收藏和筛选都可以点，数据只存在于当前页面，不会写入服务器。
        </div>

        <div className="mt-6 flex items-center justify-between gap-3">
          <h2 className="text-[15px] font-semibold tracking-tight">朋友们最近吃了什么</h2>
          <span className="shrink-0 text-[11.5px] text-stone-400">{visible.length} 条</span>
        </div>

        <div
          className="mt-3 flex gap-2 overflow-x-auto pb-1"
          role="tablist"
          aria-label="按类型筛选演示评价"
        >
          {FILTERS.map((item) => {
            const active = filter === item;
            return (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(item)}
                className={cn(
                  "shrink-0 rounded-full px-4 py-2 text-[12.5px] font-medium transition-all duration-200 active:scale-95",
                  active
                    ? "bg-stone-900 text-[#fbf7f1] shadow-sm"
                    : "border border-orange-100 bg-white text-stone-500 hover:border-orange-200 hover:text-stone-800",
                )}
              >
                {item}
              </button>
            );
          })}
        </div>

        <div className="mt-4 space-y-5">
          {visible.map((review, index) => (
            <article
              key={review.id}
              className="animate-rise overflow-hidden rounded-[28px] border border-orange-100/80 bg-white shadow-[0_22px_50px_-36px_rgba(120,53,15,0.5)]"
              style={{ animationDelay: `${index * 70}ms` }}
            >
              <div className="flex items-center gap-3 px-5 pt-5">
                <span
                  aria-hidden="true"
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-[14px] font-semibold text-white"
                  style={{ backgroundColor: review.avatarBg }}
                >
                  {review.initial}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-[14px] font-semibold text-stone-900">
                      {review.author}
                    </span>
                    <span className="shrink-0 rounded-full bg-orange-50 px-2 py-0.5 text-[10.5px] font-medium text-orange-700">
                      {review.badge}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11.5px] text-stone-400">
                    {review.place} · {review.time}
                  </p>
                </div>
                <span className="flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[12px] font-semibold text-amber-700">
                  <Star size={12} className="fill-amber-500 text-amber-500" aria-hidden="true" />
                  {review.rating.toFixed(1)}
                </span>
              </div>

              <div className="px-5 pt-3.5">
                <h3 className="text-[17px] font-semibold tracking-tight text-stone-900">
                  {review.dish}
                </h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-stone-600">
                  {review.content}
                </p>
              </div>

              <div className="mt-4 px-5">
                <button
                  type="button"
                  onClick={() => setLightbox({ images: review.images, alt: review.dish })}
                  aria-label={`查看 ${review.dish} 的大图`}
                  className="group relative block w-full overflow-hidden rounded-[22px] bg-stone-100"
                >
                  <span className="relative block aspect-[4/3] w-full">
                    <Image
                      src={review.images[0]}
                      alt={review.dish}
                      fill
                      sizes="(max-width: 480px) 100vw, 448px"
                      priority={index === 0}
                      className="object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                    />
                  </span>
                  <span className="absolute top-3 right-3 rounded-full bg-black/45 px-2.5 py-1 text-[10.5px] text-white backdrop-blur-sm">
                    查看大图
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5 px-5 pt-3.5">
                {review.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-[#fbf7f1] px-2.5 py-1 text-[11px] text-stone-500"
                  >
                    #{tag}
                  </span>
                ))}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-orange-50 px-5 py-3.5">
                <div className="flex items-center gap-5">
                  <button
                    type="button"
                    aria-pressed={review.liked}
                    aria-label={review.liked ? `取消喜欢 ${review.dish}` : `喜欢 ${review.dish}`}
                    onClick={() => toggleLike(review.id)}
                    className={cn(
                      "flex items-center gap-1.5 text-[12.5px] transition-colors",
                      review.liked ? "text-rose-500" : "text-stone-500 hover:text-rose-500",
                    )}
                  >
                    <Heart
                      key={String(review.liked)}
                      size={17}
                      className={cn(review.liked && "animate-like-pop fill-current")}
                      aria-hidden="true"
                    />
                    <span className="tabular-nums">{review.likes}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      showNotice("访客演示里评论不会真的发布；登录后就能和朋友聊这家店。")
                    }
                    className="flex items-center gap-1.5 text-[12.5px] text-stone-500 transition-colors hover:text-orange-600"
                    aria-label={`查看 ${review.dish} 的评论`}
                  >
                    <MessageCircle size={17} aria-hidden="true" />
                    <span className="tabular-nums">{review.comments}</span>
                  </button>
                  <button
                    type="button"
                    aria-label="分享"
                    onClick={() => showNotice("演示模式：分享按钮不会真的发送消息。")}
                    className="text-stone-500 transition-colors hover:text-orange-600"
                  >
                    <Share2 size={16} aria-hidden="true" />
                  </button>
                </div>
                <button
                  type="button"
                  aria-pressed={review.bookmarked}
                  aria-label={review.bookmarked ? `取消收藏 ${review.dish}` : `收藏 ${review.dish}`}
                  onClick={() => toggleBookmark(review.id)}
                  className={cn(
                    "grid h-9 w-9 place-items-center rounded-full transition-all duration-200 active:scale-90",
                    review.bookmarked
                      ? "bg-orange-50 text-orange-600"
                      : "text-stone-400 hover:bg-orange-50 hover:text-orange-600",
                  )}
                >
                  <Bookmark
                    size={17}
                    className={cn(review.bookmarked && "fill-current")}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </article>
          ))}
        </div>

        <section className="mt-8 rounded-[28px] border border-orange-100 bg-orange-50/70 p-6 text-center">
          <p className="text-[16px] font-semibold tracking-tight text-stone-900">
            想看看朋友都去了哪？
          </p>
          <p className="mx-auto mt-1.5 max-w-[19rem] text-[12.5px] leading-relaxed text-stone-500">
            FoodMemo 采用邀请制。登录后，你的信息流里只会有你认识的熟人。
          </p>
          <Link
            href="/login"
            className="mt-4 inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-orange-500 px-6 text-[14px] font-medium text-white shadow-[0_18px_36px_-18px_rgba(234,88,12,0.8)] transition-colors hover:bg-orange-600"
          >
            已有账号，去登录
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <p className="mt-3 text-[11px] text-stone-400">
            演示数据仅用于产品展示；食物图片来自 Unsplash。
          </p>
        </section>
      </div>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="animate-rise fixed top-5 left-1/2 z-[80] w-[calc(100%-2.5rem)] max-w-sm -translate-x-1/2 rounded-2xl bg-stone-900 px-4 py-3 text-center text-[12.5px] leading-relaxed text-white shadow-2xl"
        >
          {notice}
        </div>
      )}

      {lightbox && (
        <DemoLightbox
          images={lightbox.images}
          alt={lightbox.alt}
          initialIndex={0}
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
}
