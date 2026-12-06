import { Suspense } from "react";
import Link from "next/link";
import { UtensilsCrossed, Sparkles } from "lucide-react";
import { getAuthenticatedUser, createSupabaseServerClient } from "@/lib/supabase/server";
import { getFeed, getTrendingTags, getTopAuthors } from "@/services/feed";
import { feedQuerySchema } from "@/lib/validation";
import { logger } from "@/lib/logger";
import Navbar from "@/components/Navbar";
import LeftSidebar from "@/components/LeftSidebar";
import RightSidebar from "@/components/RightSidebar";
import MobileNavbar from "@/components/MobileNavbar";
import SearchBar from "@/components/SearchBar";
import Publisher from "@/components/Publisher";
import FeedList from "@/components/FeedList";
import ClusterView from "@/components/ClusterView";

/**
 * Feed page.
 *
 * The entire first page — reviews plus their like counts, comment counts and
 * the viewer's own like/bookmark/follow state — is fetched on the server in one
 * RPC call (`get_feed`). Previously the client made 5N+1 requests for the same
 * screen and rendered *every* review with no pagination.
 *
 * `dynamic` stays on because the feed depends on the caller's session for
 * `liked_by_me` / `following_author`.
 */
export const dynamic = "force-dynamic";

type SearchParams = Promise<{ tag?: string; cuisine?: string; q?: string }>;

export default async function Home({ searchParams }: { searchParams: SearchParams }) {
  const rawParams = await searchParams;
  const user = await getAuthenticatedUser();
  const supabase = await createSupabaseServerClient();

  const parsed = feedQuerySchema.safeParse(rawParams);
  // Explicit annotation: `query` is read for optional filters below, and
  // `{}` from the parse fallback would be inferred as an empty object type.
  const query: { tag?: string; cuisine?: string; q?: string } = parsed.success
    ? { tag: parsed.data.tag, cuisine: parsed.data.cuisine, q: parsed.data.q }
    : {};

  let page;
  let trending: Awaited<ReturnType<typeof getTrendingTags>> = [];
  let topAuthors: Awaited<ReturnType<typeof getTopAuthors>> = [];

  try {
    // Independent reads run concurrently instead of in a waterfall.
    [page, trending, topAuthors] = await Promise.all([
      getFeed(supabase, {
        limit: 20,
        tag: query.tag,
        cuisine: query.cuisine,
        q: query.q,
      }),
      getTrendingTags(supabase, 5),
      getTopAuthors(supabase, 3),
    ]);
  } catch (error) {
    logger.error("home: feed load failed", { error });
    throw error; // handed to error.tsx, which offers a retry
  }

  const heading = query.q
    ? `🔍 "${query.q}"`
    : query.cuisine
      ? `🍜 ${query.cuisine}`
      : query.tag
        ? `🏷️ ${query.tag}`
        : "🔥 实时广场";

  const hasFilter = Boolean(query.tag || query.cuisine || query.q);

  return (
    <main className="min-h-screen bg-zinc-50 lg:bg-stone-50">
      <Navbar currentUser={user} />

      <div className="mx-auto flex max-w-7xl gap-6 px-4 pt-20 pb-28 lg:py-8">
        <LeftSidebar />

        <div className="mx-auto w-full max-w-2xl min-w-0 flex-1">
          <div className="mb-6 flex items-center gap-2">
            <h1 className="text-xl font-bold text-zinc-900">{heading}</h1>
            {hasFilter && (
              <Link href="/" className="ml-2 text-sm text-zinc-500 hover:text-orange-600">
                清除筛选
              </Link>
            )}
            <div className="ml-auto">
              <ClusterView reviewCount={page.items.length} />
            </div>
          </div>

          <SearchBar />

          {user && <Publisher userId={user.id} />}

          <Suspense fallback={null}>
            {page.items.length > 0 ? (
              <FeedList
                initialItems={page.items}
                initialCursor={page.nextCursor}
                query={{ tag: query.tag, cuisine: query.cuisine, q: query.q }}
                currentUserId={user?.id}
              />
            ) : (
              <div className="py-20 text-center text-zinc-500">
                <div className="mx-auto mb-4 flex h-24 w-24 items-center justify-center rounded-full bg-zinc-100">
                  <UtensilsCrossed className="h-10 w-10 text-zinc-300" aria-hidden="true" />
                </div>
                <p className="text-lg font-medium text-zinc-600">
                  {hasFilter ? "没有找到相关的评价" : "还没人动筷子？"}
                </p>
                {!hasFilter && (
                  <p className="mt-2 flex items-center justify-center gap-1 text-sm text-orange-600">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    你来发第一条评价吧
                  </p>
                )}
              </div>
            )}
          </Suspense>
        </div>

        <RightSidebar trending={trending} topAuthors={topAuthors} />
      </div>

      <MobileNavbar />
    </main>
  );
}
