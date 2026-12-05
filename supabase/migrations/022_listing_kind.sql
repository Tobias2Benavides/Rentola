-- ============================================================
-- Migration: 022_listing_kind.sql
-- A listing is either a real offer ('item') or an openly declared joke
-- ('joke'). Joke listings exist because the audience is students who will
-- make them whether or not there is a place to put them -- the choice is
-- between an absurd listing sitting in the middle of the real catalogue
-- pretending to be rentable, and one that is labelled, unrentable and off
-- the default feed. This migration is the second thing.
--
-- Why a column and not a 'For the memes' category:
--
--   * category is free text with a client-side list (web/lib/categories.ts),
--     so a category can be set to anything by a direct PostgREST call. The
--     one rule that actually matters here -- a joke cannot be booked --
--     has to hold in request_rental, and a guard on free text is a guard
--     on a magic string.
--   * a category would appear in the Browse category dropdown and in the
--     suggested-items path, which is the opposite of keeping jokes out of
--     the way of someone looking for a drill.
--   * kind and category are orthogonal. A joke listing is still a joke
--     about electronics or about a vehicle.
--
-- Not enforced here, deliberately: a joke listing still carries a price,
-- a title and a photo, because the price IS usually the joke (EUR 4000/day)
-- and price_per_day > 0 from 002_listings.sql stays as it is. Nothing is
-- ever charged for one, since no rental can be created against it.
-- ============================================================

alter table public.listings
    add column listing_kind text not null default 'item'
        check (listing_kind in ('item', 'joke'));

-- A joke has no pickup point. Beyond being meaningless, a map pin on a
-- joke listing is the one way this feature could put a real address on
-- the map for a laugh -- typically a housemate's. The listing form hides
-- the location picker for a joke; this is the enforcement behind it.
alter table public.listings
    add constraint listings_joke_has_no_location check (
        listing_kind <> 'joke'
        or (latitude is null and longitude is null and address is null)
    );

-- Browse filters on this, so it is worth an index for the same reason
-- listings_active_idx exists: the default feed asks for it on every load.
create index listings_kind_idx on public.listings (listing_kind);

-- ------------------------------------------------------------
-- request_rental: a joke cannot be booked
-- ------------------------------------------------------------
-- Replaces the 017_rental_agreement_and_handover.sql version, unchanged
-- apart from the new guard. The UI already renders no booking form for a
-- joke listing, but the RPC is the only place that actually decides
-- whether a rental row comes into existence -- a hand-rolled rpc() call
-- would otherwise create a real, priced, agreement-accepted rental
-- against a listing nobody intends to hand over.

create or replace function public.request_rental(
    p_listing_id uuid,
    p_start_date date,
    p_end_date date,
    p_message text,
    p_agreement_accepted boolean
)
returns public.rentals
language plpgsql
security definer set search_path = ''
as $$
declare
    v_listing public.listings;
    v_days int;
    v_rental public.rentals;
    v_conflict boolean;
begin
    if auth.uid() is null then
        raise exception 'Not authenticated';
    end if;

    if not coalesce(p_agreement_accepted, false) then
        raise exception 'You must accept the Rental Agreement to request a booking';
    end if;

    select * into v_listing from public.listings where id = p_listing_id and is_active = true;
    if v_listing is null then
        raise exception 'Listing not found or no longer active';
    end if;

    if v_listing.listing_kind = 'joke' then
        raise exception 'This listing is not actually for rent';
    end if;

    if v_listing.owner_id = auth.uid() then
        raise exception 'You cannot rent your own listing';
    end if;

    if exists (
        select 1 from public.blocks
        where (blocker_id = auth.uid() and blocked_id = v_listing.owner_id)
           or (blocker_id = v_listing.owner_id and blocked_id = auth.uid())
    ) then
        raise exception 'You cannot request this listing';
    end if;

    if p_end_date <= p_start_date then
        raise exception 'End date must be after start date';
    end if;

    if p_start_date < current_date then
        raise exception 'Start date cannot be in the past';
    end if;

    select exists (
        select 1
        from public.rentals
        where listing_id = p_listing_id
          and status in ('approved', 'active')
          and daterange(start_date, end_date, '[]') && daterange(p_start_date, p_end_date, '[]')
    ) into v_conflict;

    if v_conflict then
        raise exception 'Those dates are already booked';
    end if;

    v_days := p_end_date - p_start_date;

    insert into public.rentals (
        listing_id, owner_id, renter_id, start_date, end_date, message, total_price, agreement_accepted_at
    )
    values (
        p_listing_id, v_listing.owner_id, auth.uid(), p_start_date, p_end_date,
        nullif(p_message, ''), v_days * v_listing.price_per_day, now()
    )
    returning * into v_rental;

    insert into public.notifications (user_id, type, title, body, link)
    values (
        v_listing.owner_id,
        'rental_requested',
        'New rental request',
        'Someone wants to rent "' || v_listing.title || '" from ' || p_start_date || ' to ' || p_end_date || '.',
        '/rentals/' || v_rental.id
    );

    return v_rental;
end;
$$;

grant execute on function public.request_rental(uuid, date, date, text, boolean) to authenticated;
