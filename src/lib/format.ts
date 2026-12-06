/**
 * Relative time formatting.
 *
 * There used to be three different `timeAgo` implementations with different
 * thresholds (one had no years, one had no months). Intl.RelativeTimeFormat is
 * used so the wording follows the locale instead of being re-invented.
 */

type Unit = Intl.RelativeTimeFormatUnit;

const DIVISIONS: { amount: number; unit: Unit }[] = [
  { amount: 60, unit: "second" },
  { amount: 60, unit: "minute" },
  { amount: 24, unit: "hour" },
  { amount: 7, unit: "day" },
  { amount: 4.34524, unit: "week" },
  { amount: 12, unit: "month" },
  { amount: Number.POSITIVE_INFINITY, unit: "year" },
];

const rtf = new Intl.RelativeTimeFormat("zh-CN", { numeric: "auto" });

/** "3 分钟前", "昨天", "2 个月前" */
export function timeAgo(input: string | Date, now: Date = new Date()): string {
  const date = typeof input === "string" ? new Date(input) : input;
  const deltaMs = date.getTime() - now.getTime();
  if (Number.isNaN(deltaMs)) return "";

  let duration = deltaMs / 1000; // seconds

  for (const division of DIVISIONS) {
    if (Math.abs(duration) < division.amount) {
      return rtf.format(Math.round(duration), division.unit);
    }
    duration /= division.amount;
  }
  return "";
}

/** Absolute date for tooltips and profile headers. */
export function formatDate(input: string | Date): string {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}

export function formatDateTime(input: string | Date): string {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("zh-CN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
