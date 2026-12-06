# Architecture

## Shape of the system

```
Browser
  │
  ├─ React 19 client components (interaction only: forms, optimistic toggles)
  │     └─ @supabase/ssr browser client — auth session, storage uploads
  │
  └─ Next.js 16 App Router (server)
        ├─ proxy.ts            session refresh + route gating
        ├─ Server Components   all reads; render the feed page
        ├─ Server Actions      all writes; validate → authorize → mutate
        └─ services/feed.ts    the only place that shapes queries
              │
              └─ Supabase (Postgres + RLS + Storage + Realtime)
                    ├─ tables with deny-by-default RLS
                    ├─ SECURITY INVOKER read models (get_feed, stats, …)
                    └─ SECURITY DEFINER functions (invite claim only)
```

## The three rules

**1. Reads happen on the server; writes happen in server actions.**
A client component fetches data only when the interaction demands it (open a
comment thread, open the followers modal). Everything on first paint is resolved
in the server render, so there is no loading spinner for the main content and no
`useEffect` fetch waterfall.

**2. Authorization is enforced where the request arrives.**
`proxy.ts` refreshes the session and redirects anonymous visitors, but every
server action calls `getUser()` itself. Proxy is a convenience boundary; RLS is
the real one.

**3. One definition per concept.**
Types come from `types/database.ts` (generated). Validation comes from
`lib/validation.ts`. The tag taxonomy comes from `lib/tags.ts`. Formatting comes
from `lib/format.ts`. Duplicating any of these is how the original drifted: the
cuisine list existed in three places and disagreed with itself.

## Request lifecycle for a write

```
form submit
  → server action (src/app/actions.ts)
      → getUser()                          — authenticate
      → zod schema.parse                   — validate
      → supabase (RLS-scoped client)       — authorize + mutate
      → revalidatePath                     — invalidate the cached page
      → ActionResult<T>                    — typed success/failure
  → client shows toast, applies optimistic state
```

`ActionResult` is a discriminated union, so `if (result.ok)` narrows the type and
a forgotten error branch is a compile error instead of a silent failure.

## Data model

| Table                               | Purpose               | Read scope              |
| ----------------------------------- | --------------------- | ----------------------- |
| `profiles`                          | 1:1 with `auth.users` | public                  |
| `reviews`                           | the content           | public                  |
| `comments`                          | threaded replies      | public                  |
| `fm_likes`                          | junction              | counts public, rows own |
| `fm_bookmarks`                      | junction              | **owner only**          |
| `follows`                           | social graph          | public                  |
| `messages`                          | DMs                   | participants only       |
| `fm_invitation_codes`               | the trust chain       | generator only          |
| `achievements`, `user_achievements` | gamification          | public                  |

Every user-owned FK is `ON DELETE CASCADE` to `profiles`, so account deletion
actually deletes data instead of failing on a constraint.

## Migrations

`supabase/migrations/` is the only source of truth, in five files:

1. `baseline_schema` — tables, constraints, indexes
2. `rls_policies` — every policy, with RLS forced on
3. `functions_triggers` — `handle_new_user`, invite claim/release/finalize
4. `read_models` — `get_feed`, `get_user_stats`, `get_trending_tags`, …
5. `storage` — buckets and object policies

`supabase db reset` replays them from zero, then loads `seed.sql`
(achievement catalogue). `scripts/seed-dev.mjs` adds users and reviews through
the admin API, because `auth.users` is owned by Supabase Auth.

The previous state was 26 loose `.sql` files including `NUCLEAR_FIX.sql` and
`SIMPLE_FIX.sql`, several of which contradicted each other and one of which
disabled RLS. Migrations are ordered, idempotent and replayed in CI.

## Testing strategy

| Layer      | Tool                                    | What it proves                                                               |
| ---------- | --------------------------------------- | ---------------------------------------------------------------------------- |
| Unit       | Vitest (48 tests)                       | validation rules, formatting, taxonomy                                       |
| Database   | Vitest against real Postgres (13 tests) | RLS actually blocks, invite claims are atomic, keyset pagination is disjoint |
| End-to-end | Playwright (13 tests)                   | login, publish, like, search, profile, CSP, a11y basics                      |

Vitest cannot render async Server Components, and most of this app is Server
Components — so component behaviour is verified through Playwright against a real
server rather than mocked in jsdom. Coverage thresholds apply only to the unit
layer's own modules; pretending otherwise would report 0% for code that is in
fact exercised by the other two layers.

## Deliberate non-goals

- **Cache Components / PPR.** Incompatible with nonce CSP; the feed is
  personalised per viewer, so caching it would be wrong anyway.
- **A client data-fetching library.** The server render plus one paginated action
  covers the whole app.
- **Offline write queue.** Background Sync is Chromium-only and not Baseline;
  shipping it would be a demo, not a feature.
