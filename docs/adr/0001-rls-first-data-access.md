# ADR 0001 — RLS-first data access, service role as the exception

- **Status:** Accepted
- **Date:** 2026-12-06

## Context

The anon key ships in the browser bundle by design, so anyone can issue
PostgREST requests directly against the database. Before this change the
authorization story was implicit: some tables had policies, `SIMPLE_FIX.sql`
disabled RLS on `profiles`, and several server actions bypassed RLS entirely by
using the service-role key.

That combination is the classic Supabase failure mode: the app _looks_ correct
because the UI hides the buttons, while the API accepts anything.

## Decision

1. **RLS is enabled and forced on every table** exposed through PostgREST
   (`20260101000100_rls_policies.sql`). There is no kill-switch file.
2. **Default deny.** No policy means no access; this is Postgres behaviour, and
   the migration suite asserts it.
3. **Column-level grants** restrict `UPDATE` on `profiles` to
   `username, avatar_url, bio`, so a user cannot rewrite `invited_by` even
   though they own the row.
4. **Service role is confined to two operations** that RLS genuinely cannot
   express in a single request: claiming an invitation code and creating the
   auth user. Both live in `src/app/actions.ts` behind `getAdminClient()`, and
   both are wrapped in `security definer` SQL functions rather than ad-hoc
   queries.
5. **Every server action re-authenticates with `getUser()`**, because proxy
   matchers can be edited without anyone noticing.

## Consequences

- Authorization is enforced at the layer that actually receives the request, not
  the layer that renders the button.
- `tests/db/rls.test.ts` runs against a real Postgres and asserts that a second
  user cannot read another's bookmarks, cannot forge a review, and cannot delete
  someone else's content.
- Adding a table now requires a policy or the feature simply will not work in
  development — the failure is immediate and loud instead of shipping silently.
- `getSession()` is banned for authorization decisions; it only decodes the
  cookie and cannot detect a forged `sub`.

## Alternatives rejected

- **Server-only data access (no client SDK).** Would simplify the model but
  forfeits Supabase Realtime, which the chat feature depends on.
- **A single "can do anything" policy keyed on a JWT claim.** Untestable and
  the blast radius of a mistake is the whole database.
