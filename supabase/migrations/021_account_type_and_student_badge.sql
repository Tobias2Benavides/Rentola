-- ============================================================
-- Migration: 021_account_type_and_student_badge.sql
-- Two per-profile attributes that both end up displayed on a listing,
-- so they share one migration rather than two:
--
-- 1. account_type -- the lister's own declaration of whether they rent
--    out as a private individual or in the course of a business. Under
--    art. 6:230m lid 3 BW (the Omnibus/Modernisation Directive, in force
--    since 2026-07-16) an online marketplace must tell a consumer, before
--    they are bound, whether the counterparty is a trader or a private
--    individual, based on that party's own declaration, and must say that
--    EU consumer protection does not apply where they are private. There
--    is no micro-enterprise exemption -- this applies from the first
--    listing, so the declaration is collected at signup and cannot be
--    skipped. See web/content/legal/en/terms.md section 7.
--
-- 2. student_verified -- an OPTIONAL trust badge, earned by confirming
--    control of an academic email address held as a SECONDARY address on
--    the profile, separate from the login email (someone who signed up
--    with Gmail can still earn it). It gates nothing: signup, listing and
--    renting all work without it. Deliberately not an email-domain
--    restriction on signup -- that was considered and decided against.
--
-- The declaration arrives through auth.users.raw_user_meta_data rather
-- than a follow-up profiles update, because when email confirmation is on
-- there is no session immediately after signUp() and RLS would reject the
-- update. handle_new_user() is replaced below to read it, which also
-- means the column is populated by the same transaction that creates the
-- row -- there is no window where a profile exists without a declaration.
-- ============================================================

-- ------------------------------------------------------------
-- 1. profiles columns
-- ------------------------------------------------------------

alter table public.profiles
    add column account_type text not null default 'private'
        check (account_type in ('private', 'trader')),
    add column kvk_number text,
    add column vat_number text,
    add column legal_name text,
    add column business_address text,
    add column student_email text,
    add column student_verified boolean not null default false,
    add column student_verified_at timestamptz;

-- A trader must identify itself -- the whole point of the declaration is
-- that the renter can see who they are contracting with, so 'trader' with
-- no KVK number and no legal name would be worse than no declaration.
-- vat_number and business_address stay genuinely optional (a KOR-exempt
-- eenmanszaak may have no VAT number to give).
alter table public.profiles
    add constraint profiles_trader_details_required check (
        account_type <> 'trader'
        or (
            kvk_number is not null and length(trim(kvk_number)) > 0
            and legal_name is not null and length(trim(legal_name)) > 0
        )
    );

-- student_verified_at is only meaningful once the badge is held, and the
-- badge is meaningless without the address it was earned with.
alter table public.profiles
    add constraint profiles_student_verified_consistent check (
        (student_verified = false and student_verified_at is null)
        or (student_verified = true and student_verified_at is not null and student_email is not null)
    );

-- ------------------------------------------------------------
-- 2. RLS
-- ------------------------------------------------------------
-- No new policies needed. The existing 001_foundation.sql policies already
-- give exactly the required shape: "Authenticated users can view profiles"
-- (using true) makes the declaration and the badge readable by anyone who
-- can see the listing, and "Users can update their own profile" makes them
-- writable only by the owner.
--
-- What RLS cannot express is the one exception: student_verified must not
-- be writable by its owner either, or the badge would be self-award and
-- worth nothing. Postgres RLS is row-level only, with no column-level
-- predicate, and the app updates profiles directly through PostgREST
-- (see web/app/(app)/profile/edit/page.tsx), so this is enforced with a
-- BEFORE UPDATE trigger instead. A SECURITY DEFINER function runs as the
-- function owner rather than as `authenticated`/`anon`, so the dedicated
-- confirm_student_email() below passes the guard while a crafted
-- PATCH /rest/v1/profiles from a signed-in user does not.

create or replace function public.guard_student_verification()
returns trigger
language plpgsql
as $$
begin
    if (new.student_verified is distinct from old.student_verified
        or new.student_verified_at is distinct from old.student_verified_at)
       and current_user in ('authenticated', 'anon') then
        raise exception 'student_verified is set by the verification flow, not by a profile update';
    end if;
    return new;
