import { expect, test } from '@playwright/test'
import { installMocks, waitForDeck } from './fixtures.js'

test('a failed request offers a retry that recovers', async ({ page }) => {
  await installMocks(page, { search: 'error' })
  await page.goto('/')

  await expect(page.locator('.panel__title')).toHaveText('The vault is closed')
  await expect(page.locator('.panel__body')).toContainText('did not respond (500)')
  await expect(page.locator('.action--acquire')).toBeDisabled()
  await expect(page.locator('.action--decline')).toBeDisabled()

  // Let the next attempt succeed, then retry.
  await installMocks(page, { search: 'ok' })
  await page.locator('.panel__action').click()

  await waitForDeck(page)
  await expect(page.locator('.card--top .label__title em')).toHaveText('Test Work 0')
  await expect(page.locator('.action--acquire')).toBeEnabled()
})

test('a blocked image leaves the label standing', async ({ page }) => {
  await installMocks(page, { brokenImages: true })
  await page.goto('/')
  await waitForDeck(page)

  await expect(page.locator('.card--top .card__unavailable')).toHaveText(
    'Image unavailable — the label still stands',
  )
  // The record itself is still fully readable.
  await expect(page.locator('.card--top .label__title em')).toHaveText('Test Work 0')
  await expect(page.locator('.card--top .label__medium')).toHaveText('Medium 0')
})

test('a loading deck shows a placeholder rather than an empty stage', async ({ page }) => {
  await page.route('**/api.artic.edu/api/v1/artworks/search*', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ pagination: { total: 0 }, data: [] }),
    })
  })

  await page.goto('/')
  await expect(page.locator('.card--skeleton')).toBeVisible()
})

test('the app recovers from corrupt stored data', async ({ page }) => {
  await installMocks(page)
  await page.goto('/')
  await page.evaluate(() => localStorage.setItem('arttinder.likes.v1', '{not json'))
  await page.reload()

  await waitForDeck(page)
  await expect(page.locator('.tab__count')).toHaveCount(0)
})

test('the two views can be switched between', async ({ page }) => {
  await installMocks(page)
  await page.goto('/')
  await waitForDeck(page)

  const floor = page.getByRole('button', { name: 'The floor', exact: true })
  const collection = page.getByRole('button', { name: /Collection/ })

  await expect(floor).toHaveAttribute('aria-current', 'page')

  await collection.click()
  await expect(collection).toHaveAttribute('aria-current', 'page')
  await expect(page.locator('.card--top')).toHaveCount(0)

  await floor.click()
  await expect(page.locator('.card--top')).toBeVisible()
})
