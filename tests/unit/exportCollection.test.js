import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  buildShareLink,
  clearSharedIds,
  exportHtml,
  exportJson,
  readSharedIds,
} from '../../src/lib/exportCollection.js'

const WORK = {
  id: 1,
  title: 'A Work',
  artist: 'Someone',
  artistLine: 'Someone (French, 1800–1880)',
  date: '1880',
  medium: 'Oil',
  reference: '1900.1',
  imageId: 'abc',
  alt: 'Alt text',
}

// jsdom's Blob exposes no text(), so stand in a minimal one that keeps the
// content the export actually wrote.
class TestBlob {
  constructor(parts, options) {
    this.parts = parts
    this.type = options?.type
  }

  text() {
    return Promise.resolve(this.parts.join(''))
  }
}

// Capture the blob a download would have produced.
function captureDownload(run) {
  vi.stubGlobal('Blob', TestBlob)
  const blobs = []
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    blobs.push(blob)
    return 'blob:stub'
  })
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
    blobs.at(-1).filename = this.download
  })
  run()
  return blobs.at(-1)
}

afterEach(() => vi.unstubAllGlobals())

beforeEach(() => {
  window.history.replaceState(null, '', '/')
  // jsdom ships no object-URL implementation; give the spies something to bind.
  if (!URL.createObjectURL) URL.createObjectURL = () => 'blob:stub'
  if (!URL.revokeObjectURL) URL.revokeObjectURL = () => {}
})

describe('the JSON export', () => {
  it('wraps the works in a dated, attributed payload', async () => {
    const blob = captureDownload(() => exportJson([WORK]))
    const payload = JSON.parse(await blob.text())

    expect(blob.type).toBe('application/json')
    expect(blob.filename).toMatch(/^arttinder-collection-\d{4}-\d{2}-\d{2}\.json$/)
    expect(payload.count).toBe(1)
    expect(payload.works).toEqual([WORK])
    expect(payload.source).toContain('Art Institute of Chicago')
    expect(Date.parse(payload.exported)).not.toBeNaN()
  })

  it('cleans up the anchor it used to trigger the download', () => {
    const before = document.body.childElementCount
    captureDownload(() => exportJson([WORK]))

    expect(document.body.childElementCount).toBe(before)
    expect(document.querySelector('a[download]')).toBeNull()
  })
})

describe('the HTML export', () => {
  it('produces a standalone page with one figure per work', async () => {
    const blob = captureDownload(() => exportHtml([WORK, { ...WORK, id: 2, title: 'Second' }]))
    const html = await blob.text()

    expect(blob.type).toBe('text/html')
    expect(html.startsWith('<!doctype html>')).toBe(true)
    expect(html).toContain('<meta charset="utf-8" />')
    expect(html.match(/<figure>/g)).toHaveLength(2)
    expect(html).toContain('2 works')
  })

  it('points images at the origin host, since a saved file has no proxy', async () => {
    const blob = captureDownload(() => exportHtml([WORK]))
    const html = await blob.text()

    expect(html).toContain('src="https://www.artic.edu/iiif/2/abc/full/843,/0/default.jpg"')
  })

  it('escapes work data instead of letting it become markup', async () => {
    const hostile = {
      ...WORK,
      title: '<script>alert("xss")</script>',
      artistLine: 'Smith & Jones "the elder"',
      alt: '"><img onerror=alert(1)>',
    }
    const blob = captureDownload(() => exportHtml([hostile]))
    const html = await blob.text()

    expect(html).not.toContain('<script>alert')
    expect(html).toContain('&lt;script&gt;')
    expect(html).toContain('Smith &amp; Jones &quot;the elder&quot;')
    expect(html).not.toContain('onerror=alert(1)>')
  })

  it('says "work" for a collection of one', async () => {
    const blob = captureDownload(() => exportHtml([WORK]))
    expect(await blob.text()).toContain('1 work ·')
  })
})

describe('share links', () => {
  it('lists the work ids in the fragment', () => {
    const { origin, pathname } = window.location
    expect(buildShareLink([WORK, { ...WORK, id: 7 }])).toBe(`${origin}${pathname}#c=1,7`)
  })

  it('reads ids back out of the fragment', () => {
    window.history.replaceState(null, '', '/#c=1,7,7,9')
    expect(readSharedIds()).toEqual([1, 7, 9])
  })

  it('ignores a fragment that is not a collection', () => {
    for (const hash of ['', '#', '#nope', '#c=', '#c=abc', '#c=1;2', '#other=1,2']) {
      window.history.replaceState(null, '', `/${hash}`)
      expect(readSharedIds()).toEqual([])
    }
  })

  it('caps an over-long link', () => {
    const ids = Array.from({ length: 150 }, (_, i) => i + 1)
    window.history.replaceState(null, '', `/#c=${ids.join(',')}`)
    expect(readSharedIds()).toHaveLength(100)
  })

  it('clears the fragment without touching the path or query', () => {
    window.history.replaceState(null, '', '/gallery?view=grid#c=1,2')
    clearSharedIds()

    expect(window.location.hash).toBe('')
    expect(window.location.pathname).toBe('/gallery')
    expect(window.location.search).toBe('?view=grid')
  })
})
