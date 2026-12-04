import { test, expect } from '@playwright/test'
import { signIn } from './auth'
import { SUGGESTED_ITEMS, suggestedListingHref } from '../lib/suggestedItems'

test.beforeEach(async ({ page }) => {
  await signIn(page)
})

test('the request prompt is reachable from browse', async ({ page }) => {
  await page.goto('/browse')

  const prompt = page.getByTestId('request-prompt')
  await expect(prompt).toBeVisible()

  await prompt.getByRole('link', { name: 'Request an item' }).click()
  await page.waitForURL('/requests/new')
})

test('suggestions are hidden once a search is active', async ({ page }) => {
  await page.goto('/browse?q=bike')
  await expect(page.getByTestId('suggested-items')).toHaveCount(0)
  // The request prompt is the point of a search that found nothing, so it stays.
  await expect(page.getByTestId('request-prompt')).toBeVisible()
})

// Depends on the seeded catalogue staying under SUGGESTION_THRESHOLD. If this
// starts failing because the fixtures grew, that is the prompts correctly
// retiring themselves, not a regression -- drop the assertion then.
test('suggestions show on the unfiltered page while the catalogue is thin', async ({ page }) => {
  await page.goto('/browse')
  await expect(page.getByTestId('suggested-items')).toBeVisible()
})

test('a suggestion opens the listing form already filled in', async ({ page }) => {
  const item = SUGGESTED_ITEMS[0]
  await page.goto(suggestedListingHref(item))

  await expect(page.getByPlaceholder('e.g. Electric pressure washer')).toHaveValue(item.title)
  await expect(page.getByPlaceholder('15.00')).toHaveValue(String(item.pricePerDay))
})

test('the blank listing form stays blank', async ({ page }) => {
  await page.goto('/listings/new')

  await expect(page.getByPlaceholder('e.g. Electric pressure washer')).toHaveValue('')
  await expect(page.getByPlaceholder('15.00')).toHaveValue('')
})
