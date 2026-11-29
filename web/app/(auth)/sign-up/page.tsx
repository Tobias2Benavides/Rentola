'use client'

import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { recordTermsAcceptance } from '@/lib/termsAcceptance'
import type { AccountType } from '@/lib/types'

export default function SignUpPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [agreedToTerms, setAgreedToTerms] = useState(false)
  // Deliberately starts as null, not 'private': a default would be an
  // answer we put in the user's mouth, and art. 6:230m lid 3 BW wants the
  // lister's own declaration. Submit stays disabled until they pick one.
  const [accountType, setAccountType] = useState<AccountType | null>(null)
  const [kvkNumber, setKvkNumber] = useState('')
  const [legalName, setLegalName] = useState('')
  const [vatNumber, setVatNumber] = useState('')
  const [businessAddress, setBusinessAddress] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const traderDetailsMissing =
    accountType === 'trader' && (!kvkNumber.trim() || !legalName.trim())

  const isDisabled =
    !email ||
    !password ||
    !confirmPassword ||
    password !== confirmPassword ||
    !agreedToTerms ||
    accountType === null ||
    traderDetailsMissing ||
    isLoading

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    // Backstop for a submit that reaches here with no declaration (the
    // button is disabled, but never rely only on that for a required
    // legal disclosure).
    if (accountType === null) {
      setError('Please tell us whether you are renting out privately or as a business.')
      return
    }
    if (traderDetailsMissing) {
      setError('A business account needs a KVK number and a registered legal name.')
      return
    }

    setIsLoading(true)

    const supabase = createClient()
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        // Read by handle_new_user() in 021_account_type_and_student_badge.sql,
        // which writes it to profiles in the same transaction that creates
        // the row. Passed as metadata rather than a follow-up profiles
        // update because with email confirmation on there is no session
        // here yet, so RLS would reject that update.
        data:
          accountType === 'trader'
            ? {
                account_type: 'trader',
                kvk_number: kvkNumber.trim(),
                legal_name: legalName.trim(),
                vat_number: vatNumber.trim() || null,
                business_address: businessAddress.trim() || null,
              }
            : { account_type: 'private' },
      },
    })

    if (!error && data.session) {
      // Email confirmation is off (or already satisfied) -- a session
      // exists immediately, so record the acceptance now. Otherwise
      // TermsGateModal records it on first sign-in, once a session
      // exists, since RLS requires an authenticated user_id either way.
      await recordTermsAcceptance(supabase)
    }

    setIsLoading(false)
    if (error) {
      setError(error.message)
    } else {
      setSuccess(true)
    }
  }

  if (success) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white px-4">
        <div className="w-full max-w-md space-y-4 text-center">
          <div className="flex justify-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
              <svg className="h-8 w-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Check your email</h1>
          <p className="text-gray-500">
            We sent a confirmation link to <strong>{email}</strong>. Click it to activate your account.
          </p>
          <Link href="/sign-in" className="block text-sm font-medium text-emerald-700 hover:text-emerald-800 underline underline-offset-4">
            Back to sign in
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-white px-4">
      <div className="w-full max-w-md">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Create account</h1>
          <p className="mt-2 text-gray-500">Sign up to start renting</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Email
            </label>
            <input
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              className="w-full rounded-xl bg-gray-100 px-4 py-3.5 text-gray-900 placeholder-gray-400 outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Password
            </label>
            <input
              type="password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              className="w-full rounded-xl bg-gray-100 px-4 py-3.5 text-gray-900 placeholder-gray-400 outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Confirm Password
            </label>
            <input
              type="password"
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              className="w-full rounded-xl bg-gray-100 px-4 py-3.5 text-gray-900 placeholder-gray-400 outline-none focus:ring-2 focus:ring-emerald-600"
            />
            {confirmPassword && password !== confirmPassword && (
              <p className="text-xs text-red-500">Passwords do not match</p>
            )}
          </div>

          {/* Required trader/consumer declaration -- art. 6:230m lid 3 BW.
              Not skippable: there is no pre-selected option and the submit
              button stays disabled until one is chosen. */}
          <fieldset
            data-testid="account-type-declaration"
            className="space-y-2 rounded-xl bg-gray-50 p-4"
          >
            <legend className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Are you renting out as a private individual, or in the course of a business or
              profession?
            </legend>
            <p className="text-xs text-gray-400">
              Required. Renters are shown this on every listing you post, because the law entitles
              them to know who they are contracting with.
            </p>

            {([
              {
                value: 'private' as const,
                label: 'As a private individual',
                hint: 'You are renting out your own things, not as a business.',
              },
              {
                value: 'trader' as const,
                label: 'In the course of a business or profession',
                hint: 'You are a trader — registered with the KVK, or acting commercially.',
              },
            ]).map((option) => (
              <label
                key={option.value}
                className={`flex cursor-pointer items-start gap-2.5 rounded-xl bg-white p-3 text-sm ring-1 transition ${
                  accountType === option.value ? 'ring-2 ring-emerald-600' : 'ring-gray-200'
                }`}
              >
                <input
                  type="radio"
                  name="account_type"
                  value={option.value}
                  checked={accountType === option.value}
                  onChange={() => setAccountType(option.value)}
                  className="mt-0.5 h-4 w-4 shrink-0 border-gray-300 text-emerald-700 focus:ring-emerald-600"
                />
                <span>
                  <span className="block font-medium text-gray-900">{option.label}</span>
                  <span className="block text-xs text-gray-500">{option.hint}</span>
                </span>
              </label>
            ))}

            {accountType === 'private' && (
              <p className="text-xs leading-relaxed text-gray-500">
                Your listings will show a &ldquo;Private individual&rdquo; badge, and renters will
                be told that EU consumer protection does not apply to rentals from a private
                individual.
              </p>
            )}

            {accountType === 'trader' && (
              <div className="space-y-3 border-t border-gray-200 pt-3">
                <p className="text-xs leading-relaxed text-gray-500">
                  Your KVK number is shown on your listings. As a trader you owe renters the full
                  set of EU consumer rights, including the 14-day right of withdrawal.
                </p>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Registered legal name
                  </label>
                  <input
                    type="text"
                    placeholder="As registered with the KVK"
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                    className="w-full rounded-xl bg-white px-4 py-3 text-sm text-gray-900 placeholder-gray-400 ring-1 ring-gray-200 outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    KVK number
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="8 digits"
                    value={kvkNumber}
                    onChange={(e) => setKvkNumber(e.target.value)}
                    className="w-full rounded-xl bg-white px-4 py-3 text-sm text-gray-900 placeholder-gray-400 ring-1 ring-gray-200 outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    VAT number <span className="font-normal normal-case">(optional)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="NL123456789B01"
                    value={vatNumber}
                    onChange={(e) => setVatNumber(e.target.value)}
                    className="w-full rounded-xl bg-white px-4 py-3 text-sm text-gray-900 placeholder-gray-400 ring-1 ring-gray-200 outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Business address <span className="font-normal normal-case">(optional)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Street, postcode, city"
                    value={businessAddress}
                    onChange={(e) => setBusinessAddress(e.target.value)}
                    className="w-full rounded-xl bg-white px-4 py-3 text-sm text-gray-900 placeholder-gray-400 ring-1 ring-gray-200 outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
            )}
          </fieldset>

          <label className="flex items-start gap-2.5 text-xs text-gray-500">
            <input
              type="checkbox"
              checked={agreedToTerms}
              onChange={(e) => setAgreedToTerms(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span>
              I am 18 or older and I agree to the{' '}
              <Link href="/terms" target="_blank" className="underline underline-offset-4 hover:text-gray-700">
                Terms of Service
              </Link>
              , the{' '}
              <Link href="/rental-agreement" target="_blank" className="underline underline-offset-4 hover:text-gray-700">
                Rental Agreement
              </Link>
              , and the{' '}
              <Link href="/privacy" target="_blank" className="underline underline-offset-4 hover:text-gray-700">
                Privacy Policy
              </Link>
              .
            </span>
          </label>

          {error && <p className="text-sm text-red-500">{error}</p>}

          <button
            type="submit"
            disabled={isDisabled}
            className="w-full rounded-xl bg-emerald-700 hover:bg-emerald-800 py-4 font-semibold text-white transition disabled:opacity-30"
          >
            {isLoading ? 'Creating account…' : 'Create Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-gray-500">
          Already have an account?{' '}
          <Link href="/sign-in" className="font-medium text-emerald-700 hover:text-emerald-800 underline underline-offset-4">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  )
}
