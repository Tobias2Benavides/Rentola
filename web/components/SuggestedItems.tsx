import Link from 'next/link'
import { formatPrice } from '@/lib/format'
import { SUGGESTED_ITEMS, suggestedListingHref } from '@/lib/suggestedItems'

// Shown on Browse while the marketplace is thin. Each chip is a shortcut
// into the listing form with the title, category and a starting price
// already filled in, so "what would I even list?" has twelve answers.
export default function SuggestedItems() {
  return (
    <section
      data-testid="suggested-items"
      className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-gray-900/5"
    >
      <h2 className="font-semibold text-gray-900">Have one of these lying around?</h2>
      <p className="mt-1 text-sm text-gray-500">
        These rent well between students. Tap one to start a listing — the price is only a suggestion.
      </p>

      <ul className="mt-4 flex flex-wrap gap-2">
        {SUGGESTED_ITEMS.map((item) => (
          <li key={item.title}>
            <Link
              href={suggestedListingHref(item)}
              className="flex items-baseline gap-1.5 rounded-full border border-gray-200 px-3.5 py-2 text-sm text-gray-700 transition-colors hover:border-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
            >
              {item.title}
              <span className="text-xs text-gray-400">{formatPrice(item.pricePerDay)}/day</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
