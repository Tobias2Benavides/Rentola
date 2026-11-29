import type { AccountType } from '@/lib/types'

// Disclosure of the lister's declared capacity, plus the consumer-rights
// warning that has to accompany a private one.
//
// art. 6:230m lid 3 BW requires an online marketplace to tell a consumer,
// before they are bound by a contract, whether the other party is a trader
// or a private individual -- on the basis of that party's own declaration
// -- and, where they are a private individual, to state that EU consumer
// protection does not apply. No micro-enterprise exemption, so this shows
// from the very first listing.
//
// Deliberately plain presentational components with no hooks and no
// 'use client', so the same markup can be rendered from a server component
// (the listing and rental pages) and from inside a client component (the
// booking form) without the text being written out twice and drifting.

// The exact sentence, in one place. If this wording changes it must change
// in web/content/legal/en/terms.md section 7 as well.
export const PRIVATE_LISTER_NOTICE =
  'You are renting from a private individual. EU consumer protection — including the ' +
  '14-day right of withdrawal and the statutory conformity guarantee — does not apply ' +
  'to this rental.'

export function ListerStatusBadge({
  accountType,
  kvkNumber,
  className = '',
}: {
  accountType: AccountType
  kvkNumber?: string | null
  className?: string
}) {
  const isTrader = accountType === 'trader'

  return (
    <span
      data-testid="lister-status-badge"
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
        isTrader ? 'bg-indigo-50 text-indigo-800' : 'bg-gray-100 text-gray-600'
      } ${className}`}
    >
      {isTrader ? (
        <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-5h6v5"
          />
        </svg>
      ) : (
        <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
          />
        </svg>
      )}
      {isTrader
        ? kvkNumber
          ? `Business (KVK ${kvkNumber})`
          : 'Business'
        : 'Private individual'}
    </span>
  )
}

export function PrivateListerNotice({ className = '' }: { className?: string }) {
  return (
    <p
      data-testid="private-lister-notice"
      className={`rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-900 ${className}`}
    >
      {PRIVATE_LISTER_NOTICE}
    </p>
  )
}

// The optional verified-student badge. Earned by confirming an academic
// address as a secondary email (see lib/studentDomains.ts and
// app/api/student-verification/). Gates nothing -- its absence says
// nothing about an account.
export function StudentBadge({ className = '' }: { className?: string }) {
  return (
    <span
      data-testid="student-badge"
      title="This user confirmed an academic email address"
      className={`inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 ${className}`}
    >
      <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M12 14l9-5-9-5-9 5 9 5zm0 0v6m0-6l6.16-3.42A12 12 0 0112 20.5a12 12 0 01-6.16-9.92L12 14z"
        />
      </svg>
      Verified student
    </span>
  )
}
