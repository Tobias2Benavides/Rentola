'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { CATEGORIES } from '@/lib/categories'
import { CITIES } from '@/lib/cities'
import { matchProhibitedKeyword } from '@/lib/prohibitedKeywords'
import LocationPicker, { type LocationValue } from '@/components/map/LocationPicker'
import { JOKE_LISTING_NOTICE } from '@/components/JokeListing'
import type { Listing, ListingKind } from '@/lib/types'

const MAX_PHOTOS = 5

interface ExistingPhoto {
  path: string
  url: string
}

interface ListingFormProps {
  mode: 'create' | 'edit'
  listingId?: string
  initial?: Pick<
    Listing,
    'title' | 'description' | 'category' | 'price_per_day' | 'price_per_week' | 'city' | 'address' | 'latitude' | 'longitude'
  > & {
    listing_kind?: ListingKind
    photos: ExistingPhoto[]
  }
}

export default function ListingForm({ mode, listingId, initial }: ListingFormProps) {
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [title, setTitle] = useState(initial?.title ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [category, setCategory] = useState(initial?.category ?? CATEGORIES[0])
  // `?? ''` would leave a prefilled-but-priceless listing showing "0" --
  // optional chaining only guards null/undefined, and 0 is neither.
  const [pricePerDay, setPricePerDay] = useState(initial?.price_per_day ? initial.price_per_day.toString() : '')
  const [pricePerWeek, setPricePerWeek] = useState(initial?.price_per_week?.toString() ?? '')
  const [city, setCity] = useState(initial?.city ?? '')
  const [location, setLocation] = useState<LocationValue>({
    address: initial?.address ?? null,
    latitude: initial?.latitude ?? null,
    longitude: initial?.longitude ?? null,
  })
  const [existingPhotos, setExistingPhotos] = useState<ExistingPhoto[]>(initial?.photos ?? [])
  const [newFiles, setNewFiles] = useState<{ file: File; preview: string }[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isDraggingOver, setIsDraggingOver] = useState(false)
  const [ownsItem, setOwnsItem] = useState(false)
  const [isAccurate, setIsAccurate] = useState(false)
  const [notProhibited, setNotProhibited] = useState(false)

  // 'joke' means an openly declared bit: labelled everywhere, off the
  // default Browse feed, and unbookable (022_listing_kind.sql). Choosable
  // only when creating. Flipping an existing listing's kind would let a
  // real item with a live rental against it turn into something the
  // booking path refuses to touch, and there is no reason to allow it --
  // delete the listing and post the other one.
  const [listingKind, setListingKind] = useState<ListingKind>(initial?.listing_kind ?? 'item')
  const isJoke = listingKind === 'joke'
  const [jokeRulesAccepted, setJokeRulesAccepted] = useState(false)

  const totalPhotos = existingPhotos.length + newFiles.length
  // A joke is not owned, is not safe and is not accurately described, so
  // asking someone to tick that it is would make the real attestations
  // worthless. It gets the one attestation that still applies: the rules
  // on abuse and on using other people, which are the only reason this
  // kind exists in a reviewable form at all.
  const attestationsDone = isJoke ? jokeRulesAccepted : ownsItem && isAccurate && notProhibited
  const isDisabled = !title || !city || !pricePerDay || totalPhotos === 0 || !attestationsDone || isLoading

  function addFiles(files: File[]) {
    const room = MAX_PHOTOS - totalPhotos
    const accepted = files.filter((f) => f.type.startsWith('image/')).slice(0, room)
    setNewFiles((prev) => [...prev, ...accepted.map((file) => ({ file, preview: URL.createObjectURL(file) }))])
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    addFiles(Array.from(e.target.files ?? []))
    e.target.value = ''
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setIsDraggingOver(false)
    addFiles(Array.from(e.dataTransfer.files ?? []))
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault()
    if (totalPhotos < MAX_PHOTOS) setIsDraggingOver(true)
  }

  function handleDragLeave() {
    setIsDraggingOver(false)
  }

  function removeExisting(path: string) {
    setExistingPhotos((prev) => prev.filter((p) => p.path !== path))
  }

  function removeNew(index: number) {
    setNewFiles((prev) => prev.filter((_, i) => i !== index))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setIsLoading(true)

    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setError('You must be signed in')
      setIsLoading(false)
      return
    }

    const uploadedPaths: string[] = []
    for (const { file } of newFiles) {
      const ext = file.name.split('.').pop()
      const path = `${user.id}/${crypto.randomUUID()}.${ext}`
      const { error: uploadError } = await supabase.storage.from('listing-photos').upload(path, file)
      if (uploadError) {
        setError(uploadError.message)
        setIsLoading(false)
        return
      }
      uploadedPaths.push(path)
    }

    const photos = [...existingPhotos.map((p) => p.path), ...uploadedPaths]

    // A keyword match doesn't block publishing -- it flags the listing
    // for admin review and hides it from Browse until cleared (RLS in
    // 016_listing_review_flag.sql is the actual enforcement; this is
    // just what sets the flag).
    const matchedKeyword = matchProhibitedKeyword(`${title} ${description}`)

    const payload = {
      title: title.trim(),
      description: description.trim() || null,
      category,
      price_per_day: parseFloat(pricePerDay),
      price_per_week: pricePerWeek ? parseFloat(pricePerWeek) : null,
      city: city.trim(),
      // listings_joke_has_no_location in 022_listing_kind.sql rejects a
      // joke that carries coordinates. The picker is hidden below, but
      // someone who filled it in and then switched to 'joke' would still
      // be holding a position in state.
      address: isJoke ? null : location.address,
      latitude: isJoke ? null : location.latitude,
      longitude: isJoke ? null : location.longitude,
      photos,
      listing_kind: listingKind,
      needs_review: matchedKeyword !== null,
      flag_reason: matchedKeyword ? `Matched keyword: "${matchedKeyword}"` : null,
    }

    if (mode === 'create') {
      const { data, error: insertError } = await supabase
        .from('listings')
        .insert({ ...payload, owner_id: user.id })
        .select('id')
        .single()

      if (insertError) {
        setIsLoading(false)
        setError(insertError.message)
        return
      }
      // Left loading on purpose -- see RequestRentalForm. A double click
      // here publishes the same item twice, photos and all.
      router.push(`/browse/${data.id}`)
      router.refresh()
    } else {
      const { error: updateError } = await supabase.from('listings').update(payload).eq('id', listingId)

      if (updateError) {
        setIsLoading(false)
        setError(updateError.message)
        return
      }
      router.push('/listings')
      router.refresh()
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Kind. Create-only -- see the listingKind state above for why an
          existing listing cannot be flipped. Two explicit buttons rather
          than a "this is a joke" checkbox further down: the choice changes
          which attestations are asked for and whether a location is
          collected, so it has to be made before the form is filled in, not
          after. */}
      {mode === 'create' && (
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            What is this?
          </label>
          <div className="flex gap-1 rounded-xl bg-gray-100 p-1">
            <button
              type="button"
              onClick={() => setListingKind('item')}
              aria-pressed={!isJoke}
              data-testid="listing-kind-item"
              className={`flex-1 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                !isJoke ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
              }`}
            >
              Something to rent out
            </button>
            <button
              type="button"
              onClick={() => setListingKind('joke')}
              aria-pressed={isJoke}
              data-testid="listing-kind-joke"
              className={`flex-1 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                isJoke ? 'bg-white text-fuchsia-800 shadow-sm' : 'text-gray-500'
              }`}
            >
              A joke
            </button>
          </div>
        </div>
      )}

      {/* Photos */}
      <div className="space-y-2">
        <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">
          Photos ({totalPhotos}/{MAX_PHOTOS})
        </label>
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`grid grid-cols-3 gap-3 rounded-xl p-1 transition-colors sm:grid-cols-5 ${
            isDraggingOver ? 'bg-gray-100 ring-2 ring-gray-900' : ''
          }`}
        >
          {existingPhotos.map((photo) => (
            <div key={photo.path} className="relative aspect-square overflow-hidden rounded-xl bg-gray-100">
              <Image src={photo.url} alt="" fill className="object-cover" />
              <button
                type="button"
                onClick={() => removeExisting(photo.path)}
                className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-xs text-white"
              >
                ✕
              </button>
            </div>
          ))}
          {newFiles.map((f, i) => (
            <div key={f.preview} className="relative aspect-square overflow-hidden rounded-xl bg-gray-100">
              <Image src={f.preview} alt="" fill className="object-cover" />
              <button
                type="button"
                onClick={() => removeNew(i)}
                className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-xs text-white"
              >
                ✕
              </button>
            </div>
          ))}
          {totalPhotos < MAX_PHOTOS && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-gray-200 text-gray-400 hover:border-gray-300 hover:text-gray-500"
            >
              <span className="text-xl leading-none">+</span>
              <span className="text-[10px] leading-tight">or drop here</span>
            </button>
          )}
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      {/* Title */}
      <div className="space-y-1.5">
        <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">Title</label>
        <input
          type="text"
          placeholder={isJoke ? 'e.g. One (1) emotionally available housemate' : 'e.g. Electric pressure washer'}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full rounded-xl bg-gray-100 px-4 py-3.5 text-gray-900 placeholder-gray-400 outline-none focus:ring-2 focus:ring-emerald-600"
        />
      </div>

      {/* Description */}
      <div className="space-y-1.5">
        <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">Description</label>
        <textarea
          placeholder="Condition, what's included, pickup instructions…"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={4}
          className="w-full resize-none rounded-xl bg-gray-100 px-4 py-3.5 text-gray-900 placeholder-gray-400 outline-none focus:ring-2 focus:ring-emerald-600"
        />
      </div>

      {/* Category */}
      <div className="space-y-1.5">
        <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">Category</label>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full rounded-xl bg-gray-100 px-4 py-3.5 text-gray-900 outline-none focus:ring-2 focus:ring-emerald-600"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Price */}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">Price / day</label>
          <input
            type="number"
            min="0"
            step="0.01"
            placeholder="15.00"
            value={pricePerDay}
            onChange={(e) => setPricePerDay(e.target.value)}
            className="w-full rounded-xl bg-gray-100 px-4 py-3.5 text-gray-900 placeholder-gray-400 outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">Price / week (optional)</label>
          <input
            type="number"
            min="0"
            step="0.01"
            placeholder="80.00"
            value={pricePerWeek}
            onChange={(e) => setPricePerWeek(e.target.value)}
            className="w-full rounded-xl bg-gray-100 px-4 py-3.5 text-gray-900 placeholder-gray-400 outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
      </div>

      {/* City */}
      <div className="space-y-1.5">
        <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">City</label>
        <input
          type="text"
          list="city-options"
          placeholder="Start typing a city…"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="w-full rounded-xl bg-gray-100 px-4 py-3.5 text-gray-900 placeholder-gray-400 outline-none focus:ring-2 focus:ring-emerald-600"
        />
        <datalist id="city-options">
          {CITIES.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </div>

      {!isJoke && <LocationPicker value={location} onChange={setLocation} />}

      {/* Required attestations */}
      {isJoke ? (
        <div className="space-y-2.5 rounded-xl bg-fuchsia-50 p-4">
          <p className="text-xs leading-relaxed text-fuchsia-900">{JOKE_LISTING_NOTICE}</p>
          <label className="flex items-start gap-2.5 text-sm text-fuchsia-900">
            <input
              type="checkbox"
              checked={jokeRulesAccepted}
              onChange={(e) => setJokeRulesAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-fuchsia-300 text-fuchsia-700 focus:ring-fuchsia-600"
            />
            <span>
              This is a joke about me or about a thing, not about a person who did not agree to
              it, and it does not break the{' '}
              <Link href="/prohibited" target="_blank" className="underline underline-offset-4">
                content rules
              </Link>
              .
            </span>
          </label>
        </div>
      ) : (
      <div className="space-y-2.5 rounded-xl bg-gray-50 p-4">
        <label className="flex items-start gap-2.5 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={ownsItem}
            onChange={(e) => setOwnsItem(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600"
          />
          <span>I own this item or am allowed to rent it out.</span>
        </label>
        <label className="flex items-start gap-2.5 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={isAccurate}
            onChange={(e) => setIsAccurate(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600"
          />
          <span>This item is safe and accurately described.</span>
        </label>
        <label className="flex items-start gap-2.5 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={notProhibited}
            onChange={(e) => setNotProhibited(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600"
          />
          <span>
            This item is not on the{' '}
            <Link href="/prohibited" target="_blank" className="underline underline-offset-4 hover:text-gray-900">
              prohibited items list
            </Link>
            .
          </span>
        </label>
      </div>
      )}

      {error && <p className="text-sm text-red-500">{error}</p>}

      <button
        type="submit"
        disabled={isDisabled}
        className="w-full rounded-xl bg-emerald-700 hover:bg-emerald-800 py-4 font-semibold text-white transition disabled:opacity-30"
      >
        {isLoading ? 'Saving…' : mode === 'create' ? 'Publish Listing' : 'Save Changes'}
      </button>
    </form>
  )
}
