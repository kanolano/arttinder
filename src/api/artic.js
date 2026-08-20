import { ERAS } from '../constants/filters.js'

const BASE = 'https://api.artic.edu/api/v1/artworks'
const IIIF_ORIGIN = 'https://www.artic.edu/iiif/2'

// Where IIIF derivatives are read from. The origin host blocks requests without
// a same-site Referer, so in dev they go through the /iiif proxy in
// vite.config.js. Point VITE_IIIF_BASE at an equivalent proxy to deploy.
const IIIF = import.meta.env?.VITE_IIIF_BASE ?? (import.meta.env?.DEV ? '/iiif/2' : IIIF_ORIGIN)

const CARD_FIELDS = [
  'id',
  'title',
  'artist_title',
  'artist_display',
  'date_display',
  'image_id',
  'thumbnail',
  'medium_display',
  'department_title',
  'artwork_type_title',
  'credit_line',
  'main_reference_number',
].join(',')

const DETAIL_FIELDS = [
  CARD_FIELDS,
  'place_of_origin',
  'dimensions',
  'inscriptions',
  'short_description',
  'description',
  'style_titles',
  'classification_titles',
].join(',')

// Anything shown at full size; the card derivative is deliberately smaller.
const CARD_WIDTH = 843
const DETAIL_WIDTH = 1686

function imageUrl(imageId, width, base = IIIF) {
  return `${base}/${imageId}/full/${width},/0/default.jpg`
}

// Stored records keep only the image id, so a collection saved in one
// environment still resolves when the base changes.
export const cardImage = (imageId) => imageUrl(imageId, CARD_WIDTH)
export const detailImage = (imageId) => imageUrl(imageId, DETAIL_WIDTH)

// Exports leave the app, so they must name the origin host outright.
export const absoluteImage = (imageId) => imageUrl(imageId, CARD_WIDTH, IIIF_ORIGIN)

// `description` comes back as HTML from the API. Rather than inject it, reduce
// it to text so it can render as an ordinary string.
export function stripHtml(html) {
  if (!html) return ''
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/&rsquo;/g, '’')
    .replace(/&lsquo;/g, '‘')
    .replace(/&quot;/g, '"')
    .replace(/&ldquo;/g, '“')
    .replace(/&rdquo;/g, '”')
    .replace(/\s+/g, ' ')
    .trim()
}

function normalize(record) {
  if (!record?.image_id || !record?.title) return null

  const artist = record.artist_title?.trim() || 'Artist unknown'

  return {
    id: record.id,
    title: record.title.trim(),
    artist,
    // artist_display carries the nationality/life-dates line museums print
    // under the name; fall back to the bare name when it is missing.
    artistLine: record.artist_display?.split('\n')[0]?.trim() || artist,
    artistFull: record.artist_display?.trim() || artist,
    date: record.date_display?.trim() || '',
    medium: record.medium_display?.trim() || '',
    department: record.department_title?.trim() || '',
    type: record.artwork_type_title?.trim() || '',
    creditLine: record.credit_line?.trim() || '',
    reference: record.main_reference_number?.trim() || '',
    origin: record.place_of_origin?.trim() || '',
    dimensions: record.dimensions?.trim() || '',
    inscriptions: record.inscriptions?.trim() || '',
    blurb: record.short_description?.trim() || stripHtml(record.description),
    tags: [...new Set([...(record.style_titles ?? []), ...(record.classification_titles ?? [])])]
      .filter(Boolean)
      .slice(0, 6),
    imageId: record.image_id,
    lqip: record.thumbnail?.lqip || null,
    alt: record.thumbnail?.alt_text?.trim() || `${record.title} by ${artist}`,
    sourceUrl: `https://www.artic.edu/artworks/${record.id}`,
  }
}

// The highest artwork id in the collection, used to pick where a session
// starts reading. Only needs to be the right order of magnitude.
export const MAX_ARTWORK_ID = 290_000

function buildQuery({ department, era }, after) {
  const must = [{ term: { is_public_domain: true } }, { exists: { field: 'image_id' } }]

  if (after > 0) must.push({ range: { id: { gte: after } } })

  if (department && department !== 'all') {
    must.push({ term: { department_id: department } })
  }

  const range = ERAS.find((e) => e.id === era)
  if (range && range.id !== 'all') {
    const bounds = {}
    if (range.from !== undefined) bounds.gte = range.from
    if (range.to !== undefined) bounds.lte = range.to
    must.push({ range: { date_start: bounds } })
  }

  return {
    query: { bool: { must } },
    // Cursor paging on a stable sort. Offset paging is not an option: the API
    // refuses any request past 1000 results, and its random script sort is
    // cached, so repeating a query returns the identical page forever.
    sort: [{ id: 'asc' }],
  }
}

async function getJson(url, signal) {
  const response = await fetch(url, { signal })
  if (!response.ok) {
    throw new Error(`The collection did not respond (${response.status}).`)
  }
  return response.json()
}

/**
 * Reads the next run of works at or after `after` in id order.
 *
 * @returns {Promise<{works: object[], remaining: number, nextCursor: number|null}>}
 *   `remaining` counts everything still matching from this cursor on;
 *   `nextCursor` is null once the id space runs out.
 */
export async function fetchArtworks({ limit = 20, filters = {}, after = 0, signal } = {}) {
  const url = new URL(`${BASE}/search`)
  url.searchParams.set('params', JSON.stringify(buildQuery(filters, after)))
  url.searchParams.set('limit', String(limit))
  url.searchParams.set('fields', CARD_FIELDS)

  const body = await getJson(url, signal)
  const raw = body.data ?? []
  const works = raw.map(normalize).filter(Boolean)
  const lastId = raw.length > 0 ? raw[raw.length - 1].id : null

  return {
    works,
    remaining: body.pagination?.total ?? 0,
    // Past the last id there is nothing further to read in this direction.
    nextCursor: raw.length < limit || lastId === null ? null : lastId + 1,
  }
}

export async function fetchArtworkDetail(id, signal) {
  const url = new URL(`${BASE}/${id}`)
  url.searchParams.set('fields', DETAIL_FIELDS)

  const body = await getJson(url, signal)
  const artwork = normalize(body.data)
  if (!artwork) throw new Error('That work has no record to show.')
  return artwork
}

export async function fetchArtworksByIds(ids, signal) {
  if (ids.length === 0) return []

  const url = new URL(BASE)
  url.searchParams.set('ids', ids.join(','))
  url.searchParams.set('limit', String(Math.min(ids.length, 100)))
  url.searchParams.set('fields', CARD_FIELDS)

  const body = await getJson(url, signal)
  return (body.data ?? []).map(normalize).filter(Boolean)
}
