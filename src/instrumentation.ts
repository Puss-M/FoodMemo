/**
 * Next.js instrumentation hook — runs once per server process, before requests.
 *
 * This is where server-side observability is wired. Kept dependency-free on
 * purpose: `@vercel/otel` can be dropped in later by adding it inside
 * `register()`, but a portfolio app does not need a collector to demonstrate
 * that it emits structured logs and that it fails loudly on missing config.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { logger } = await import("@/lib/logger");
    logger.info("server starting", {
      nodeEnv: process.env.NODE_ENV,
      // Presence only — never log the values.
      configured: {
        supabase: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
        serviceRole: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
        ai: Boolean(process.env.AI_API_KEY),
      },
    });
  }
}

/**
 * Called for every server-side error that reaches the runtime. Routing these
 * through the logger gives them a consistent shape (JSON in production) instead
 * of interleaving with Next's own console output.
 */
export async function onRequestError(error: unknown, request: { path: string; method: string }) {
  const { logger } = await import("@/lib/logger");
  logger.error("unhandled request error", {
    error,
    path: request.path,
    method: request.method,
  });
}
