// The visible half of 022_listing_kind.sql: a joke listing says so
// everywhere it appears, and says it before anyone works out from a
// missing booking form that something is odd.
//
// Plain presentational components with no hooks and no 'use client', for
// the same reason as components/ListerStatus.tsx -- the badge is rendered
// both from server components (Browse detail) and from inside a client
// component (the Browse card grid) and the wording must not drift.

// One sentence, in one place. If it changes it must change in
// web/content/legal/en/prohibited.md ("Joke listings") as well.
export const JOKE_LISTING_NOTICE =
  'This is a joke listing. It cannot be booked, nothing is for hire here, and no money ' +
  'changes hands. The rules against harassment, hate and using someone else without their ' +
  'say-so apply to it exactly as they do to a real listing.'

export function JokeListingBadge({ className = '' }: { className?: string }) {
  return (
    <span
      data-testid="joke-listing-badge"
      title="A joke listing — not actually for rent"
      className={`inline-flex items-center gap-1.5 rounded-full bg-fuchsia-50 px-2.5 py-1 text-xs font-medium text-fuchsia-800 ${className}`}
    >
      <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
      Not actually for rent
    </span>
  )
}

export function JokeListingNotice({ className = '' }: { className?: string }) {
  return (
    <p
      data-testid="joke-listing-notice"
      className={`rounded-xl bg-fuchsia-50 p-3 text-xs leading-relaxed text-fuchsia-900 ${className}`}
    >
      {JOKE_LISTING_NOTICE}
    </p>
  )
}
