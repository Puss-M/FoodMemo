# ADR 0002 — Stay on webpack so the PWA plugin keeps working

- **Status:** Accepted
- **Date:** 2026-12-06

## Context

Next.js 16 enables Turbopack by default. This project uses
`@ducanh2912/next-pwa`, which is a **webpack plugin** — it hooks
`webpack(config)` to emit the service worker and precache manifest. Under
Turbopack that hook never runs, so the PWA silently stops being a PWA (the app
still builds; the service worker just is not generated).

There is a Turbopack-native alternative (`@serwist/turbopack`), but it requires
a route handler to serve the worker and is a less-travelled path.

## Decision

Pin the build to webpack:

```json
"dev": "next dev --webpack",
"build": "next build --webpack"
```

## Consequences

- The service worker is generated correctly on every build.
- We lose Turbopack's faster dev builds. For a project this size the difference
  is a few seconds, so the trade is acceptable.
- Dependabot is configured **not** to raise major bumps of
  `@ducanh2912/next-pwa`: a future major could require a Turbopack migration and
  should be a deliberate change, not an automatic PR.
- If we ever migrate, the work is: switch the `dev`/`build` scripts, replace the
  plugin with `@serwist/turbopack` plus `app/serwist/[path]/route.ts`, and delete
  this ADR.

## Note on plugin staleness

`@ducanh2912/next-pwa` has not been released since September 2024. It still
works against Next 16, but the maintenance risk is real. The migration
above is the exit path when it breaks.
