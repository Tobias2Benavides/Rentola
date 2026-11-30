# Rentify v4 — what's left

Most of this file was a set of instructions for applying two migrations. Both are
done; see "Already done" at the bottom so nobody re-runs them. What remains:

---

## 1. Raise the DNS TTL at TransIP

- [ ] `rentifyapp.nl`, TTL 300s → 3600s.

300s was set deliberately during the October/November domain migration so a mistake
could be undone within minutes. That window has long passed, and a low TTL now just
means more lookups for no benefit. Pure housekeeping, no deadline.

---

## 2. Legal question for a lawyer — the 14-day withdrawal right

`web/content/legal/en/terms.md` §7 tells renters that on a **trader** listing they get
the 14-day right of withdrawal.

**That may be over-stated.** `art. 6:230p BW` exempts several contract types from the
withdrawal right, including services tied to a specific date or period of performance
— the provision that covers car hire, accommodation and leisure bookings. A
fixed-date short-term item rental may well fall inside that carve-out, in which case
the sentence promises renters a right they do not actually have.

Over-promising a consumer right is the safer direction to be wrong in than denying
one, and it affects nobody today because there are no trader accounts on the platform.
But it is wrong either way. Ask before the first trader signs up.

While you are at it: the terms header still reads
`Registered address: [ADDRESS – TBD]`. The KVK registration will resolve that.

---

## 3. Run the e2e suite

- [ ] `cd web && npm run test:e2e`

It has never been run against migration 021. Needs `.env.local` with the Supabase
credentials plus `TEST_USER_EMAIL` / `TEST_USER_PASSWORD`. Two files are specifically
untested: `web/e2e/lister-status.spec.ts` (new) and the signup-gating test in
`web/e2e/terms-gating.spec.ts` (updated for the second gate).

---

## Already done — do not repeat

Applied to production on **29 November 2026**:

- **Migration 020** (`020_notification_url_rentifyapp.sql`) — run in the SQL Editor
  with the real webhook secret. Notification emails now link to `rentifyapp.nl`
  instead of the dead `rentify.nl`. Verified: the function body contains the new
  domain and neither the placeholder nor the old URL.
- **Migration 021** (`021_account_type_and_student_badge.sql`) — run in the SQL
  Editor. Verified: 8 new `profiles` columns, the `student_verified` guard trigger
  armed, no profile without a declaration, no unearned badges.
- **`SUPABASE_DB_WEBHOOK_SECRET` rotated** in Vercel and redeployed. The old value is
  gone; the current one exists only in Vercel and inside
  `notify_new_notification()`. Rotating it again means re-running 020 with the new
  value — the note on the Vercel variable says so.
- **Dead Vercel domains removed** — `rentify.nl` and `www.rentify.nl` are no longer
  attached to the `rentola-ip42` project.
- **Terms bumped to version 2.** Every existing user gets a one-time re-acceptance
  modal on their next visit. This is intended, not a bug.
