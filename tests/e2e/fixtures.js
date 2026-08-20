// A faithful stand-in for the Art Institute API.
//
// Fidelity matters more than convenience here: an earlier version of this file
// invented its own paging, which hid two real bugs. This fake copies the
// contract the live API actually has —
//   * results are ordered by id and read forward with `id >= cursor`
//   * an identical request returns an identical response (the live API caches,
//     so re-issuing a query never produces new works)
//   * `pagination.total` counts everything matching from the cursor on
// so a deck that cannot page correctly fails here too.

const DEPARTMENTS = [
  { id: 'PC-13', title: 'Prints and Drawings' },
  { id: 'PC-7', title: 'Arts of Asia' },
  { id: 'PC-10', title: 'Painting and Sculpture of Europe' },
]

const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)

function makeArtwork(index) {
  const department = DEPARTMENTS[index % DEPARTMENTS.length]
  const year = 1500 + index * 2
  return {
    // Sparse ids spread across the collection's real range, so an opening
    // cursor picked as a fraction of it lands somewhere sensible.
    id: 1000 + index * 900,
    title: `Test Work ${index}`,
    artist_title: `Artist ${index}`,
    artist_display: `Artist ${index} (Test, 1800–1880)`,
    date_display: String(year),
    date_start: year,
    image_id: `image-${index}`,
    thumbnail: {
      lqip: 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==',
      width: 800,
      height: 600,
      alt_text: `Alt text for work ${index}`,
    },
    medium_display: `Medium ${index}`,
    department_id: department.id,
    department_title: department.title,
    artwork_type_title: 'Print',
    credit_line: `Credit line ${index}`,
    main_reference_number: `1900.${index}`,
    place_of_origin: 'Testland',
    dimensions: `${10 + index} × ${20 + index} cm`,
    inscriptions: `Signed lower right: Artist ${index}`,
    short_description: `A short description of work ${index}.`,
    description: `<p>An <em>HTML</em> description of work ${index}.</p>`,
    style_titles: ['teststyle'],
    classification_titles: ['testclass'],
  }
}

export const POOL_SIZE = 300
export const POOL = Array.from({ length: POOL_SIZE }, (_, i) => makeArtwork(i)).sort(
  (a, b) => a.id - b.id,
)

export const titleOf = (record) => record.title

function matches(record, must) {
  return must.every((clause) => {
    if (clause.term?.department_id) return record.department_id === clause.term.department_id
    if (clause.range?.id) return record.id >= clause.range.id.gte
    if (clause.range?.date_start) {
      const { gte, lte } = clause.range.date_start
      if (gte !== undefined && record.date_start < gte) return false
      if (lte !== undefined && record.date_start > lte) return false
    }
    return true
  })
}

/**
 * Intercepts every network call the app makes.
 *
 * @param {import('@playwright/test').Page} page
 * @param {object} [options]
 * @param {'ok'|'error'|'empty'} [options.search] how the deck query behaves
 * @param {boolean} [options.brokenImages] serve 403s so the fallback shows
 * @param {number} [options.startAt] fixes where a session starts reading, so
 *   tests are not at the mercy of the random opening cursor
 * @param {number} [options.poolSize] shrink the collection, for tests that
 *   need to reach the end of it
 */
export async function installMocks(page, options = {}) {
  const { search = 'ok', brokenImages = false, startAt = 0, poolSize } = options
  const pool = poolSize ? POOL.slice(0, poolSize) : POOL

  // The deck opens at a random point in the id space; pin it for tests.
  await page.addInitScript((value) => {
    Math.random = () => value
  }, startAt)

  await page.route('**/api.artic.edu/api/v1/artworks/search*', async (route) => {
    if (search === 'error') {
      return route.fulfill({ status: 500, contentType: 'text/plain', body: 'boom' })
    }

    const url = new URL(route.request().url())
    const params = JSON.parse(url.searchParams.get('params') ?? '{}')
    const limit = Number(url.searchParams.get('limit') ?? 20)
    const must = params?.query?.bool?.must ?? []

    // The live API refuses anything past its first 1000 results, so offset
    // paging cannot read a collection. Refuse it here too, or a regression
    // back to `page=` would pass silently.
    if (Number(url.searchParams.get('page') ?? 1) > 1) {
      return route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({ status: 403, error: 'Invalid number of results' }),
      })
    }

    const matching = search === 'empty' ? [] : pool.filter((record) => matches(record, must))

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        pagination: { total: matching.length },
        data: matching.slice(0, limit),
      }),
    })
  })

  await page.route('**/api.artic.edu/api/v1/artworks?ids=*', async (route) => {
    const url = new URL(route.request().url())
    const ids = (url.searchParams.get('ids') ?? '').split(',').map(Number)
    const data = pool.filter((record) => ids.includes(record.id))
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ pagination: { total: data.length }, data }),
    })
  })

  await page.route(/api\.artic\.edu\/api\/v1\/artworks\/\d+/, async (route) => {
    const id = Number(route.request().url().match(/artworks\/(\d+)/)[1])
    const record = pool.find((item) => item.id === id)
    if (!record) return route.fulfill({ status: 404, contentType: 'text/plain', body: 'nope' })
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: record }),
    })
  })

  await page.route('**/iiif/2/**', async (route) => {
    if (brokenImages) {
      return route.fulfill({ status: 403, contentType: 'text/html', body: 'blocked' })
    }
    await route.fulfill({ status: 200, contentType: 'image/png', body: PIXEL })
  })
}

export async function waitForDeck(page) {
  await page.locator('.card--top .label__title em').first().waitFor({ state: 'visible' })
}

export const STORAGE_KEY = 'arttinder.likes.v1'

export async function readLikes(page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '[]'), STORAGE_KEY)
}

export async function topTitle(page) {
  return page.locator('.card--top .label__title em').textContent()
}

/** Passes on the current card and resolves once the next one is up. */
export async function passCard(page) {
  const before = await topTitle(page)
  await page.locator('.action--decline').click()
  await page.waitForFunction(
    (previous) =>
      document.querySelector('.card--top .label__title em')?.textContent !== previous,
    before,
    { timeout: 10_000 },
  )
  return before
}
