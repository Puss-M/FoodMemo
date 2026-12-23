import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";

/**
 * Session refresh + route gating.
 *
 * This is Next.js 16's `proxy.ts` (the old `middleware.ts` convention is
 * deprecated). Supabase access tokens expire after an hour and only the browser
 * client can rotate them on its own; without this file a server-rendered page
 * sees an expired token and bounces a logged-in user to /login.
 *
 * Two deliberate choices:
 *   * `getClaims()` rather than `getSession()` — getSession only decodes the
 *     cookie and cannot detect a forged `sub`.
 *   * Authorization is still enforced per-page and per-action. Proxy is a
 *     convenience boundary, not the security boundary: a matcher edit can drop
 *     it silently.
 */

const PUBLIC_PATHS = ["/login", "/guidelines", "/auth", "/~offline", "/demo"];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          // Auth-cookie responses must never be cached by a CDN or proxy,
          // otherwise one user's session token could be served to another.
          for (const [key, headerValue] of Object.entries(headers ?? {})) {
            response.headers.set(key, headerValue);
          }
        },
      },
    },
  );

  // Refreshing here is what keeps the cookie valid for server components.
  const { data } = await supabase.auth.getClaims();
  const isAuthenticated = Boolean(data?.claims?.sub);

  const { pathname, search } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!isAuthenticated && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    // Preserve the destination so we can bounce back after sign-in, but only
    // for our own relative paths (never an absolute URL — open-redirect).
    url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }

  if (isAuthenticated && pathname === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Everything except static assets and image optimisation. Server Actions
     * are POSTs to the page route, so they stay covered by this matcher.
     */
    "/((?!_next/static|_next/image|favicon.ico|manifest.json|sw\\.js|workbox-.*\\.js|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
