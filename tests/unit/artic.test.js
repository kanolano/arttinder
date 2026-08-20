import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  absoluteImage,
  cardImage,
  detailImage,
  fetchArtworks,
  fetchArtworksByIds,
  stripHtml,
} from '../../src/api/artic.js'

function mockFetch(payload) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => payload,
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function lastQuery(fetchMock) {
  const url = new URL(fetchMock.mock.calls[0][0])
  return {
    url,
    params: JSON.parse(url.searchParams.get('params')),
    must: JSON.parse(url.searchParams.get('params')).query.bool.must,
  }
}

const RECORD = {
  id: 42,
  title: '  A Work  ',
  artist_title: 'Someone',
  artist_display: 'Someone (French, 1800–1880)\nand a second line',
  date_display: '1880',
  image_id: 'abc',
  thumbnail: { lqip: 'data:image/gif;base64,x', width: 800, height: 400, alt_text: 'Alt' },
  medium_display: 'Oil',
  department_title: 'Painting',
  main_reference_number: '1900.1',
}

afterEach(() => vi.unstubAllGlobals())

describe('stripHtml', () => {
  it('reduces markup to plain text', () => {
    expect(stripHtml('<p>Hello <em>there</em></p>')).toBe('Hello there')
  })

  it('decodes the entities the API sends', () => {
    expect(stripHtml('Fish &amp; Chips &quot;quoted&quot; &#39;apostrophe&#39;')).toBe(
      'Fish & Chips "quoted" \'apostrophe\'',
    )
  })

  it('keeps straight and curly punctuation distinct', () => {
    expect(stripHtml('&#39;straight&#39; &rsquo;curly&rsquo;')).toBe("'straight' ’curly’")
    expect(stripHtml('&quot;straight&quot; &ldquo;curly&rdquo;')).toBe('"straight" “curly”')
  })

  it('removes a script element rather than passing it through', () => {
    expect(stripHtml('<script>alert(1)</script>safe')).not.toContain('<script>')
  })

  it('is safe on empty input', () => {
    expect(stripHtml('')).toBe('')
    expect(stripHtml(null)).toBe('')
    expect(stripHtml(undefined)).toBe('')
  })
})

describe('image urls', () => {
  it('asks for a smaller derivative on cards than in the full record', () => {
    expect(cardImage('abc')).toContain('/abc/full/843,/0/default.jpg')
    expect(detailImage('abc')).toContain('/abc/full/1686,/0/default.jpg')
  })

  it('names the origin host for anything leaving the app', () => {
    expect(absoluteImage('abc')).toBe(
      'https://www.artic.edu/iiif/2/abc/full/843,/0/default.jpg',
    )
  })
})

describe('normalizing records', () => {
  it('trims text and keeps the image id rather than a URL', async () => {
    mockFetch({ data: [RECORD] })
    const { works } = await fetchArtworks()
    const [work] = works

    expect(work.title).toBe('A Work')
    expect(work.imageId).toBe('abc')
    expect(work.imageUrl).toBeUndefined()
  })

  it('uses only the first line of the artist display for the label', async () => {
    mockFetch({ data: [RECORD] })
    const { works } = await fetchArtworks()
    const [work] = works

    expect(work.artistLine).toBe('Someone (French, 1800–1880)')
    expect(work.artistFull).toContain('second line')
  })

  it('falls back when a record has no artist or alt text', async () => {
    mockFetch({ data: [{ ...RECORD, artist_title: null, artist_display: null, thumbnail: {} }] })
    const { works } = await fetchArtworks()
    const [work] = works

    expect(work.artist).toBe('Artist unknown')
    expect(work.artistLine).toBe('Artist unknown')
    expect(work.alt).toBe('  A Work   by Artist unknown')
  })

  it('drops records with no image or no title', async () => {
    mockFetch({
      data: [RECORD, { ...RECORD, id: 2, image_id: null }, { ...RECORD, id: 3, title: null }],
    })
    const { works } = await fetchArtworks()
    expect(works).toHaveLength(1)
  })

  it('deduplicates the tag list and caps it', async () => {
    mockFetch({
      data: [
        {
          ...RECORD,
          style_titles: ['a', 'b', 'a'],
          classification_titles: ['b', 'c', 'd', 'e', 'f', 'g', 'h'],
        },
      ],
    })
    const { works } = await fetchArtworks()
    const [work] = works

    expect(work.tags).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
  })
})

