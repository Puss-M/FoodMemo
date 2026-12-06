# ADR 0003 — Keyset pagination and SQL read models for the feed

- **Status:** Accepted
- **Date:** 2026-12-06

## Context

The original feed did `select('*').order('created_at')` with no limit, and each
card then fetched four more things on mount: whether _I_ liked it, whether _I_
bookmarked it, whether _I_ follow the author, and the total like count. A fifth
query fetched the comment count.

For a feed of N reviews that is `5N + 1` HTTP requests per page view, plus two
full-table scans in the sidebar that downloaded every tag and every author to
count them in JavaScript.

## Decision

1. **`get_feed(...)`** returns a page of reviews with `like_count`,
   `comment_count`, `liked_by_me`, `bookmarked_by_me` and `following_author`
   already joined, in one query.
2. **Keyset pagination** on `(created_at, id)` instead of `OFFSET`. It is stable
   under concurrent inserts and uses the index; `range()` would re-scan.
3. **`get_user_stats`, `get_trending_tags`, `get_top_authors`** aggregate in
   Postgres, replacing client-side counting.
4. All read models are `security invoker`, so RLS still applies. A `security
definer` function here would be a privilege-escalation hole in the read path.

## Consequences

- A feed page view costs 3 queries regardless of how many reviews are on screen
  (page + trending tags + top authors), down from `5N + 3`.
- The first page is server-rendered, so it is in the HTML for first paint; later
  pages stream in through a server action on scroll.
- The client no longer needs a data-fetching library for this screen.
- `tests/db/rls.test.ts` asserts the read model returns the right counts _and_
  that the cursor returns a disjoint second page.

## Alternatives rejected

- **Client-side cache (SWR / React Query).** Would remove duplicate requests but
  not the `N+1`: every card still needs its own query. It also pushes
  authorization-shaped data into the browser.
- **`OFFSET` pagination.** Simple, but drifts when rows are inserted and degrades
  linearly.
