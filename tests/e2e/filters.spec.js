import { expect, test } from '@playwright/test'
import { installMocks, waitForDeck } from './fixtures.js'

const departmentSelect = (page) => page.locator('.filter__select').first()
const eraSelect = (page) => page.locator('.filter__select').nth(1)

test.beforeEach(async ({ page }) => {
  await installMocks(page)
  await page.goto('/')
  await waitForDeck(page)
})

test('offers only departments that hold public-domain works', async ({ page }) => {
  const options = await departmentSelect(page).locator('option').allTextContents()

  expect(options[0]).toBe('Every department')
  expect(options).toContain('Prints and Drawings')
  // Copyright leaves these effectively empty, so they are deliberately absent.
  expect(options).not.toContain('Contemporary Art')
  expect(options).not.toContain('Modern and Contemporary Art')
})

test('a department filter narrows the deck to that department', async ({ page }) => {
  await departmentSelect(page).selectOption('PC-7')

  await expect(page.locator('.card--top .label__title em')).toBeVisible()
  const departments = await page.locator('.card .label__artist').allTextContents()
  expect(departments.length).toBeGreaterThan(0)

  // Fixture works cycle through departments, so Arts of Asia is every third one.
  const titles = await page.locator('.card .label__title em').allTextContents()
  for (const title of titles) {
    const index = Number(title.replace('Test Work ', ''))
    expect(index % 3).toBe(1)
  }
})

test('an era filter narrows the deck to that date range', async ({ page }) => {
  await eraSelect(page).selectOption('early-modern') // 1400–1699

  await expect(page.locator('.card--top .label__title em')).toBeVisible()
  const dates = await page.locator('.card .label__date').allTextContents()
  for (const date of dates) {
    const year = Number(date.replace(', ', ''))
    expect(year).toBeGreaterThanOrEqual(1400)
    expect(year).toBeLessThanOrEqual(1699)
  }
})

test('department and era combine', async ({ page }) => {
  await departmentSelect(page).selectOption('PC-13')
  await eraSelect(page).selectOption('early-modern')

  await expect(page.locator('.card--top .label__title em')).toBeVisible()
  const titles = await page.locator('.card .label__title em').allTextContents()
  const dates = await page.locator('.card .label__date').allTextContents()

  for (const title of titles) {
    expect(Number(title.replace('Test Work ', '')) % 3).toBe(0)
  }
  for (const date of dates) {
    expect(Number(date.replace(', ', ''))).toBeLessThanOrEqual(1699)
  }
})

test('the clear control appears only while a filter is set', async ({ page }) => {
  await expect(page.locator('.filter__reset')).toHaveCount(0)

  await departmentSelect(page).selectOption('PC-7')
  await expect(page.locator('.filter__reset')).toBeVisible()

  await page.locator('.filter__reset').click()

  await expect(page.locator('.filter__reset')).toHaveCount(0)
  await expect(departmentSelect(page)).toHaveValue('all')
  await expect(eraSelect(page)).toHaveValue('all')
})

test('changing a filter retires the undo history', async ({ page }) => {
  await page.locator('.action--decline').click()
  await expect(page.locator('.action--undo')).toBeEnabled()

  await departmentSelect(page).selectOption('PC-7')

  await expect(page.locator('.card--top')).toBeVisible()
  await expect(page.locator('.action--undo')).toBeDisabled()
})

test('a filter that matches nothing explains itself', async ({ page }) => {
  await installMocks(page, { search: 'empty' })
  await page.goto('/')
  await departmentSelect(page).selectOption('PC-7')

  await expect(page.locator('.panel__title')).toHaveText('Nothing hangs in this room')
  await page.locator('.panel__action').click()
  await expect(departmentSelect(page)).toHaveValue('all')
})
