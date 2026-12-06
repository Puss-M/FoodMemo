import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Server Supabase client bound to the request's cookie jar.
 *
 * There is deliberately no mock fallback any more. The old version returned a
 * fake client when env vars were missing, which made a misconfigured deploy
 * look like "empty database" instead of failing at startup.
 */
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Server Components cannot write cookies. This is expected: proxy.ts
            // refreshes the session and persists the rotated cookie instead.
          }
        },
      },
    },
  );
}

/**
 * Authoritative authenticated user.
 *
 * `getUser()` verifies the JWT against the Auth server; `getSession()` only
 * decodes the cookie and must never gate authorization. Every server-side
 * guard goes through here.
 */
export async function getAuthenticatedUser() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
}
