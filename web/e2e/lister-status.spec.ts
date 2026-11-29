import { createClient } from '@supabase/supabase-js'
import { test, expect } from '@playwright/test'
import { signIn } from './auth'

// Covers the two things art. 6:230m lid 3 BW actually requires of us: the
// declaration cannot be skipped at signup, and the resulting status is
// disclosed on the listing and again in the booking flow, with the
// consumer-protection warning where the lister is private.
//
// Disposable accounts via the admin API rather than the shared test user,
// because these tests flip account_type -- which would race with other
// spec files (playwright.config.ts runs fullyParallel).
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)

const PRIVATE_NOTICE = /EU consumer protection[\s\S]*does not apply to this rental/

test('the signup declaration has no default and blocks submission until answered', async ({ page }) => {
  await page.goto('/sign-up')

  const declaration = page.getByTestId('account-type-declaration')
  await expect(declaration).toBeVisible()

  // Neither option pre-selected -- the declaration has to be the user's.
  await expect(page.getByRole('radio', { name: /As a private individual/ })).not.toBeChecked()
  await expect(page.getByRole('radio', { name: /in the course of a business/ })).not.toBeChecked()

  await page.getByPlaceholder('you@example.com').fill(`declaration-${Date.now()}@rentifyapp.nl`)
  await page.getByPlaceholder('At least 8 characters').fill('TestPassword123!')
  await page.getByPlaceholder('Re-enter your password').fill('TestPassword123!')
  await page.getByLabel(/I am 18 or older/).check()

  await expect(page.getByRole('button', { name: 'Create Account' })).toBeDisabled()
  await page.getByRole('radio', { name: /As a private individual/ }).check()
  await expect(page.getByRole('button', { name: 'Create Account' })).toBeEnabled()
})

test('choosing trader at signup requires a KVK number and a legal name', async ({ page }) => {
  await page.goto('/sign-up')
  await page.getByPlaceholder('you@example.com').fill(`trader-${Date.now()}@rentifyapp.nl`)
  await page.getByPlaceholder('At least 8 characters').fill('TestPassword123!')
  await page.getByPlaceholder('Re-enter your password').fill('TestPassword123!')
  await page.getByLabel(/I am 18 or older/).check()

  await page.getByRole('radio', { name: /in the course of a business/ }).check()
  await expect(page.getByRole('button', { name: 'Create Account' })).toBeDisabled()

  await page.getByPlaceholder('As registered with the KVK').fill('Example Rentals')
  await expect(page.getByRole('button', { name: 'Create Account' })).toBeDisabled()

  await page.getByPlaceholder('8 digits').fill('12345678')
  await expect(page.getByRole('button', { name: 'Create Account' })).toBeEnabled()
})

test('a private listing discloses the status and the consumer-protection warning', async ({ page }) => {
  await signIn(page)
  await page.goto('/browse')

  // Any listing will do -- the point is that the disclosure is on all of
  // them, so take the first card.
  await expect(page.getByTestId('lister-status-badge').first()).toBeVisible()
  await page.getByRole('link').filter({ has: page.getByTestId('lister-status-badge') }).first().click()

  await expect(page).toHaveURL(/\/browse\/[0-9a-f-]+/)
  await expect(page.getByTestId('lister-status-badge').first()).toBeVisible()

  const badgeText = await page.getByTestId('lister-status-badge').first().innerText()
  if (badgeText.includes('Private individual')) {
    // Once on the listing, and again inside the booking form before the
    // renter is bound.
    await expect(page.getByTestId('private-lister-notice').first()).toContainText(PRIVATE_NOTICE)
    await expect(page.getByTestId('private-lister-notice')).toHaveCount(2)
  } else {
    await expect(page.getByTestId('lister-status-badge').first()).toContainText(/Business/)
  }
})

test('a trader listing shows the KVK number instead of the private warning', async ({ page }) => {
  const { data: users } = await admin.auth.admin.listUsers()
  const testUser = users?.users.find((u) => u.email === process.env.TEST_USER_EMAIL)
  if (!testUser) throw new Error('TEST_USER_EMAIL account not found')

  const { data: listing } = await admin
    .from('listings')
    .select('id')
    .eq('owner_id', testUser.id)
    .eq('is_active', true)
    .limit(1)
    .single()
  if (!listing) throw new Error('the test user has no active listing to check')

  await admin
    .from('profiles')
    .update({ account_type: 'trader', kvk_number: '87654321', legal_name: 'Rentify Test BV' })
    .eq('id', testUser.id)

  try {
    await signIn(page)
    await page.goto(`/browse/${listing.id}`)

    await expect(page.getByTestId('lister-status-badge').first()).toContainText('Business (KVK 87654321)')
    await expect(page.getByTestId('private-lister-notice')).toHaveCount(0)
    await expect(page.getByText(/Trading as Rentify Test BV/)).toBeVisible()
  } finally {
    await admin
      .from('profiles')
      .update({ account_type: 'private', kvk_number: null, legal_name: null })
      .eq('id', testUser.id)
  }
})

test('a user cannot award themselves the student badge', async () => {
  // The badge may only be set by confirm_student_email(), which proves
  // control of the academic mailbox. An ordinary profile update from a
  // signed-in session must be refused by the guard trigger in
  // 021_account_type_and_student_badge.sql -- otherwise the badge is
  // self-award and attests nothing.
  const email = process.env.TEST_USER_EMAIL
  const password = process.env.TEST_USER_PASSWORD
  if (!email || !password) throw new Error('TEST_USER_EMAIL and TEST_USER_PASSWORD must be set')

  const asUser = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
  const { data: session, error: signInError } = await asUser.auth.signInWithPassword({ email, password })
  if (signInError || !session.user) throw signInError ?? new Error('sign-in failed')

  const { error } = await asUser
    .from('profiles')
    .update({ student_verified: true, student_verified_at: new Date().toISOString() })
    .eq('id', session.user.id)

  expect(error).not.toBeNull()
  expect(error?.message).toMatch(/verification flow/)

  // And the stored value really is untouched.
  const { data: profile } = await admin
    .from('profiles')
    .select('student_verified')
    .eq('id', session.user.id)
    .single()
  expect(profile?.student_verified).toBe(false)
})

test('a non-academic address is refused before any token is issued', async ({ page }) => {
  await signIn(page)

  const status = await page.evaluate(async () => {
    const res = await fetch('/api/student-verification/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'definitely-not-academic@gmail.com' }),
    })
    return res.status
  })

  expect(status).toBe(400)
})
