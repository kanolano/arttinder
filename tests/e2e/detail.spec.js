import { expect, test } from '@playwright/test'
import { installMocks, waitForDeck } from './fixtures.js'

test.beforeEach(async ({ page }) => {
  await installMocks(page)
  await page.goto('/')
  await waitForDeck(page)
})

test('the full record opens from a card and shows the catalogue entry', async ({ page }) => {
  await page.locator('.card--top .label__more').click()

  const sheet = page.locator('.sheet')
  await expect(sheet).toBeVisible()
  await expect(sheet).toHaveAttribute('aria-modal', 'true')
  await expect(sheet.locator('.sheet__title em')).toHaveText('Test Work 0')
  await expect(sheet.locator('.sheet__artist')).toHaveText('Artist 0 (Test, 1800–1880)')

  // Fields that only arrive with the detail request.
  const facts = await sheet.locator('.sheet__fact dt').allTextContents()
  expect(facts).toEqual(
    expect.arrayContaining(['Artist', 'Date', 'Origin', 'Medium', 'Dimensions', 'Inscriptions']),
  )
  await expect(sheet.locator('.sheet__fact', { hasText: 'Dimensions' })).toContainText('10 × 20 cm')
  await expect(sheet.locator('.sheet__tags li')).toHaveText(['teststyle', 'testclass'])
})

test('the description is rendered as text, not markup', async ({ page }) => {
  await page.locator('.card--top .label__more').click()

  const blurb = page.locator('.sheet__blurb')
  await expect(blurb).toHaveText('A short description of work 0.')
  await expect(blurb.locator('em')).toHaveCount(0)
})

test('the sheet closes with its button and with Escape', async ({ page }) => {
  await page.locator('.card--top .label__more').click()
  await expect(page.locator('.sheet')).toBeVisible()
  await page.locator('.sheet__close').click()
  await expect(page.locator('.sheet')).toHaveCount(0)

  await page.locator('.card--top .label__more').click()
  await expect(page.locator('.sheet')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.sheet')).toHaveCount(0)
})

test('clicking the backdrop closes the sheet', async ({ page }) => {
  await page.locator('.card--top .label__more').click()
  await page.locator('.sheet__scrim').click({ position: { x: 5, y: 5 }, force: true })
  await expect(page.locator('.sheet')).toHaveCount(0)
})

test('deck shortcuts stand down while the sheet is open', async ({ page }) => {
  await page.locator('.card--top .label__more').click()
  await expect(page.locator('.sheet')).toBeVisible()

  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowLeft')

  await expect(page.locator('.tab__count')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('.card--top .label__title em')).toHaveText('Test Work 0')
})

test('the page behind the sheet cannot scroll', async ({ page }) => {
  await page.locator('.card--top .label__more').click()
  await expect(page.locator('body')).toHaveCSS('overflow', 'hidden')

  await page.keyboard.press('Escape')
  await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden')
})

test('opening the full record does not decide the card', async ({ page }) => {
  await page.locator('.card--top .label__more').click()
  await page.keyboard.press('Escape')

  await expect(page.locator('.card--top .label__title em')).toHaveText('Test Work 0')
  await expect(page.locator('.tab__count')).toHaveCount(0)
})

test('works in the collection open the same sheet', async ({ page }) => {
  await page.locator('.action--acquire').click()
  await page.getByRole('button', { name: /Collection/ }).click()

  await page.locator('.piece__open').first().click()

  await expect(page.locator('.sheet__title em')).toHaveText('Test Work 0')
})

test('a failed detail request still shows what the card knew', async ({ page }) => {
  await page.route(/api\.artic\.edu\/api\/v1\/artworks\/\d+/, (route) =>
    route.fulfill({ status: 500, contentType: 'text/plain', body: 'boom' }),
  )

  await page.locator('.card--top .label__more').click()

  await expect(page.locator('.sheet__title em')).toHaveText('Test Work 0')
  await expect(page.locator('.sheet__note')).toHaveText('Only the label data loaded for this work.')
})
