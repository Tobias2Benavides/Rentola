'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { ACADEMIC_EMAIL_HINT } from '@/lib/studentDomains'
import { StudentBadge } from '@/components/ListerStatus'

// Opt-in panel for the verified-student badge. Entirely optional: nothing
// in signup, listing or renting depends on it, and the copy says so rather
// than nudging. The badge is a safety signal for people handing physical
// items to strangers, not a membership requirement.
export default function StudentVerification({
  isVerified,
  studentEmail,
}: {
  isVerified: boolean
  studentEmail: string | null
}) {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)

  async function handleStart(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setSentTo(null)
    setIsLoading(true)

    const res = await fetch('/api/student-verification/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    })
    const body = await res.json().catch(() => ({}))

    setIsLoading(false)
    if (!res.ok) {
      setError(body?.error ?? 'Could not start verification.')
      return
    }
    setSentTo(body?.email ?? email)
    setEmail('')
  }

  async function handleRemove() {
    setError(null)
    setIsLoading(true)
    const supabase = createClient()
    const { error: rpcError } = await supabase.rpc('remove_student_verification')
    setIsLoading(false)
    if (rpcError) {
      setError(rpcError.message)
      return
    }
    router.refresh()
  }

  return (
    <div
      data-testid="student-verification"
      className="space-y-3 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-gray-900/5"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="font-semibold text-gray-900">Student verification</p>
        {isVerified && <StudentBadge />}
      </div>

      {isVerified ? (
        <>
          <p className="text-sm text-gray-500">
            Confirmed{studentEmail ? ` with ${studentEmail}` : ''}. The badge shows on your profile
            and on your listings.
          </p>
          <button
            type="button"
            onClick={handleRemove}
            disabled={isLoading}
            className="text-sm font-medium text-gray-400 underline underline-offset-4 hover:text-gray-600 disabled:opacity-40"
          >
            {isLoading ? 'Removing…' : 'Remove the badge'}
          </button>
        </>
      ) : (
        <>
          <p className="text-sm text-gray-500">
            Optional. Confirm a university email address to show a verified-student badge, so people
            renting from you have one more signal about who you are. Everything on Rentify works
            exactly the same without it.
          </p>
          <form onSubmit={handleStart} className="space-y-2">
            <input
              type="email"
              placeholder="you@tilburguniversity.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="off"
              className="w-full rounded-xl bg-gray-100 px-4 py-3 text-sm text-gray-900 placeholder-gray-400 outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <p className="text-xs text-gray-400">{ACADEMIC_EMAIL_HINT}</p>
            <button
              type="submit"
              disabled={!email.trim() || isLoading}
              className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-30"
            >
              {isLoading ? 'Sending…' : 'Send confirmation email'}
            </button>
          </form>
        </>
      )}

      {sentTo && (
        <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
          Confirmation link sent to {sentTo}. Open it within 24 hours to earn the badge.
        </p>
      )}
      {error && <p className="text-sm text-red-500">{error}</p>}
    </div>
  )
}
