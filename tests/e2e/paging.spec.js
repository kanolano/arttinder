import { expect, test } from '@playwright/test'
import { POOL_SIZE, installMocks, passCard, topTitle, waitForDeck } from './fixtures.js'

// Regressions for two faults found in use: the deck re-read the same works
// forever (so "load more" could never deliver anything), and switching rooms
// wiped the record of what had been seen.

test('reading forward never deals the same work twice', async ({ page }) => {
  test.setTimeout(60_000)
  await installMocks(page)
  await page.goto('/')
  await waitForDeck(page)

  const seen = []
  for (let i = 0; i < 40; i += 1) {
    seen.push(await passCard(page))
  }

  expect(new Set(seen).size).toBe(seen.length)
})

test('the deck keeps producing works past the first page', async ({ page }) => {
  test.setTimeout(45_000)
  await installMocks(page)
  await page.goto('/')
  await waitForDeck(page)

  // A page is 20 works. If paging is broken this dries up at the first page.
  for (let i = 0; i < 25; i += 1) {
    await passCard(page)
  }

  await expect(page.locator('.card--top')).toBeVisible()
  await expect(page.locator('.panel__title')).toHaveCount(0)
})

test('works already seen do not come back when rooms are switched', async ({ page }) => {
  test.setTimeout(45_000)
  await installMocks(page)
  await page.goto('/')
  await waitForDeck(page)

  const seen = []
  for (let i = 0; i < 6; i += 1) seen.push(await passCard(page))

  // Into another room, and back again.
  await page.locator('.filter__select').first().selectOption('PC-7')
  await waitForDeck(page)
  for (let i = 0; i < 3; i += 1) seen.push(await passCard(page))

  await page.locator('.filter__select').first().selectOption('all')
  await waitForDeck(page)
  for (let i = 0; i < 6; i += 1) seen.push(await passCard(page))

  expect(new Set(seen).size).toBe(seen.length)
})

test('a room resumes where it was left rather than restarting', async ({ page }) => {
  await installMocks(page)
  await page.goto('/')
  await waitForDeck(page)

  const first = await topTitle(page)
  for (let i = 0; i < 4; i += 1) await passCard(page)
  const wasShowing = await topTitle(page)

  await page.locator('.filter__select').first().selectOption('PC-7')
  await waitForDeck(page)
  await page.locator('.filter__select').first().selectOption('all')
  await waitForDeck(page)

  const afterReturn = await topTitle(page)
  expect(afterReturn).not.toBe(first)
  expect(afterReturn).not.toBe(wasShowing) // that one was already passed on
})

test('an exhausted room offers a restart that actually deals works again', async ({ page }) => {
  test.setTimeout(90_000)
  // A deliberately tiny collection, so the end of it is reachable quickly.
  await installMocks(page, { poolSize: 9 })
  await page.goto('/')
  await waitForDeck(page)

  const panel = page.locator('.panel__title')
  await expect
    .poll(
      async () => {
        if ((await panel.count()) > 0) return true
        await page.locator('.action--decline').click({ timeout: 2000 }).catch(() => {})
        return (await panel.count()) > 0
      },
      { timeout: 60_000, intervals: [150] },
    )
    .toBe(true)

  await expect(panel).toHaveText('You have seen it all')

  // The button must produce cards, not merely re-render the same panel.
  await page.getByRole('button', { name: 'Start over' }).click()

  await waitForDeck(page)
  await expect(panel).toHaveCount(0)
  await expect(page.locator('.card--top .label__title em')).toBeVisible()
})

test('the deck reads by cursor, never by offset', async ({ page }) => {
  test.setTimeout(45_000)
  const queries = []
  await installMocks(page)
  await page.route('**/api.artic.edu/api/v1/artworks/search*', async (route) => {
    const url = new URL(route.request().url())
    queries.push({
      page: url.searchParams.get('page'),
      must: JSON.parse(url.searchParams.get('params')).query.bool.must,
    })
    await route.fallback()
  })

  await page.goto('/')
  await waitForDeck(page)
  for (let i = 0; i < 22; i += 1) await passCard(page)

  expect(queries.length).toBeGreaterThan(1)
  // Offset paging cannot reach past the API's 1000-result ceiling.
  for (const query of queries) expect(query.page ?? '1').toBe('1')
  // Later reads must carry a cursor, or they would re-read the same works.
  const later = queries.at(-1).must
  expect(JSON.stringify(later)).toContain('"id"')
})

test('sessions do not all open on the same work', async ({ page }) => {
  await installMocks(page, { startAt: 0 })
  await page.goto('/')
  await waitForDeck(page)
  const fromStart = await topTitle(page)

  // A different opening cursor lands deeper into the collection.
  await installMocks(page, { startAt: 0.5 })
  await page.goto('/')
  await waitForDeck(page)

  expect(await topTitle(page)).not.toBe(fromStart)
})
