/**
 * Structured logger.
 *
 * Emits one JSON object per line in production so that log aggregators can
 * index fields directly, and a readable line in development. Deliberately
 * dependency-free: a logging library is not worth a supply-chain link here.
 */

type Level = "debug" | "info" | "warn" | "error";

const LEVEL_WEIGHT: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const MIN_LEVEL: Level = process.env.NODE_ENV === "production" ? "info" : "debug";

const REDACTED_KEYS = /(password|token|secret|key|authorization|cookie|apikey|service_role)/i;

function redact(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[max-depth]";
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack };
  }
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => redact(item, depth + 1));
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, val]) => [
      key,
      REDACTED_KEYS.test(key) ? "[redacted]" : redact(val, depth + 1),
    ]),
  );
}

function emit(level: Level, message: string, context?: Record<string, unknown>) {
  if (LEVEL_WEIGHT[level] < LEVEL_WEIGHT[MIN_LEVEL]) return;

  const payload = {
    level,
    time: new Date().toISOString(),
    message,
    ...(context ? { context: redact(context) } : {}),
  };

  const sink = level === "error" ? console.error : level === "warn" ? console.warn : console.log;

  if (process.env.NODE_ENV === "production") {
    sink(JSON.stringify(payload));
  } else {
    const extra = context ? ` ${JSON.stringify(redact(context))}` : "";
    sink(`[${level}] ${message}${extra}`);
  }
}

export const logger = {
  debug: (message: string, context?: Record<string, unknown>) => emit("debug", message, context),
  info: (message: string, context?: Record<string, unknown>) => emit("info", message, context),
  warn: (message: string, context?: Record<string, unknown>) => emit("warn", message, context),
  error: (message: string, context?: Record<string, unknown>) => emit("error", message, context),
  /** Returns a logger with pre-bound fields, e.g. per-request correlation id. */
  child(bindings: Record<string, unknown>) {
    return {
      debug: (m: string, c?: Record<string, unknown>) => emit("debug", m, { ...bindings, ...c }),
      info: (m: string, c?: Record<string, unknown>) => emit("info", m, { ...bindings, ...c }),
      warn: (m: string, c?: Record<string, unknown>) => emit("warn", m, { ...bindings, ...c }),
      error: (m: string, c?: Record<string, unknown>) => emit("error", m, { ...bindings, ...c }),
    };
  },
};
