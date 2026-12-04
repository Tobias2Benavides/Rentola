import type { Category } from '@/lib/categories'

// Prompts for the Browse page while the marketplace is still thin. Two jobs:
// tell a new lister what is worth listing, and anchor a sensible price so
// nobody lists a drill at EUR 1 or a projector at EUR 60.
//
// Prices are per day in EUR, aimed at the student market in Tilburg and
// Breda. They are deliberately a starting point, not a rule -- the listing
// form prefills them and the lister is free to change the number.
export interface SuggestedItem {
  title: string
  category: Category
  pricePerDay: number
}

export const SUGGESTED_ITEMS: SuggestedItem[] = [
  { title: 'Projector', category: 'Electronics', pricePerDay: 12 },
  { title: 'Party speaker', category: 'Party & Events', pricePerDay: 20 },
  { title: 'Power drill', category: 'Tools & Equipment', pricePerDay: 7 },
  { title: 'Tent (2 person)', category: 'Outdoor & Camping', pricePerDay: 8 },
  { title: 'Hand truck', category: 'Home & Garden', pricePerDay: 8 },
  { title: 'Camera', category: 'Electronics', pricePerDay: 15 },
  { title: 'Folding table and chairs', category: 'Party & Events', pricePerDay: 10 },
  { title: 'Sleeping bag', category: 'Outdoor & Camping', pricePerDay: 5 },
  { title: 'Bike carrier', category: 'Vehicles', pricePerDay: 15 },
  { title: 'Acoustic guitar', category: 'Musical Instruments', pricePerDay: 8 },
  { title: 'Ladder', category: 'Tools & Equipment', pricePerDay: 6 },
  { title: 'Snowboard', category: 'Sports & Fitness', pricePerDay: 12 },
]

// Below this many listings the page still reads as empty, so the prompts
// stay up. Once there is a real market they would be noise, and they go.
export const SUGGESTION_THRESHOLD = 6

export function suggestedListingHref({ title, category, pricePerDay }: SuggestedItem) {
  const params = new URLSearchParams({
    title,
    category,
    price: String(pricePerDay),
  })
  return `/listings/new?${params.toString()}`
}
