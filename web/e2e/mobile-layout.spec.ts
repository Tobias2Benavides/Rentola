import { test, expect } from '@playwright/test'
import { signIn } from './auth'

// The nav used to render all six links in one unbreakable row, which
// overflowed a phone and made the browser shrink the whole page to fit.
// These run at iPhone width so that regression fails here instead of in
// someone's WhatsApp screenshot.
test.use({ viewport: { width: 375, height: 812 } })

test.beforeEach(async ({ page }) => {
  await signIn(page)
})

test('browse fits the viewport with no horizontal scroll', async ({ page }) => {
  await page.goto('/browse')
  await expect(page.getByRole('heading', { name: 'Browse' })).toBeVisible()

  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 1)
})

test('nav collapses into a toggle menu that opens and navigates', async ({ page }) => {
  await page.goto('/browse')

  const toggle = page.getByTestId('mobile-menu-toggle')
  await expect(toggle).toBeVisible()
  await expect(page.getByRole('link', { name: 'My Listings' })).toBeHidden()

  await toggle.click()
  const menu = page.locator('#mobile-menu')
  await expect(menu).toBeVisible()

  await menu.getByRole('link', { name: 'Earnings' }).click()
  await page.waitForURL('/earnings')
  await expect(menu).toBeHidden()
})

test('search controls stack and stay usable at phone width', async ({ page }) => {
  await page.goto('/browse')

  const input = page.getByPlaceholder('Search listings…')
  await expect(input).toBeVisible()
  const box = await input.boundingBox()
  expect(box!.width).toBeGreaterThan(200)

  await page.getByTestId('category-trigger').click()
  await page.getByRole('button', { name: 'Musical Instruments' }).click()
  await page.getByRole('button', { name: 'Search' }).click()
  await expect(page).toHaveURL(/category=Musical(\+|%20)Instruments/)
})

// Rendering the bell once per breakpoint (one copy in the desktop nav, one in
// the mobile row) crashed every signed-in page: createBrowserClient is a
// singleton, supabase.channel() hands back the channel the first copy already
// subscribed to, and .on('postgres_changes') on a joined channel throws.
// React escalated that to "Application error: a client-side exception".
test('exactly one notification bell is mounted at phone width', async ({ page }) => {
  await page.goto('/browse')
  await expect(page.getByLabel('Notifications')).toHaveCount(1)
  await expect(page.getByText('Application error')).toHaveCount(0)
})

test.describe('at desktop width', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('exactly one notification bell is mounted', async ({ page }) => {
    await page.goto('/browse')
    await expect(page.getByLabel('Notifications')).toHaveCount(1)
    await expect(page.getByTestId('mobile-menu-toggle')).toBeHidden()
    await expect(page.getByRole('link', { name: 'My Listings' })).toBeVisible()
    await expect(page.getByText('Application error')).toHaveCount(0)
  })
})
