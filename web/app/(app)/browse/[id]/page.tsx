import Link from 'next/link'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { formatPrice } from '@/lib/format'
import MapCore from '@/components/map/MapCoreLoader'
import RequestRentalForm from '@/components/RequestRentalForm'
import ReportButton from '@/components/ReportButton'
import BlockUserButton from '@/components/BlockUserButton'
import { ListerStatusBadge, PrivateListerNotice, StudentBadge } from '@/components/ListerStatus'
import { JokeListingBadge, JokeListingNotice } from '@/components/JokeListing'
import type { Listing, Profile } from '@/lib/types'

export default async function ListingDetailPage({ params }: { params: { id: string } }) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: listing } = await supabase
    .from('listings')
    .select('*')
    .eq('id', params.id)
    .single<Listing>()

  if (!listing) notFound()

  const { data: owner } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', listing.owner_id)
    .single<Profile>()

  const photoUrls = listing.photos.map((path) => supabase.storage.from('listing-photos').getPublicUrl(path).data.publicUrl)
  const isOwner = listing.owner_id === user!.id
  const isJoke = listing.listing_kind === 'joke'

  // A deactivated listing used to stay fully readable by direct link, which
  // defeats remove_listing: the takedown writes a moderation record and
  // notifies the owner, and then anyone holding the URL could still read the
  // thing that was taken down. Browse already filters on is_active; this page
  // never did.
  //
  // The owner keeps access on purpose. My Listings links here for inactive
  // listings too, and someone contesting a removal under DSA Art. 17 has to
  // be able to see what was removed.
  if (!listing.is_active && !isOwner) notFound()

  const { data: blockedDatesData } = await supabase.rpc('get_listing_blocked_dates', { p_listing_id: listing.id })
  const blockedDates = (blockedDatesData ?? []) as { start_date: string; end_date: string }[]

  let isOwnerBlocked = false
  if (!isOwner) {
    const { data: existingBlock } = await supabase
      .from('blocks')
      .select('id')
      .eq('blocker_id', user!.id)
      .eq('blocked_id', listing.owner_id)
      .maybeSingle()
    isOwnerBlocked = existingBlock !== null
  }

  return (
    <div className="space-y-6">
      <Link href="/browse" className="text-sm font-medium text-gray-500 hover:text-gray-900">
        ← Back to Browse
      </Link>

      {!listing.is_active && (
        <p
          data-testid="inactive-listing-notice"
          className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900"
        >
          This listing is not active. Only you can see this page — it does not appear in Browse
          and nobody else can open it.
        </p>
      )}

      {photoUrls.length > 0 && (
        <div className="grid grid-cols-2 gap-2 overflow-hidden rounded-2xl sm:grid-cols-4">
          {photoUrls.map((url, i) => (
            <div key={url} className={`relative aspect-square bg-gray-100 ${i === 0 ? 'col-span-2 row-span-2 sm:col-span-2 sm:row-span-2' : ''}`}>
              <Image src={url} alt="" fill className="object-cover" />
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-6 sm:grid-cols-3">
        <div className="space-y-4 sm:col-span-2">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-400">{listing.category}</span>
            <h1 className="text-2xl font-bold text-gray-900">{listing.title}</h1>
            <p className="mt-1 text-gray-500">{listing.city}</p>
          </div>

          {!isJoke && listing.latitude != null && listing.longitude != null && (
            <div className="space-y-2">
              {listing.address && <p className="text-sm text-gray-500">{listing.address}</p>}
              <MapCore
                markers={[{ id: listing.id, lat: listing.latitude, lng: listing.longitude }]}
                center={{ lat: listing.latitude, lng: listing.longitude }}
                zoom={15}
              />
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${listing.latitude},${listing.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block text-sm font-medium text-emerald-700 underline underline-offset-4 hover:text-emerald-800"
              >
                Get directions
              </a>
            </div>
          )}

          {/* Pre-contractual disclosure of the lister's declared capacity.
              Required on every listing by art. 6:230m lid 3 BW -- it used
              to be a blanket "offered by a private individual" claim here,
              which rested on no declaration at all.
              
              A joke listing gets the joke notice instead, not both. The
              disclosure is pre-contractual information for a consumer who
              is about to be bound, and nobody can be bound by a listing
              request_rental refuses to book; repeating a trader/private
              declaration and a verified-student badge on a bit is how both
              stop carrying weight on the listings that can be booked. */}
          {isJoke ? (
            <div className="space-y-2">
              <JokeListingBadge />
              <JokeListingNotice />
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <ListerStatusBadge
                  accountType={owner?.account_type ?? 'private'}
                  kvkNumber={owner?.kvk_number}
                />
                {owner?.student_verified && <StudentBadge />}
                <span className="inline-block rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-500">
                  Rentify is not a party to this rental.
                </span>
              </div>
              {(owner?.account_type ?? 'private') === 'private' && <PrivateListerNotice />}
              {owner?.account_type === 'trader' && owner.legal_name && (
                <p className="text-xs text-gray-500">
                  Trading as {owner.legal_name}
                  {owner.vat_number ? ` · VAT ${owner.vat_number}` : ''}
                  {owner.business_address ? ` · ${owner.business_address}` : ''}
                </p>
              )}
            </div>
          )}

          {isOwner && listing.needs_review && (
            <p className="rounded-xl bg-yellow-50 p-3 text-sm text-yellow-800">
              This listing is pending review and isn&apos;t visible to other users yet. We&apos;ll email you once it&apos;s cleared.
            </p>
          )}

          {listing.description && <p className="whitespace-pre-line text-gray-700">{listing.description}</p>}

          <div className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-900/5">
            <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-gray-200">
              {owner?.avatar_url && (
                <Image
                  src={supabase.storage.from('avatars').getPublicUrl(owner.avatar_url).data.publicUrl}
                  alt=""
                  fill
                  className="object-cover"
                />
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-900">{owner?.display_name ?? 'Rentify user'}</p>
              <p className="text-xs text-gray-400">
                Item owner{owner && owner.average_rating > 0 ? ` · ★ ${owner.average_rating.toFixed(1)}` : ''}
              </p>
            </div>
          </div>

          {!isOwner && (
            <div className="flex items-center gap-3">
              <BlockUserButton
                userId={listing.owner_id}
                userName={owner?.display_name ?? 'this user'}
                initialIsBlocked={isOwnerBlocked}
              />
              <span className="text-gray-300">·</span>
              <ReportButton targetType="listing" targetId={listing.id} label="Report this listing" currentUserEmail={user?.email} />
              <span className="text-gray-300">·</span>
              <ReportButton targetType="user" targetId={listing.owner_id} label="Report this user" currentUserEmail={user?.email} />
            </div>
          )}

          <p className="text-lg font-semibold text-gray-900">
            {formatPrice(listing.price_per_day)}
            <span className="font-normal text-gray-400"> /day</span>
            {listing.price_per_week && (
              <span className="ml-3 text-base font-normal text-gray-400">
                {formatPrice(listing.price_per_week)} /week
              </span>
            )}
          </p>
        </div>

        <div>
          {isOwner ? (
            <div className="space-y-3 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-gray-900/5">
              <p className="text-sm text-gray-500">This is your listing.</p>
              <Link
                href={`/listings/${listing.id}/edit`}
                className="block w-full rounded-xl bg-emerald-700 hover:bg-emerald-800 py-3 text-center text-sm font-semibold text-white"
              >
                Edit Listing
              </Link>
            </div>
          ) : isJoke ? (
            /* No booking form at all, rather than a disabled one. A joke
               listing has no dates to pick and request_rental rejects it
               server-side anyway -- a greyed-out "Request" button would
               only invite someone to find out why it doesn't work. */
            <div className="space-y-3 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-gray-900/5">
              <JokeListingBadge />
              <p className="text-sm text-gray-500">
                There is nothing to book here. Browse{' '}
                <Link href="/browse" className="underline underline-offset-4 hover:text-gray-900">
                  things you can actually rent
                </Link>
                .
              </p>
            </div>
          ) : (
            <RequestRentalForm
              listingId={listing.id}
              pricePerDay={listing.price_per_day}
              blockedDates={blockedDates}
              ownerAccountType={owner?.account_type ?? 'private'}
              ownerKvkNumber={owner?.kvk_number ?? null}
            />
          )}
        </div>
      </div>
    </div>
  )
}
