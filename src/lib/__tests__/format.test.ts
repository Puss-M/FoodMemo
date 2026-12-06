import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, timeAgo } from "@/lib/format";
import { classifyTag, CUISINES, SCENARIOS, TAG_STYLES } from "@/lib/tags";

describe("timeAgo", () => {
  const now = new Date("2026-01-15T12:00:00Z");

  it("formats seconds", () => {
    expect(timeAgo(new Date("2026-01-15T11:59:30Z"), now)).toContain("秒");
  });

  it("formats minutes", () => {
    expect(timeAgo(new Date("2026-01-15T11:30:00Z"), now)).toContain("分钟");
  });

  it("formats hours", () => {
    expect(timeAgo(new Date("2026-01-15T09:00:00Z"), now)).toContain("小时");
  });

  it("formats days", () => {
    expect(timeAgo(new Date("2026-01-12T12:00:00Z"), now)).toContain("天");
  });

  it("formats months across the old missing branch", () => {
    // The original review-card helper had no month/year branch at all.
    const result = timeAgo(new Date("2025-11-15T12:00:00Z"), now);
    expect(result).toBeTruthy();
  });

  it("formats years", () => {
    expect(timeAgo(new Date("2024-01-15T12:00:00Z"), now)).toContain("年");
  });

  it("returns an empty string for an invalid date", () => {
    expect(timeAgo("not-a-date", now)).toBe("");
  });
});

describe("formatDate", () => {
  it("returns an empty string for an invalid date", () => {
    expect(formatDate("nope")).toBe("");
  });

  it("formats a valid date", () => {
    expect(formatDate("2026-01-15T12:00:00Z")).toMatch(/2026/);
  });
});

describe("tag taxonomy", () => {
  it("classifies a cuisine tag", () => {
    expect(classifyTag(CUISINES[0])).toBe("cuisine");
  });

  it("classifies a scenario tag", () => {
    expect(classifyTag(SCENARIOS[0])).toBe("scenario");
  });

  it("classifies an unknown tag as other", () => {
    expect(classifyTag("随便什么")).toBe("other");
  });

  it("has a style for every kind", () => {
    for (const kind of ["cuisine", "scenario", "preset", "other"] as const) {
      expect(TAG_STYLES[kind]).toBeTruthy();
    }
  });
});

describe("formatDateTime", () => {
  it("formats a valid timestamp", () => {
    const result = formatDateTime("2026-01-15T12:30:00Z");
    expect(result).toBeTruthy();
    expect(result).not.toMatch(/Invalid/);
  });

  it("returns an empty string for an invalid value", () => {
    expect(formatDateTime("nonsense")).toBe("");
  });

  it("accepts a Date instance", () => {
    expect(formatDateTime(new Date("2026-03-01T08:00:00Z"))).toBeTruthy();
  });
});

describe("timeAgo with Date instances and week boundaries", () => {
  const now = new Date("2026-01-15T12:00:00Z");

  it("accepts a Date instance", () => {
    expect(timeAgo(new Date("2026-01-15T11:00:00Z"), now)).toContain("小时");
  });

  it("formats a multi-week gap", () => {
    expect(timeAgo(new Date("2025-12-20T12:00:00Z"), now)).toBeTruthy();
  });

  it("formats a gap within the same day", () => {
    expect(timeAgo(new Date("2026-01-15T11:59:00Z"), now)).toContain("分钟");
  });
});
