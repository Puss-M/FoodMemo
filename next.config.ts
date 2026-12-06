import type { NextConfig } from "next";
import withPWAInit from "@ducanh2912/next-pwa";

const isDev = process.env.NODE_ENV === "development";

const withPWA = withPWAInit({
  dest: "public",
  register: true,
  disable: isDev,
  workboxOptions: {
    skipWaiting: true,
    clientsClaim: true,
    // Cached storage images are immutable; everything else stays network-first
    // so the feed is never served from a stale HTML shell.
    runtimeCaching: [
      {
        urlPattern: /\/storage\/v1\/object\/public\/.*/i,
        handler: "CacheFirst",
        options: {
          cacheName: "supabase-images",
          expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 },
        },
      },
    ],
  },
});

/**
 * Content-Security-Policy.
 *
 * Chosen without a nonce on purpose: a nonce forces every page to be dynamic
 * and is incompatible with Cache Components / PPR. The trade-off is a looser
 * `script-src` (`'unsafe-inline'`, which Next's inline bootstrap needs without
 * nonce plumbing) — documented here rather than hidden.
 *
 * Every third-party origin is allowlisted explicitly; the map SDK is the reason
 * connect-src/img-src/frame-src look the way they do.
 */
const supabaseOrigin = (() => {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://placeholder.supabase.co";
  try {
    return new URL(raw).origin;
  } catch {
    return "https://placeholder.supabase.co";
  }
})();

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://api.map.baidu.com https://webapi.amap.com`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' blob: data: ${supabaseOrigin} https://api.dicebear.com https://*.bdimg.com https://*.bdstatic.com https://*.amap.com`,
  "font-src 'self' data:",
  `connect-src 'self' ${supabaseOrigin} wss://${new URL(supabaseOrigin).host} https://api.map.baidu.com https://*.bdimg.com https://*.amap.com`,
  "frame-src https://api.map.baidu.com https://*.amap.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
  ...(isDev
    ? []
    : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  reactCompiler: true,

  images: {
    // Next 16 requires an explicit quality allowlist.
    qualities: [75],
    remotePatterns: [
      { protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" },
      { protocol: "http", hostname: "127.0.0.1", pathname: "/storage/v1/object/public/**" },
      { protocol: "https", hostname: "api.dicebear.com", pathname: "/**" },
    ],
  },

  experimental: {
    optimizePackageImports: ["lucide-react"],
  },

  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      {
        // Auth responses must never be cached by an intermediary.
        source: "/login",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
    ];
  },
};

export default withPWA(nextConfig);
