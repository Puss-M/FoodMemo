import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { z } from "zod";

/**
 * Web Vitals sink.
 *
 * Validated before logging: this endpoint is public, so without a schema an
 * attacker could push arbitrary payloads into the log stream. In a real
 * deployment this would forward to your metrics backend; logging the structured
 * record is enough to demonstrate the pipeline.
 */
const vitalsSchema = z.object({
  name: z.enum(["CLS", "FCP", "INP", "LCP", "TTFB"]),
  value: z.number().finite(),
  rating: z.enum(["good", "needs-improvement", "poor"]).optional(),
  id: z.string().max(64),
  navigationType: z.string().max(32).optional(),
});

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const parsed = vitalsSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  logger.info("web-vital", parsed.data);
  return NextResponse.json({ ok: true });
}
