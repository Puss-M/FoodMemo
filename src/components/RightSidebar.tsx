import Link from "next/link";
import Image from "next/image";
import { TrendingUp, Trophy, Megaphone } from "lucide-react";

interface RightSidebarProps {
  trending: { tag: string; uses: number }[];
  topAuthors: { id: string; username: string; avatarUrl: string | null; postCount: number }[];
}

const TAG_COLORS = [
  "bg-red-50 text-red-700",
  "bg-orange-50 text-orange-700",
  "bg-blue-50 text-blue-700",
  "bg-purple-50 text-purple-700",
  "bg-zinc-100 text-zinc-700",
];

/**
 * Discovery sidebar.
 *
 * These aggregates used to be computed in the browser: the component downloaded
 * the `tags` array of *every* review and the author of every review, then
 * counted in JavaScript — O(all rows) of traffic per page view. They are now
 * single indexed GROUP BY queries executed on the server.
 */
export default function RightSidebar({ trending, topAuthors }: RightSidebarProps) {
  return (
    <aside aria-label="发现" className="sticky top-4 hidden h-fit w-80 flex-col gap-4 lg:flex">
      <h2 className="px-1 text-sm font-bold text-zinc-500">吃货风向标</h2>

      <section className="rounded-2xl border border-zinc-100 bg-white p-4 shadow-sm">
        <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-zinc-900">
          <TrendingUp className="h-4 w-4 text-orange-500" aria-hidden="true" />
          热门标签
        </h3>
        {trending.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {trending.map((item, index) => (
              <li key={item.tag}>
                <Link
                  href={`/?tag=${encodeURIComponent(item.tag)}`}
                  className={`inline-block rounded-full px-3 py-1.5 text-sm font-medium transition-transform hover:scale-105 ${TAG_COLORS[index] ?? TAG_COLORS[4]}`}
                >
                  {item.tag}
                  <span className="ml-1 text-xs opacity-60">{item.uses}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-zinc-500">暂无热门标签</p>
        )}
      </section>

      <section className="rounded-2xl border border-zinc-100 bg-white p-4 shadow-sm">
        <h3 className="mb-4 flex items-center gap-2 text-base font-bold text-zinc-900">
          <Trophy className="h-4 w-4 text-amber-500" aria-hidden="true" />
          活跃吃货榜
        </h3>
        {topAuthors.length > 0 ? (
          <ol className="space-y-4">
            {topAuthors.map((author, index) => (
              <li key={author.id}>
                <Link href={`/user/${author.id}`} className="group flex items-center gap-3">
                  <span className="w-4 text-sm font-bold text-zinc-400">{index + 1}</span>
                  <Image
                    src={
                      author.avatarUrl ??
                      `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(author.username)}`
                    }
                    alt=""
                    width={40}
                    height={40}
                    className="h-10 w-10 rounded-full bg-zinc-100 object-cover ring-2 ring-transparent transition-all group-hover:ring-orange-200"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-zinc-900">
                      {author.username}
                    </span>
                    <span className="block text-xs text-zinc-500">{author.postCount} 条评价</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-zinc-500">暂无数据</p>
        )}
      </section>

      <section className="rounded-2xl border border-orange-100 bg-gradient-to-br from-orange-50 to-amber-50 p-4">
        <h3 className="mb-1 flex items-center gap-2 text-sm font-bold text-orange-900">
          <Megaphone className="h-4 w-4" aria-hidden="true" />
          圈子公告
        </h3>
        <p className="text-xs leading-relaxed text-orange-800/80">
          欢迎分享你的美食体验，帮助更多人避免踩雷。真实评价是这个圈子最重要的东西。
        </p>
      </section>
    </aside>
  );
}
