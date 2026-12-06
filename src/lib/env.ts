import { z } from "zod";

/**
 * Single source of truth for runtime configuration.
 *
 * Anything imported from here is validated once at module load, so a missing or
 * malformed variable fails fast and loudly instead of surfacing as a mysterious
 * runtime error deep inside a component.
 */

const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  NEXT_PUBLIC_SITE_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_BAIDU_MAP_AK: z.string().optional(),
});

/**
 * Server-only schema. Never import this type into a client component: the
 * values themselves are read from `process.env` and never serialized.
 */
const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20).optional(),
  AI_API_KEY: z.string().min(10).optional(),
  AI_BASE_URL: z.string().url().default("https://api.siliconflow.cn/v1"),
  AI_MODEL: z.string().default("Qwen/Qwen2.5-7B-Instruct"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

function parse<T extends z.ZodTypeAny>(
  schema: T,
  source: Record<string, string | undefined>,
  scope: string,
): z.infer<T> {
  const result = schema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid ${scope} environment variables:\n${details}`);
  }
  return result.data;
}

/** Public config: safe to reference from client components. */
export const env = parse(
  publicSchema,
  {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_BAIDU_MAP_AK: process.env.NEXT_PUBLIC_BAIDU_MAP_AK,
  },
  "public",
);

/**
 * Server config. Reading this from a client bundle throws, which is exactly the
 * guarantee we want — it makes an accidental secret import a build-time error.
 */
export const serverEnv = new Proxy({} as z.infer<typeof serverSchema>, {
  get(_target, key: string) {
    if (typeof window !== "undefined") {
      throw new Error(
        `serverEnv.${key} was read in the browser. Server config cannot be imported client-side.`,
      );
    }
    return cachedServerEnv[key as keyof z.infer<typeof serverSchema>];
  },
});

const cachedServerEnv = parse(
  serverSchema,
  {
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    AI_API_KEY: process.env.AI_API_KEY,
    AI_BASE_URL: process.env.AI_BASE_URL,
    AI_MODEL: process.env.AI_MODEL,
    NODE_ENV: process.env.NODE_ENV,
  },
  "server",
);

/** True when the running build is meant to talk to a local Supabase stack. */
export const isLocalSupabase =
  env.NEXT_PUBLIC_SUPABASE_URL.includes("127.0.0.1") ||
  env.NEXT_PUBLIC_SUPABASE_URL.includes("localhost");
