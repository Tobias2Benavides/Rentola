'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { createClient } from '@/lib/supabase/client'
import type { AccountType } from '@/lib/types'

export default function EditProfilePage() {
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [userId, setUserId] = useState<string | null>(null)
  const [displayName, setDisplayName] = useState('')
  const [bio, setBio] = useState('')
  const [paymentInstructions, setPaymentInstructions] = useState('')
  // The lister's declaration has to be keepable up to date -- someone who
  // registers with the KVK mid-way has to be able to say so, and the terms
  // oblige them to. Same question and the same wording as signup.
  const [accountType, setAccountType] = useState<AccountType>('private')
  const [kvkNumber, setKvkNumber] = useState('')
  const [legalName, setLegalName] = useState('')
  const [vatNumber, setVatNumber] = useState('')
  const [businessAddress, setBusinessAddress] = useState('')
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isFetching, setIsFetching] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/sign-in'); return }

      setUserId(user.id)

      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single()

      if (profile) {
        setDisplayName(profile.display_name ?? '')
        setBio(profile.bio ?? '')
        setPaymentInstructions(profile.payment_instructions ?? '')
        setAccountType((profile.account_type as AccountType) ?? 'private')
        setKvkNumber(profile.kvk_number ?? '')
        setLegalName(profile.legal_name ?? '')
        setVatNumber(profile.vat_number ?? '')
        setBusinessAddress(profile.business_address ?? '')
        if (profile.avatar_url) {
          const { data } = supabase.storage.from('avatars').getPublicUrl(profile.avatar_url)
          setAvatarPreview(data.publicUrl)
        }
      }
      setIsFetching(false)
    }
    load()
  }, [router])

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setAvatarFile(file)
    setAvatarPreview(URL.createObjectURL(file))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!userId) return
    setError(null)
    setIsLoading(true)

    const supabase = createClient()

    let avatarPath: string | undefined
    if (avatarFile) {
      const ext = avatarFile.name.split('.').pop()
      const path = `${userId}/avatar.${ext}`
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(path, avatarFile, { upsert: true })
      if (uploadError) {
        setError(uploadError.message)
        setIsLoading(false)
        return
      }
      avatarPath = path
    }

    // Mirrors profiles_trader_details_required in migration 021 -- the DB
    // would reject it anyway, but a clear message beats a constraint error.
    if (accountType === 'trader' && (!kvkNumber.trim() || !legalName.trim())) {
      setError('A business account needs a KVK number and a registered legal name.')
      setIsLoading(false)
      return
    }

    const isTrader = accountType === 'trader'

    const { error: updateError } = await supabase
      .from('profiles')
      .update({
        display_name: displayName.trim() || null,
        bio: bio.trim() || null,
        payment_instructions: paymentInstructions.trim() || null,
        account_type: accountType,
        // Clear the business details when switching back to private, so a
        // stale KVK number can't linger behind a 'Private individual' badge.
        kvk_number: isTrader ? kvkNumber.trim() : null,
        legal_name: isTrader ? legalName.trim() : null,
        vat_number: isTrader ? vatNumber.trim() || null : null,
        business_address: isTrader ? businessAddress.trim() || null : null,
        ...(avatarPath ? { avatar_url: avatarPath } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId)

    setIsLoading(false)
    if (updateError) {
      setError(updateError.message)
    } else {
      router.push('/profile')
      router.refresh()
    }
  }

  if (isFetching) {
    return (
      <div className="flex justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-900 border-t-transparent" />
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-4">
        <button onClick={() => router.back()} className="text-sm font-medium text-gray-500 hover:text-gray-900">
          ← Back
        </button>
        <h1 className="text-2xl font-bold text-gray-900">Edit Profile</h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Avatar */}
        <div className="flex flex-col items-center gap-4">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="relative h-24 w-24 cursor-pointer overflow-hidden rounded-full bg-gray-200 transition hover:opacity-80"
          >
            {avatarPreview ? (
              <Image src={avatarPreview} alt="Avatar" fill className="object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center">
                <svg className="h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </div>
            )}
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="text-sm font-medium text-emerald-700 hover:text-emerald-800 underline underline-offset-4"
          >
            {avatarPreview ? 'Change photo' : 'Add photo'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {/* Display name */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            Display Name
          </label>
          <input
            type="text"
            placeholder="Your name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full rounded-xl bg-gray-100 px-4 py-3.5 text-gray-900 placeholder-gray-400 outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        {/* Bio */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            Bio
          </label>
          <textarea
            placeholder="Tell others about yourself…"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={4}
            className="w-full resize-none rounded-xl bg-gray-100 px-4 py-3.5 text-gray-900 placeholder-gray-400 outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        {/* Declared capacity -- shown on every listing */}
        <fieldset data-testid="account-type-declaration" className="space-y-2 rounded-xl bg-gray-50 p-4">
          <legend className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            Are you renting out as a private individual, or in the course of a business or
            profession?
          </legend>
          <p className="text-xs text-gray-400">
            Shown to renters on every listing you post. Keep it accurate — if this changes, change
            it here.
          </p>

          {([
            { value: 'private' as const, label: 'As a private individual' },
            { value: 'trader' as const, label: 'In the course of a business or profession' },
          ]).map((option) => (
            <label
              key={option.value}
              className={`flex cursor-pointer items-center gap-2.5 rounded-xl bg-white p-3 text-sm ring-1 transition ${
                accountType === option.value ? 'ring-2 ring-emerald-600' : 'ring-gray-200'
              }`}
            >
              <input
                type="radio"
                name="account_type"
                value={option.value}
                checked={accountType === option.value}
                onChange={() => setAccountType(option.value)}
                className="h-4 w-4 shrink-0 border-gray-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span className="font-medium text-gray-900">{option.label}</span>
            </label>
          ))}

          {accountType === 'trader' && (
            <div className="space-y-3 border-t border-gray-200 pt-3">
              <p className="text-xs leading-relaxed text-gray-500">
                As a trader you owe renters the full set of EU consumer rights, including the 14-day
                right of withdrawal.
              </p>
              <input
                type="text"
                placeholder="Registered legal name (as at the KVK)"
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                className="w-full rounded-xl bg-white px-4 py-3 text-sm text-gray-900 placeholder-gray-400 ring-1 ring-gray-200 outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <input
                type="text"
                inputMode="numeric"
                placeholder="KVK number"
                value={kvkNumber}
                onChange={(e) => setKvkNumber(e.target.value)}
                className="w-full rounded-xl bg-white px-4 py-3 text-sm text-gray-900 placeholder-gray-400 ring-1 ring-gray-200 outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <input
                type="text"
                placeholder="VAT number (optional)"
                value={vatNumber}
                onChange={(e) => setVatNumber(e.target.value)}
                className="w-full rounded-xl bg-white px-4 py-3 text-sm text-gray-900 placeholder-gray-400 ring-1 ring-gray-200 outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <input
                type="text"
                placeholder="Business address (optional)"
                value={businessAddress}
                onChange={(e) => setBusinessAddress(e.target.value)}
                className="w-full rounded-xl bg-white px-4 py-3 text-sm text-gray-900 placeholder-gray-400 ring-1 ring-gray-200 outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          )}
        </fieldset>

        {/* Payment instructions */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            Payment instructions
          </label>
          <textarea
            placeholder="e.g. a Tikkie link, or your IBAN -- shown to renters until you connect Stripe payouts"
            value={paymentInstructions}
            onChange={(e) => setPaymentInstructions(e.target.value)}
            rows={3}
            className="w-full resize-none rounded-xl bg-gray-100 px-4 py-3.5 text-gray-900 placeholder-gray-400 outline-none focus:ring-2 focus:ring-emerald-600"
          />
          <p className="text-xs text-gray-400">
            Only used while you haven&apos;t connected Stripe payouts yet. Once you do, renters pay through Stripe instead.
          </p>
        </div>

        {error && <p className="text-sm text-red-500">{error}</p>}

        <button
          type="submit"
          disabled={isLoading}
          className="w-full rounded-xl bg-emerald-700 hover:bg-emerald-800 py-4 font-semibold text-white transition disabled:opacity-30"
        >
          {isLoading ? 'Saving…' : 'Save Changes'}
        </button>
      </form>
    </div>
  )
}
