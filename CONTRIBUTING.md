# Contributing

## Setup

See the quick start in [README.md](README.md). You need Docker for the local
Supabase stack.

## Before opening a PR

```bash
npm run verify     # typecheck + lint + unit tests
npm run test:db    # needs `npx supabase start`
npm run test:e2e   # needs `npm run db:seed` first
```

CI runs the same commands plus a production build. A red check is a blocker, not
a suggestion.

## Conventions

- **Commit messages** follow [Conventional Commits](https://www.conventionalcommits.org)
  (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`). Enforced by
  commitlint on commit.
- **Schema changes go in migrations.** Never edit a table by hand in the
  dashboard: `supabase/migrations/` is replayed from zero in CI, so an
  out-of-band change is silently lost on the next reset.
- **New tables need an RLS policy.** RLS is forced on every table; a table
  without a policy is unreachable, which is the intended failure mode.
- **New writes go through a server action** in `src/app/actions.ts` (or a
  feature-specific `actions.ts`), never a bare client-side mutation. Each one
  authenticates with `getUser()`, validates with Zod and returns `ActionResult`.
- **No `any`.** ESLint treats it as an error. Types come from
  `src/types/database.ts` (generated) and `src/types/domain.ts`.
- **One definition per concept.** Before adding a list, a formatter or a type,
  check `src/lib/` — it is probably already there.

## Adding a page

1. Server component by default. Fetch through `src/services/`.
2. Add a `loading.tsx` sibling if it does real I/O.
3. Errors bubble to `src/app/error.tsx`; add a route-level one only if the
   failure deserves different copy.

## Adding a database function

1. Put it in the next numbered migration.
2. Use `security invoker` unless it genuinely needs to bypass RLS — and if it
   does, justify it in a comment and restrict `EXECUTE` to `service_role`.
3. Add a test in `tests/db/` that exercises it against real data.
