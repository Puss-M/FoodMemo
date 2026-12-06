/**
 * Skeleton for the feed. A real skeleton rather than the previous "加载中..."
 * text: it reserves the final layout so the page does not jump when data lands.
 */
export default function Loading() {
  return (
    <div
      className="mx-auto max-w-2xl animate-pulse space-y-4 px-4 py-8"
      aria-busy="true"
      aria-label="加载中"
    >
      <div className="h-8 w-40 rounded-lg bg-zinc-200/70" />
      <div className="h-24 rounded-2xl bg-zinc-200/50" />
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="space-y-3 rounded-2xl border border-zinc-100 bg-white p-5">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-zinc-200/70" />
            <div className="h-3 w-24 rounded bg-zinc-200/70" />
          </div>
          <div className="h-3 w-full rounded bg-zinc-100" />
          <div className="h-3 w-4/5 rounded bg-zinc-100" />
          <div className="aspect-video w-full rounded-lg bg-zinc-100" />
        </div>
      ))}
    </div>
  );
}
