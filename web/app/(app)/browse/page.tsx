import { createClient } from '@/lib/supabase/server'
import BrowseSearchForm from '@/components/BrowseSearchForm'
import BrowseMapView, { type BrowseListingDisplay } from '@/components/BrowseMapView'
import SuggestedItems from '@/components/SuggestedItems'
import RequestPrompt from '@/components/RequestPrompt'
import { SUGGESTION_THRESHOLD } from '@/lib/suggestedItems'
import Link from 'next/link'
import type { Listing, Profile } from '@/lib/types'

export default async function BrowsePage({
  searchParams,
}: {
  searchParams: { q?: string; category?: string; kind?: string }
}) {
  const supabase = createClient()
  const q = searchParams.q?.trim() ?? ''
  const category = searchParams.category ?? ''

  // Joke listings (022_listing_kind.sql) live on their own surface. Browse
  // and its search are for things you can actually rent, so the default
  // feed asks for kind = 'item' rather than filtering jokes out after the
  // fact -- a thin catalogue of ten real items must not read as a thin
  // catalogue of two real items and eight bits. ?kind=joke is the only way
  // in, and nothing on the way to a booking links to it.
  const isJokeFeed = searchParams.kind === 'joke'

  let query = supabase
    .from('listings')
    .select('*')
    .eq('is_active', true)
    .eq('listing_kind', isJokeFeed ? 'joke' : 'item')
    .order('created_at', { ascending: false })
  if (q) query = query.ilike('title', `%${q}%`)
  if (category) query = query.eq('category', category)

  const { data: listings } = await query.returns<Listing[]>()

  type OwnerSummary = Pick<
    Profile,
    'id' | 'average_rating' | 'account_type' | 'kvk_number' | 'student_verified'
  >

  const ownerIds = Array.from(new Set((listings ?? []).map((l) => l.owner_id)))
  const { data: owners } = ownerIds.length
    ? await supabase
        .from('profiles')
        .select('id, average_rating, account_type, kvk_number, student_verified')
        .in('id', ownerIds)
        .returns<OwnerSummary[]>()
    : { data: [] as OwnerSummary[] }
  const ownerById = new Map((owners ?? []).map((o) => [o.id, o]))

  // Build one plain, serializable array to hand to the client component --
  // a JS Map (ownerById above) or the raw owners/Profile rows aren't
  // needed on the client and a Map instance isn't serializable as a prop.
  const displayListings: BrowseListingDisplay[] = (listings ?? []).map((listing) => ({
    id: listing.id,
    title: listing.title,
    city: listing.city,
    pricePerDay: listing.price_per_day,
    thumbUrl: listing.photos[0]
      ? supabase.storage.from('listing-photos').getPublicUrl(listing.photos[0]).data.publicUrl
      : null,
    rating: ownerById.get(listing.owner_id)?.average_rating ?? 0,
    latitude: listing.latitude,
    longitude: listing.longitude,
    // Fall back to 'private' when the owner row somehow isn't loaded --
    // it is the safe default and the more protective disclosure.
    accountType: ownerById.get(listing.owner_id)?.account_type ?? 'private',
    kvkNumber: ownerById.get(listing.owner_id)?.kvk_number ?? null,
    studentVerified: ownerById.get(listing.owner_id)?.student_verified ?? false,
  }))

  // Only prompt on the unfiltered page. Someone who searched for "drill" and
  // found nothing wants the request flow, not a list of other things to list.
  // Neither prompt belongs on the joke feed: both exist to grow real supply,
  // and "be the first to list a tent" under a wall of bits is the wrong ask.
  const isUnfiltered = !q && !category
  const showSuggestions = !isJokeFeed && isUnfiltered && displayListings.length < SUGGESTION_THRESHOLD

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{isJokeFeed ? 'Not actually for rent' : 'Browse'}</h1>
        <p className="mt-1 text-gray-500">
          {isJokeFeed ? 'Joke listings. None of these can be booked.' : 'Find items to rent near you'}
        </p>
      </div>

      <BrowseSearchForm initialQuery={q} initialCategory={category} />

      {showSuggestions && <SuggestedItems />}

      {/* Jokes have no location by constraint, so the map toggle would only
          ever show an empty map on this feed. */}
      <BrowseMapView listings={displayListings} allowMap={!isJokeFeed} isJokeFeed={isJokeFeed} />

      {!isJokeFeed && <RequestPrompt />}

      {/* Deliberately a quiet link at the bottom, not a tab at the top. The
          joke feed is a thing you can find and send to a group chat, not a
          thing the page pushes someone towards on arrival. */}
      <p className="text-sm text-gray-400">
        {isJokeFeed ? (
          <Link href="/browse" className="underline underline-offset-4 hover:text-gray-600">
            ← Back to things you can actually rent
          </Link>
        ) : (
          <Link href="/browse?kind=joke" className="underline underline-offset-4 hover:text-gray-600">
            Not actually for rent →
          </Link>
        )}
      </p>
    </div>
  )
}
