# ADR 0004 — Atomic, single-use invitation codes

- **Status:** Accepted
- **Date:** 2026-12-06

## Context

Registration was invite-only, and the code was the whole gate. The original
implementation:

```ts
const { data: code } = await admin.from("fm_invitation_codes").select().eq("code", input).single()
if (code.is_used) return { error: "已被使用" }
await admin.auth.admin.createUser({ ... })
await admin.from("fm_invitation_codes").update({ is_used: true }).eq("code", input)
```

Three problems:

1. **Race condition.** `SELECT` → check → `createUser` → `UPDATE` is
   check-then-act. N concurrent requests with one code all pass the check and all
   get accounts. There is no transaction spanning an HTTP call to the Auth API.
2. **A hardcoded backdoor.** `if (inviteCode === 'SWUFE_VIP') { isGenesisCode = true }`
   bypassed the lookup entirely, was never marked used, and combined with
   `email_confirm: true` gave anyone who knew the string a confirmed account.
3. **An oracle.** `无效的邀请码` vs `该邀请码已被使用` distinguished "does not
   exist" from "exists but used", and raw Supabase errors leaked
   "User already registered".

## Decision

1. `consume_invitation_code(code)` is a `security definer` function doing
   `UPDATE ... WHERE code = $1 AND is_used = false RETURNING generated_by`. The
   row lock serialises concurrent callers; exactly one gets a row back.
2. The claim happens **before** `createUser`. On failure,
   `release_invitation_code(code)` rolls it back, so a transient Auth error does
   not burn the invite.
3. `finalize_invitation_code(code, userId)` binds the new user afterwards.
4. The `SWUFE_VIP` branch is deleted. Genesis codes are ordinary rows with an
   ordinary `used_by` trail.
5. Every code failure returns one message: `邀请码无效或已被使用`.
6. Errors from `createUser` are not echoed to the client.

## Consequences

- `tests/db/rls.test.ts` fires five concurrent claims at one code and asserts
  that the union of returned rows has exactly one element.
- A failed signup leaves the invite usable.
- Codes are generated with `crypto.getRandomValues`, not `Math.random`.

## Note on `email_confirm: true`

The server still creates users pre-confirmed, because the product has no mail
delivery configured and the invite is the trust boundary. That is a deliberate
product decision, not an oversight — if self-service signup is ever added, the
invite requirement and `email_confirm` must both be revisited together.