describe('the deck query', () => {
  it('always asks only for public-domain works that have an image', async () => {
    const fetchMock = mockFetch({ data: [] })
    await fetchArtworks()

    const { must } = lastQuery(fetchMock)
    expect(must).toEqual([
      { term: { is_public_domain: true } },
      { exists: { field: 'image_id' } },
    ])
  })

  it('sorts by id, the only ordering that pages coherently', async () => {
    const fetchMock = mockFetch({ data: [] })
    await fetchArtworks()

    // The API caches responses and refuses offsets past 1000 results, so the
    // deck reads forward through a stable order instead of re-rolling a
    // random one.
    expect(lastQuery(fetchMock).params.sort).toEqual([{ id: 'asc' }])
    expect(JSON.stringify(lastQuery(fetchMock).params)).not.toContain('Math.random')
  })

  it('never asks for a page offset', async () => {
    const fetchMock = mockFetch({ data: [] })
    await fetchArtworks({ after: 500 })

    expect(lastQuery(fetchMock).url.searchParams.get('page')).toBeNull()
  })

  it('carries the cursor as an id lower bound', async () => {
    const fetchMock = mockFetch({ data: [] })
    await fetchArtworks({ after: 12_345 })

    expect(lastQuery(fetchMock).must).toContainEqual({ range: { id: { gte: 12_345 } } })
  })

  it('omits the cursor clause at the very start', async () => {
    const fetchMock = mockFetch({ data: [] })
    await fetchArtworks({ after: 0 })

    expect(JSON.stringify(lastQuery(fetchMock).must)).not.toContain('"id"')
  })
})

describe('reading forward', () => {
  const page = (ids) =>
    ids.map((id) => ({ ...RECORD, id, image_id: `img-${id}` }))

  it('reports the next cursor just past the last work read', async () => {
    mockFetch({ data: page([1, 2, 3]), pagination: { total: 90 } })
    const { works, nextCursor, remaining } = await fetchArtworks({ limit: 3 })

    expect(works.map((w) => w.id)).toEqual([1, 2, 3])
    expect(nextCursor).toBe(4)
    expect(remaining).toBe(90)
  })

  it('reports no next cursor once a short page comes back', async () => {
    mockFetch({ data: page([7, 8]), pagination: { total: 2 } })
    const { nextCursor } = await fetchArtworks({ limit: 20 })

    expect(nextCursor).toBeNull()
  })

  it('reports no next cursor for an empty page', async () => {
    mockFetch({ data: [], pagination: { total: 0 } })
    const { works, nextCursor } = await fetchArtworks({ limit: 20 })

    expect(works).toEqual([])
    expect(nextCursor).toBeNull()
  })

  it('advances past works it had to discard', async () => {
    // The middle record is unusable, but the cursor must still clear it.
    mockFetch({
      data: [{ ...RECORD, id: 1 }, { ...RECORD, id: 2, image_id: null }, { ...RECORD, id: 3 }],
      pagination: { total: 3 },
    })
    const { works, nextCursor } = await fetchArtworks({ limit: 3 })

    expect(works).toHaveLength(2)
    expect(nextCursor).toBe(4)
  })

  it('adds a department clause only when one is chosen', async () => {
    let fetchMock = mockFetch({ data: [] })
    await fetchArtworks({ filters: { department: 'all', era: 'all' } })
    expect(JSON.stringify(lastQuery(fetchMock).must)).not.toContain('department_id')

    vi.unstubAllGlobals()
    fetchMock = mockFetch({ data: [] })
    await fetchArtworks({ filters: { department: 'PC-13', era: 'all' } })
    expect(lastQuery(fetchMock).must).toContainEqual({ term: { department_id: 'PC-13' } })
  })

  it('turns an era into an open or closed date range', async () => {
    let fetchMock = mockFetch({ data: [] })
    await fetchArtworks({ filters: { department: 'all', era: 'nineteenth' } })
    expect(lastQuery(fetchMock).must).toContainEqual({
      range: { date_start: { gte: 1850, lte: 1899 } },
    })

    vi.unstubAllGlobals()
    fetchMock = mockFetch({ data: [] })
    await fetchArtworks({ filters: { department: 'all', era: 'ancient' } })
    expect(lastQuery(fetchMock).must).toContainEqual({ range: { date_start: { lte: 1399 } } })

    vi.unstubAllGlobals()
    fetchMock = mockFetch({ data: [] })
    await fetchArtworks({ filters: { department: 'all', era: 'modern' } })
    expect(lastQuery(fetchMock).must).toContainEqual({ range: { date_start: { gte: 1900 } } })
  })
})

describe('failures', () => {
  it('reports the status when the collection refuses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 503 }))
    await expect(fetchArtworks()).rejects.toThrow('did not respond (503)')
  })

  it('does not call out for an empty id list', async () => {
    const fetchMock = mockFetch({ data: [] })
    expect(await fetchArtworksByIds([])).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
