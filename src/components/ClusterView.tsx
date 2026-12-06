"use client";

import { useState, useTransition } from "react";
import { Sparkles, Loader2, TrendingUp, Lightbulb, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/Modal";
import { clusterReviewsAction } from "@/app/actions";
import type { AiResponse } from "@/lib/ai";

/**
 * AI clustering.
 *
 * Loaded dynamically from the page (see page.tsx) so framer-motion is no longer
 * part of the initial bundle for a modal most visitors never open. The action
 * takes no user data any more — it reads the caller's visible reviews
 * server-side, which is both cheaper and impossible to spoof.
 */
export default function ClusterView({ reviewCount }: { reviewCount: number }) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<AiResponse | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();

  function handleAnalyze() {
    if (reviewCount < 3) {
      toast.error("至少需要 3 条评价才能分析");
      return;
    }

    setOpen(true);
    setResult(null);
    setExpanded(null);

    startTransition(async () => {
      const response = await clusterReviewsAction(30);
      if (!response.ok) {
        toast.error(response.error);
        setOpen(false);
        return;
      }
      setResult(response.data as AiResponse);
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={handleAnalyze}
        className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-3 py-1.5 text-sm font-medium text-white transition-all hover:shadow-lg hover:shadow-violet-500/20 active:scale-95"
      >
        <Sparkles className="h-4 w-4" aria-hidden="true" />
        AI 聚类
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="美食聚类分析">
        <div className="p-6">
          {pending && (
            <div
              className="flex flex-col items-center justify-center py-16 text-zinc-500"
              role="status"
            >
              <Loader2 className="h-10 w-10 animate-spin text-violet-500" aria-hidden="true" />
              <p className="mt-4 text-sm">正在分析大家都在吃什么…</p>
            </div>
          )}

          {!pending && result && (
            <div className="space-y-6">
              {result.insights && (
                <div className="rounded-xl border border-orange-100 bg-orange-50 p-4">
                  <p className="flex items-center gap-1.5 text-sm font-medium text-orange-800">
                    <TrendingUp className="h-4 w-4" aria-hidden="true" />
                    {result.insights.topTrend}
                  </p>
                  <p className="mt-1 flex items-start gap-1.5 text-sm text-orange-700">
                    <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    {result.insights.suggestion}
                  </p>
                </div>
              )}

              <ul className="space-y-3">
                {result.clusters.map((cluster, index) => {
                  const isOpen = expanded === index;
                  return (
                    <li
                      key={cluster.name}
                      className="overflow-hidden rounded-xl border border-zinc-100 bg-zinc-50"
                    >
                      <button
                        type="button"
                        onClick={() => setExpanded(isOpen ? null : index)}
                        aria-expanded={isOpen}
                        className="flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-zinc-100"
                      >
                        <span className="text-2xl" aria-hidden="true">
                          {cluster.emoji}
                        </span>
                        <span className="flex-1">
                          <span className="flex items-center gap-2">
                            <span className="font-bold text-zinc-900">{cluster.name}</span>
                            <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs text-violet-700">
                              {cluster.items.length} 条
                            </span>
                          </span>
                          <span className="mt-0.5 block text-sm text-zinc-500">
                            {cluster.description}
                          </span>
                        </span>
                        <ChevronRight
                          className={`h-5 w-5 text-zinc-400 transition-transform ${isOpen ? "rotate-90" : ""}`}
                          aria-hidden="true"
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>

              <p className="text-center text-xs text-zinc-400">
                由 AI 生成 · 分析 {reviewCount} 条评价
              </p>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
