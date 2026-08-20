import { expect, test } from '@playwright/test'
import { installMocks, readLikes, waitForDeck } from './fixtures.js'

test.beforeEach(async ({ page }) => {
  await installMocks(page)
  await page.goto('/')
  await waitForDeck(page)
})

test('renders a stack of cards with a full wall label', async ({ page }) => {
  await expect(page.locator('.card')).toHaveCount(3)

  const top = page.locator('.card--top')
  await expect(top.locator('.label__artist')).toHaveText('Artist 0 (Test, 1800–1880)')
  await expect(top.locator('.label__title em')).toHaveText('Test Work 0')
  await expect(top.locator('.label__date')).toHaveText(', 1500')
  await expect(top.locator('.label__medium')).toHaveText('Medium 0')
  await expect(top.locator('.label__ref')).toHaveText('1900.0')
})

test('shows the artwork image once it loads', async ({ page }) => {
  const image = page.locator('.card--top .card__image')
  await expect(image).toHaveClass(/is-loaded/)
  await expect(page.locator('.card__unavailable')).toHaveCount(0)
})

test('the acquire button keeps the work and advances the deck', async ({ page }) => {
  await page.locator('.action--acquire').click()

  await expect(page.locator('.card--top .label__title em')).toHaveText('Test Work 1')
  await expect(page.locator('.tab__count')).toHaveText('1')
  expect(await readLikes(page)).toMatchObject([{ title: 'Test Work 0' }])
})

test('the pass button advances without keeping the work', async ({ page }) => {
  await page.locator('.action--decline').click()

  await expect(page.locator('.card--top .label__title em')).toHaveText('Test Work 1')
  await expect(page.locator('.tab__count')).toHaveCount(0)
  expect(await readLikes(page)).toEqual([])
})

test('arrow keys decide, and Z undoes', async ({ page }) => {
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.card--top .label__title em')).toHaveText('Test Work 1')
  await expect(page.locator('.tab__count')).toHaveText('1')

  await page.keyboard.press('ArrowLeft')
  await expect(page.locator('.card--top .label__title em')).toHaveText('Test Work 2')
  await expect(page.locator('.tab__count')).toHaveText('1')

  await page.keyboard.press('z')
  await expect(page.locator('.card--top .label__title em')).toHaveText('Test Work 1')
})

test('undo takes back a like, not just the card', async ({ page }) => {
  await page.locator('.action--acquire').click()
  await expect(page.locator('.tab__count')).toHaveText('1')

  await page.locator('.action--undo').click()

  await expect(page.locator('.card--top .label__title em')).toHaveText('Test Work 0')
  await expect(page.locator('.tab__count')).toHaveCount(0)
  expect(await readLikes(page)).toEqual([])
})

test('undo is unavailable until a decision has been made', async ({ page }) => {
  await expect(page.locator('.action--undo')).toBeDisabled()
  await page.locator('.action--decline').click()
  await expect(page.locator('.action--undo')).toBeEnabled()
})

test('dragging right acquires the work', async ({ page }) => {
  const card = page.locator('.card--top .card__plate')
  const box = await card.boundingBox()

  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 220, box.y + box.height / 2, { steps: 12 })
  await page.mouse.up()

  await expect(page.locator('.card--top .label__title em')).toHaveText('Test Work 1')
  expect(await readLikes(page)).toMatchObject([{ title: 'Test Work 0' }])
})

test('dragging left passes on the work', async ({ page }) => {
  const card = page.locator('.card--top .card__plate')
  const box = await card.boundingBox()

  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 - 220, box.y + box.height / 2, { steps: 12 })
  await page.mouse.up()

  await expect(page.locator('.card--top .label__title em')).toHaveText('Test Work 1')
  expect(await readLikes(page)).toEqual([])
})

test('a short drag springs back instead of deciding', async ({ page }) => {
  const card = page.locator('.card--top .card__plate')
  const box = await card.boundingBox()

  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  // Under the distance threshold, and slow enough not to count as a flick.
  await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2, { steps: 25 })
  await page.mouse.up()

  await expect(page.locator('.card--top .label__title em')).toHaveText('Test Work 0')
  expect(await readLikes(page)).toEqual([])
})

test('the decision stamps fade in while dragging', async ({ page }) => {
  const card = page.locator('.card--top .card__plate')
  const box = await card.boundingBox()
  const acquireStamp = page.locator('.card--top .stamp--acquire')

  await expect(acquireStamp).toHaveCSS('opacity', '0')

  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 95, box.y + box.height / 2, { steps: 8 })

  await expect(acquireStamp).toHaveCSS('opacity', '1')
  await expect(page.locator('.card--top .stamp--decline')).toHaveCSS('opacity', '0')

  await page.mouse.up()
})

test('the deck refills as it is worked through', async ({ page }) => {
  for (let i = 0; i < 8; i += 1) {
    await page.locator('.action--decline').click()
    await expect(page.locator('.card--top .label__title em')).toHaveText(`Test Work ${i + 1}`)
  }
  await expect(page.locator('.card')).toHaveCount(3)
})
