import { expect, test } from '@playwright/test'
import { installMocks, readLikes, waitForDeck } from './fixtures.js'

async function acquire(page, count) {
  for (let i = 0; i < count; i += 1) {
    await page.locator('.action--acquire').click()
    await expect(page.locator('.tab__count')).toHaveText(String(i + 1))
  }
}

test.beforeEach(async ({ page }) => {
  await installMocks(page)
  await page.goto('/')
  await waitForDeck(page)
})

test('acquired works appear in the collection, newest first', async ({ page }) => {
  await acquire(page, 3)
  await page.getByRole('button', { name: /Collection/ }).click()

  await expect(page.locator('.piece')).toHaveCount(3)
  await expect(page.locator('.collection__count')).toHaveText('3 works')
  await expect(page.locator('.piece__title em')).toHaveText([
    'Test Work 2',
    'Test Work 1',
    'Test Work 0',
  ])
})

test('the count reads as singular for one work', async ({ page }) => {
  await acquire(page, 1)
  await page.getByRole('button', { name: /Collection/ }).click()
  await expect(page.locator('.collection__count')).toHaveText('1 work')
})

test('a single work can be removed', async ({ page }) => {
  await acquire(page, 2)
  await page.getByRole('button', { name: /Collection/ }).click()

  await page.locator('.piece').first().locator('.piece__remove').click()

  await expect(page.locator('.piece')).toHaveCount(1)
  await expect(page.locator('.piece__title em')).toHaveText(['Test Work 0'])
  expect(await readLikes(page)).toMatchObject([{ title: 'Test Work 0' }])
})

test('deaccession all empties the collection', async ({ page }) => {
  await acquire(page, 2)
  await page.getByRole('button', { name: /Collection/ }).click()

  await page.locator('.collection__clear').click()

  await expect(page.locator('.panel__title')).toHaveText('Nothing acquired yet')
  expect(await readLikes(page)).toEqual([])
})

test('the empty collection offers a way back to the deck', async ({ page }) => {
  await page.getByRole('button', { name: /Collection/ }).click()

  await expect(page.locator('.panel__title')).toHaveText('Nothing acquired yet')
  await page.locator('.panel__action').click()

  await expect(page.locator('.card--top')).toBeVisible()
})

test('the collection survives a reload', async ({ page }) => {
  await acquire(page, 2)

  await page.reload()
  await waitForDeck(page)

  await expect(page.locator('.tab__count')).toHaveText('2')
  await page.getByRole('button', { name: /Collection/ }).click()
  await expect(page.locator('.piece')).toHaveCount(2)
})

test('the same work is never acquired twice', async ({ page }) => {
  await page.locator('.action--acquire').click()
  await expect(page.locator('.tab__count')).toHaveText('1')

  // Undo puts the work back on top; acquiring it again must not double-count.
  await page.locator('.action--undo').click()
  await expect(page.locator('.tab__count')).toHaveCount(0)
  await page.locator('.action--acquire').click()

  await expect(page.locator('.tab__count')).toHaveText('1')
  expect(await readLikes(page)).toHaveLength(1)
})

test('records persist enough to render without refetching', async ({ page }) => {
  await acquire(page, 1)
  const [work] = await readLikes(page)

  expect(work).toMatchObject({
    id: 1000,
    title: 'Test Work 0',
    imageId: 'image-0',
    artistLine: 'Artist 0 (Test, 1800–1880)',
  })
  // A full URL would go stale if the image base ever changed.
  expect(work.imageUrl).toBeUndefined()
})
