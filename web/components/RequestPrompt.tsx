import Link from 'next/link'

// The request flow has existed since v3 but was only reachable from the nav
// and from /requests itself, so nobody browsing ever found it. Browse is
// where someone discovers the thing they wanted is not here yet.
export default function RequestPrompt() {
  return (
    <div
      data-testid="request-prompt"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-gray-300 px-5 py-4"
    >
      <div>
        <p className="text-sm font-semibold text-gray-900">Can&apos;t find what you need?</p>
        <p className="mt-0.5 text-sm text-gray-500">
          Post what you are looking for and anyone nearby who owns one can offer it.
        </p>
      </div>
      <Link
        href="/requests/new"
        className="shrink-0 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-800"
      >
        Request an item
      </Link>
    </div>
  )
}