end;
$$;

create trigger profiles_guard_student_verification
    before update on public.profiles
    for each row execute function public.guard_student_verification();

-- ------------------------------------------------------------
-- 3. Signup declaration -> profiles.account_type
-- ------------------------------------------------------------
-- Replaces the 001_foundation.sql version. Unknown or missing values fall
-- back to 'private' rather than failing the signup: a NULL here would
-- break account creation entirely, and 'private' is both the safe default
-- and the more protective disclosure for the renter. The signup form
-- makes the question required client-side (the submit button stays
-- disabled until it is answered), so the fallback is a backstop, not a
-- way to skip the question.
--
-- A 'trader' signup arriving without a KVK number or legal name would
-- violate profiles_trader_details_required and abort the signup itself,
-- so that falls back to 'private' too -- the user can switch to trader
-- from their profile once they have the details to hand.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
    v_account_type    text := coalesce(new.raw_user_meta_data ->> 'account_type', 'private');
    v_kvk             text := nullif(trim(new.raw_user_meta_data ->> 'kvk_number'), '');
    v_legal_name      text := nullif(trim(new.raw_user_meta_data ->> 'legal_name'), '');
begin
    if v_account_type <> 'trader' or v_kvk is null or v_legal_name is null then
        insert into public.profiles (id) values (new.id);
        return new;
    end if;

    insert into public.profiles (id, account_type, kvk_number, vat_number, legal_name, business_address)
    values (
        new.id,
        'trader',
        v_kvk,
        nullif(trim(new.raw_user_meta_data ->> 'vat_number'), ''),
        v_legal_name,
        nullif(trim(new.raw_user_meta_data ->> 'business_address'), '')
    );
    return new;
end;
$$;

-- ------------------------------------------------------------
-- 4. Secondary academic address -> student badge
-- ------------------------------------------------------------
-- Supabase Auth holds exactly one email per user and auth.updateUser()
-- replaces the login address, so there is no built-in secondary-email
-- confirmation to lean on. This is the minimum honest substitute: a
-- single-use token, hashed at rest (the raw token only ever exists in the
-- email), with an expiry, and the badge set by the confirming function
-- rather than by the client.
--
-- The academic-domain check lives in web/lib/studentDomains.ts, on the
-- start side, where it can give the user a useful error. It is not
-- repeated here: by the time a token is confirmed, the address has
-- already been checked and an email has demonstrably been delivered to
-- it, so re-deriving the rule in SQL would only risk the two lists
-- drifting apart.

create table public.student_email_verifications (
    id          uuid        not null default gen_random_uuid(),
    user_id     uuid        not null references auth.users on delete cascade,
    email       text        not null,
    token_hash  text        not null,
    expires_at  timestamptz not null,
    confirmed_at timestamptz,
    created_at  timestamptz not null default now(),
    primary key (id)
);

alter table public.student_email_verifications enable row level security;

-- Deliberately no policies. Both sides of this flow run in SECURITY
-- DEFINER functions or the service-role route, and a user has no reason
-- to read their own pending token hashes -- with RLS enabled and no
-- policy, PostgREST sees nothing at all.

create index student_email_verifications_user_id_idx
    on public.student_email_verifications (user_id, created_at desc);

create index student_email_verifications_token_hash_idx
    on public.student_email_verifications (token_hash);

-- Called by the API route after it has validated the domain and BEFORE it
-- sends the mail -- returns nothing, the route holds the raw token.
-- Supersedes any earlier unconfirmed request for this user, so a resend
-- invalidates the previous link rather than leaving several live.
create or replace function public.start_student_email_verification(
    p_email      text,
    p_token_hash text
)
returns void
language plpgsql
security definer set search_path = ''
as $$
declare
    v_user_id uuid := auth.uid();
begin
    if v_user_id is null then
        raise exception 'Not authenticated';
    end if;
    if p_email is null or length(trim(p_email)) = 0 then
        raise exception 'An academic email address is required';
    end if;
    if p_token_hash is null or length(p_token_hash) < 32 then
        raise exception 'Invalid verification token';
    end if;

    delete from public.student_email_verifications
    where user_id = v_user_id and confirmed_at is null;

    insert into public.student_email_verifications (user_id, email, token_hash, expires_at)
    values (v_user_id, lower(trim(p_email)), p_token_hash, now() + interval '24 hours');
