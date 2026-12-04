import Link from 'next/link'
import ListingForm from '@/components/ListingForm'
import { CATEGORIES } from '@/lib/categories'

// Browse's suggestion chips link here with the item already chosen, so the
// form opens part-filled instead of blank. Everything is still editable --
// the price in particular is a starting point, not a quote.
export default function NewListingPage({
  searchParams,
}: {
  searchParams: { title?: string; category?: string; price?: string }
}) {
  const title = searchParams.title?.trim() ?? ''

  // Only accept a category we actually offer; anything else falls back to
  // the form's own default rather than putting an unknown value in the
  // <select>, where it would render as a blank option.
  const category = CATEGORIES.find((c) => c === searchParams.category) ?? CATEGORIES[0]

  const parsedPrice = Number(searchParams.price)
  const pricePerDay = Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : 0

  const isPrefilled = title !== '' || pricePerDay > 0

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-4">
        <Link href="/listings" className="text-sm font-medium text-gray-500 hover:text-gray-900">
          ← Back
        </Link>
        <h1 className="text-2xl font-bold text-gray-900">List an Item</h1>
      </div>
      <ListingForm
        mode="create"
        initial={
          isPrefilled
            ? {
                title,
                description: null,
                category,
                price_per_day: pricePerDay,
                price_per_week: null,
                city: '',
                address: null,
                latitude: null,
                longitude: null,
                photos: [],
              }
            : undefined
        }
      />
    </div>
  )
}
