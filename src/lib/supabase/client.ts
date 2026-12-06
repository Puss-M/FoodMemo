import { createBrowserClient } from "@supabase/ssr";
import { env } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Browser Supabase client.
 *
 * A single module-level instance is shared by every component. Creating a
 * client inside a component body (the previous pattern, 14 times over) makes it
 * an unstable `useEffect` dependency, so effects re-run on every render.
 */
let client: ReturnType<typeof createBrowserClient<Database>> | undefined;

export function getSupabaseBrowserClient() {
  client ??= createBrowserClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  return client;
}