end;
$$;

grant execute on function public.start_student_email_verification(text, text) to authenticated;

-- Called by the confirmation route with the hash of the token from the
-- link. Runs as the function owner, so the guard trigger above lets it
-- through. Does not require a session: the token is the proof, and the
-- link may well be opened in the mail client's browser where the user
-- isn't signed in.
create or replace function public.confirm_student_email(p_token_hash text)
returns public.profiles
language plpgsql
security definer set search_path = ''
as $$
declare
    v_request public.student_email_verifications;
    v_profile public.profiles;
begin
    select * into v_request
    from public.student_email_verifications
    where token_hash = p_token_hash
    for update;

    if v_request is null then
        raise exception 'This verification link is not valid';
    end if;
    if v_request.confirmed_at is not null then
        raise exception 'This verification link has already been used';
    end if;
    if v_request.expires_at < now() then
        raise exception 'This verification link has expired -- request a new one';
    end if;

    update public.student_email_verifications
    set confirmed_at = now()
    where id = v_request.id;

    update public.profiles
    set student_email       = v_request.email,
        student_verified    = true,
        student_verified_at = now()
    where id = v_request.user_id
    returning * into v_profile;

    insert into public.notifications (user_id, type, title, body, link)
    values (
        v_request.user_id,
        'student_verified',
        'Student status verified',
        'Your academic email address is confirmed -- the verified-student badge now shows on your profile and your listings.',
        '/profile'
    );

    return v_profile;
end;
$$;

-- anon as well as authenticated: the link is often opened in a browser
-- with no Rentify session. The token hash is the only credential, and it
-- is single-use and expiring.
grant execute on function public.confirm_student_email(text) to anon, authenticated;

-- Dropping the badge is the user's own business and needs no token, so it
-- is a plain function rather than part of the profile update (which the
-- guard trigger blocks).
create or replace function public.remove_student_verification()
returns public.profiles
language plpgsql
security definer set search_path = ''
as $$
declare
    v_user_id uuid := auth.uid();
    v_profile public.profiles;
begin
    if v_user_id is null then
        raise exception 'Not authenticated';
    end if;

    delete from public.student_email_verifications where user_id = v_user_id;

    update public.profiles
    set student_email       = null,
        student_verified    = false,
        student_verified_at = null
    where id = v_user_id
    returning * into v_profile;

    return v_profile;
end;
$$;

grant execute on function public.remove_student_verification() to authenticated;

-- ------------------------------------------------------------
-- 5. Account deletion
-- ------------------------------------------------------------
-- 018_account_deletion.sql scrubs the account's own PII. The new columns
-- are PII too (a student address, a legal name, a business address), so
-- extend it. account_type is reset to 'private' because the anonymized
-- shell is no longer trading; the trader-details CHECK requires that the
-- KVK number and legal name go together with it.

create or replace function public.request_account_deletion()
returns public.profiles
language plpgsql
security definer set search_path = ''
as $$
declare
    v_user_id uuid := auth.uid();
    v_active_count int;
    v_profile public.profiles;
begin
    if v_user_id is null then
        raise exception 'Not authenticated';
    end if;

    select count(*) into v_active_count
    from public.rentals
    where (owner_id = v_user_id or renter_id = v_user_id)
      and status in ('pending', 'approved', 'active');

    if v_active_count > 0 then
        raise exception 'You have an active or pending rental -- resolve it before deleting your account';
    end if;

    update public.listings set is_active = false where owner_id = v_user_id;

    delete from public.student_email_verifications where user_id = v_user_id;

    update public.profiles
    set display_name = null,
        bio = null,
        avatar_url = null,
        payment_instructions = null,
        stripe_account_id = null,
        stripe_onboarding_complete = false,
        account_type = 'private',
        kvk_number = null,
        vat_number = null,
        legal_name = null,
        business_address = null,
        student_email = null,
        student_verified = false,
        student_verified_at = null,
        deleted_at = now()
    where id = v_user_id
    returning * into v_profile;

    return v_profile;
end;
$$;
