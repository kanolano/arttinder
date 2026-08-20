import { expect, test } from '@playwright/test'
import { POOL, installMocks, readLikes, waitForDeck } from './fixtures.js'

const ID = (index) => POOL[index].id

// Capture what a download would have contained, without writing a file.
async function captureDownload(page, trigger) {
  await page.evaluate(() => {
    window.__downloads = []
    const realCreate = URL.createObjectURL
    URL.createObjectURL = (blob) => {
      window.__downloads.push(blob)
      return realCreate.call(URL, blob)
    }
    HTMLAnchorElement.prototype.click = function () {
      window.__downloads[window.__downloads.length - 1].filename = this.download
    }
  })
  await trigger()
  return page.evaluate(async () => {
    const blob = window.__downloads.at(-1)
    return { filename: blob.filename, type: blob.type, text: await blob.text() }
  })
}

async function acquire(page, count) {
  for (let i = 0; i < count; i += 1) {
    await page.locator('.action--acquire').click()
    await expect(page.locator('.tab__count')).toHaveText(String(i + 1))
  }
}

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await installMocks(page)
  await page.goto('/')
  await waitForDeck(page)
})

test('the share link carries the acquired work ids', async ({ page }) => {
  await acquire(page, 2)
  await page.getByRole('button', { name: /Collection/ }).click()

  await page.getByRole('button', { name: 'Copy share link' }).click()

  await expect(page.getByRole('button', { name: 'Link copied' })).toBeVisible()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied).toBe(`http://localhost:5173/#c=${ID(1)},${ID(0)}`)
})

test('a shared link offers its works for import', async ({ page }) => {
  await page.goto(`/#c=${ID(0)},${ID(2)}`)

  const banner = page.locator('.share-banner')
  await expect(banner).toBeVisible()
  await expect(banner.locator('.share-banner__text')).toHaveText(
    'A shared collection of 2 works came in with this link.',
  )

  await banner.getByRole('button', { name: 'Add to my collection' }).click()

  await expect(banner).toHaveCount(0)
  await expect(page.locator('.tab__count')).toHaveText('2')
  expect(await readLikes(page)).toMatchObject([{ id: ID(0) }, { id: ID(2) }])
  expect(new URL(page.url()).hash).toBe('')
})

test('a shared link pasted into an open tab is noticed', async ({ page }) => {
  await page.evaluate((id) => {
    window.location.hash = `c=${id}`
  }, ID(3))

  await expect(page.locator('.share-banner')).toBeVisible()
  await page.getByRole('button', { name: 'Add to my collection' }).click()
  await expect(page.locator('.tab__count')).toHaveText('1')
})

test('a shared collection can be declined', async ({ page }) => {
  await page.goto(`/#c=${ID(0)}`)
  await expect(page.locator('.share-banner')).toBeVisible()

  await page.getByRole('button', { name: 'Dismiss' }).click()

  await expect(page.locator('.share-banner')).toHaveCount(0)
  expect(await readLikes(page)).toEqual([])
})

test('a malformed share link is ignored', async ({ page }) => {
  await page.goto('/#c=not-an-id')
  await waitForDeck(page)
  await expect(page.locator('.share-banner')).toHaveCount(0)
})

test('importing never duplicates a work already held', async ({ page }) => {
  await acquire(page, 1) // acquires the first work
  await page.evaluate(([a, b]) => {
    window.location.hash = `c=${a},${b}`
  }, [ID(0), ID(1)])

  await page.getByRole('button', { name: 'Add to my collection' }).click()

  await expect(page.locator('.tab__count')).toHaveText('2')
  expect(await readLikes(page)).toHaveLength(2)
})

test('the collection downloads as JSON', async ({ page }) => {
  await acquire(page, 2)
  await page.getByRole('button', { name: /Collection/ }).click()

  const file = await captureDownload(page, () =>
    page.getByRole('button', { name: 'Download data' }).click(),
  )

  expect(file.filename).toMatch(/^arttinder-collection-\d{4}-\d{2}-\d{2}\.json$/)
  expect(file.type).toBe('application/json')

  const payload = JSON.parse(file.text)
  expect(payload.count).toBe(2)
  expect(payload.works.map((w) => w.title)).toEqual(['Test Work 1', 'Test Work 0'])
  expect(payload.source).toContain('Art Institute of Chicago')
})

test('the collection downloads as a standalone gallery page', async ({ page }) => {
  await acquire(page, 2)
  await page.getByRole('button', { name: /Collection/ }).click()

  const file = await captureDownload(page, () =>
    page.getByRole('button', { name: 'Download gallery' }).click(),
  )

  expect(file.filename).toMatch(/^arttinder-collection-\d{4}-\d{2}-\d{2}\.html$/)
  expect(file.type).toBe('text/html')
  expect(file.text).toContain('<!doctype html>')
  expect(file.text.match(/<figure>/g)).toHaveLength(2)
  expect(file.text).toContain('Test Work 0')

  // A downloaded file has no proxy, so image URLs must name the origin host.
  const sources = [...file.text.matchAll(/<img src="([^"]+)"/g)].map((m) => m[1])
  expect(sources).toHaveLength(2)
  for (const src of sources) {
    expect(src.startsWith('https://www.artic.edu/iiif/2/')).toBe(true)
  }
})

test('export tools are hidden while the collection is empty', async ({ page }) => {
  await page.getByRole('button', { name: /Collection/ }).click()
  await expect(page.locator('.collection__tool')).toHaveCount(0)
})
