'use client'

import { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { formatPrice } from '@/lib/format'
import MapCore from '@/components/map/MapCoreLoader'
import { ListerStatusBadge, StudentBadge } from '@/components/ListerStatus'
import { JokeListingBadge } from '@/components/JokeListing'
import type { AccountType } from '@/lib/types'

const STAR_PATH =
  'M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z'

export interface BrowseListingDisplay {
  id: string
  title: string
  city: string
  pricePerDay: number
  thumbUrl: string | null
  rating: number
  latitude: number | null
  longitude: number | null
  // The owner's own declaration, shown on every listing card -- see
  // components/ListerStatus.tsx for why it has to be on all of them.
  accountType: AccountType
  kvkNumber: string | null
  studentVerified: boolean
}

function EmptyState({ message, hint }: { message: string; hint: string }) {
  return (
    <div className="flex items-center justify-center rounded-2xl border-2 border-dashed border-gray-200 bg-white py-24">
      <div className="text-center">
        <p className="font-semibold text-gray-700">{message}</p>
        <p className="mt-1 text-sm text-gray-400">{hint}</p>
      </div>
    </div>
  )
}

// allowMap is false on the joke feed: 022_listing_kind.sql forbids a joke
// listing from having coordinates, so the toggle could only ever reveal an
// empty map. isJokeFeed also switches what a card says about its owner --
// see the badge block below.
export default function BrowseMapView({
  listings,
  allowMap = true,
  isJokeFeed = false,
}: {
  listings: BrowseListingDisplay[]
  allowMap?: boolean
  isJokeFeed?: boolean
}) {
  const [view, setView] = useState<'list' | 'map'>('list')
  const located = listings.filter((l) => l.latitude != null && l.longitude != null)
  const effectiveView = allowMap ? view : 'list'

  return (
    <div className="space-y-4">
      <div className={`flex gap-1 rounded-xl bg-gray-100 p-1 w-fit ${allowMap ? '' : 'hidden'}`}>
        <button
          type="button"
          onClick={() => setView('list')}
          className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${
            view === 'list' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
          }`}
        >
          List
        </button>
        <button
          type="button"
          onClick={() => setView('map')}
          className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${
            view === 'map' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
          }`}
        >
          Map
        </button>
      </div>

      {effectiveView === 'list' ? (
        listings.length === 0 ? (
          isJokeFeed ? (
            <EmptyState message="Nothing here yet" hint="Nobody has posted a joke listing." />
          ) : (
            <EmptyState message="No listings found" hint="Try a different search, or be the first to list something." />
          )
        ) : (
          <div className="grid gap-x-4 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
            {listings.map((listing) => (
              <Link key={listing.id} href={`/browse/${listing.id}`} className="group block">
                <div className="relative aspect-square overflow-hidden rounded-xl bg-gray-100">
                  {listing.thumbUrl && (
                    <Image
                      src={listing.thumbUrl}
                      alt={listing.title}
                      fill
                      className="object-cover transition-transform duration-300 ease-out group-hover:scale-105"
                    />
                  )}
                </div>
                <div className="mt-3 flex items-start justify-between gap-2">
                  <p className="truncate font-semibold text-gray-900">{listing.title}</p>
                  {listing.rating > 0 && (
                    <span className="flex shrink-0 items-center gap-1 text-sm text-gray-900">
                      <svg className="h-3.5 w-3.5 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
                        <path d={STAR_PATH} />
                      </svg>
                      {listing.rating.toFixed(1)}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-sm text-gray-500">{listing.city}</p>
                {/* On a joke the trader/private declaration and the student
                    badge are left off on purpose. Both are trust signals
                    attached to a contract that can never be formed here --
                    art. 6:230m lid 3 BW disclosure has no addressee when
                    nothing can be booked -- and spending them on a bit is
                    how they stop meaning anything on the listings where
                    they do. */}
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {isJokeFeed ? (
                    <JokeListingBadge />
                  ) : (
                    <>
                      <ListerStatusBadge accountType={listing.accountType} kvkNumber={listing.kvkNumber} />
                      {listing.studentVerified && <StudentBadge />}
                    </>
                  )}
                </div>
                <p className="mt-1.5 font-semibold text-gray-900">
                  {formatPrice(listing.pricePerDay)}
                  <span className="font-normal text-gray-400"> /day</span>
                </p>
              </Link>
            ))}
          </div>
        )
      ) : located.length === 0 ? (
        <EmptyState
          message="No listings have a location set yet"
          hint="Owners can add one from their listing's edit page."
        />
      ) : (
        <div className="space-y-2">
          <MapCore
            markers={located.map((l) => ({
              id: l.id,
              lat: l.latitude as number,
              lng: l.longitude as number,
              popupLabel: `${l.title} — ${formatPrice(l.pricePerDay)}/day`,
              href: `/browse/${l.id}`,
            }))}
            fitToMarkers
            heightClassName="h-[28rem]"
          />
          <p className="text-xs text-gray-400">
            {located.length} of {listings.length} listings have a location set
          </p>
        </div>
      )}
    </div>
  )
}
