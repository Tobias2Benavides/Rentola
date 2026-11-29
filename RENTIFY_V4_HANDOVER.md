# Rentify v4 — things only you can do

Two short jobs. Both need your logged-in dashboards, so they can't be done from the repo.

---

## 1. Apply migration 020 — fixes dead notification-email links

**Why this matters:** migration `020_notification_url_rentifyapp.sql` is in the repo but has
never been run against the database. The live `notify_new_notification()` function still points
at `https://rentify.nl/api/notifications/send-email`, and `rentify.nl` no longer resolves at all.
Every notification email the app sends therefore links somewhere dead — a real rental-request
email from 9 Oct 2026 linked to `https://rentify.nl/rentals/<uuid>`. Running this fixes it.

**Where to get the secret:** `SUPABASE_DB_WEBHOOK_SECRET`, as already set in the Vercel
environment variables for the `rentola-ip42` project (Settings → Environment Variables). It must
match exactly, character for character — the `/api/notifications/send-email` route compares the
`x-webhook-secret` header against it and returns 401 on any mismatch. Don't generate a new one,
and don't commit it anywhere.

**How to run it:** Supabase Dashboard → SQL Editor → New query. Paste the block below, replace
`PASTE_THE_SECRET_HERE` (and nothing else) with the real value, then Run.

```sql
create or replace function public.notify_new_notification()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
    perform net.http_post(
        url := 'https://rentifyapp.nl/api/notifications/send-email',
        body := jsonb_build_object('record', to_jsonb(new)),
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'x-webhook-secret', 'PASTE_THE_SECRET_HERE'   -- <<< replace this one string
        ),
        timeout_milliseconds := 5000
    );
    return new;
end;
$$;
```

That's the whole migration. The `notification_emails` trigger already exists from migration 010
and keeps working — replacing the function it calls is enough, so there is no trigger to recreate
and nothing to drop first.

**To check it worked:** trigger any notification (send yourself a rental request from a second
account) and confirm the email arrives with a `rentifyapp.nl` link.

---

## 2. Apply migration 021 — trader declaration + student badge

`supabase/migrations/021_account_type_and_student_badge.sql` is new in this branch and also needs
running. It contains no secrets, so paste it into the SQL Editor as-is, unchanged.

Run it **before** this branch is merged and deployed — the signup page writes `account_type` from
the first moment it is live, and the listing pages read it.

---

## 3. Dashboard clicks — Vercel and DNS

Short checklist, nothing in the repo depends on these:

- [ ] **Vercel** — in the `rentola-ip42` project, Settings → Domains, remove the dead `rentify.nl`
      and `www.rentify.nl` domains. They can never resolve again (the registration is gone), so
      they only clutter the domain list and make the project look misconfigured.
- [ ] **TransIP** — raise the DNS TTL for `rentifyapp.nl` from 300s to something normal (3600s is
      fine). 300s was set deliberately during the migration so mistakes could be undone quickly;
      that window has passed and a low TTL just means more lookups.
- [ ] **Supabase** — Authentication → URL Configuration, confirm the redirect allow-list matches
      `supabase/config.toml` (now `https://rentifyapp.nl` and `https://rentifyapp.nl/auth/callback`).
      The background notes say this was already done on 19 Nov; worth a glance while you're there.

---

## 4. Read the terms change before it ships

`web/content/legal/en/terms.md` §7 has been rewritten. The old text asserted flatly that every
lister is a private individual — which was never verified and, now that traders can declare
themselves, would be false. The new text says status is declared per lister and shown on each
listing.

This is legal copy carrying a statutory obligation (`art. 6:230m lid 3 BW`). Read it yourself
before it goes live. `CURRENT_TERMS_VERSION` has been bumped to 2, so every existing user gets a
blocking re-acceptance modal on their next visit — which is the intended behaviour for a change
of this kind, but it does mean the wording is the first thing your users will see.
