"use client";

import { useReportWebVitals } from "next/web-vitals";

/**
 * Reports Core Web Vitals for the session.
 *
 * Uses `sendBeacon` so the report survives page unload — a plain fetch during
 * visibilitychange is routinely cancelled. The endpoint is our own route, so no
 * third-party analytics dependency is required to demo the wiring.
 */
export default function WebVitalsReporter() {
  useReportWebVitals((metric) => {
    const body = JSON.stringify({
      name: metric.name,
      value: metric.value,
      rating: metric.rating,
      id: metric.id,
      navigationType: metric.navigationType,
    });

    if (navigator.sendBeacon) {
      navigator.sendBeacon("/api/vitals", new Blob([body], { type: "application/json" }));
    } else {
      void fetch("/api/vitals", { method: "POST", body, keepalive: true });
    }
  });

  return null;
}
