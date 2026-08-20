# ArtTinder

Swipe through the public-domain collection of the Art Institute of Chicago.
Right to acquire, left to pass. Everything you acquire hangs in your collection
and survives a refresh.

![the deck](docs/deck.png)

![the full record](docs/detail.png)

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
```

`npm run build` produces a static bundle in `dist/`; `npm run preview` serves it.

## Tests

```bash
npm test            # unit + end-to-end
npm run test:unit   # vitest, fast
npm run test:e2e    # playwright, drives a real browser
```

93 tests: 36 unit (vitest) and 57 end-to-end (playwright).

The end-to-end suite drives a real Chromium against the dev server, which
`playwright.config.js` starts for you. **Every network call is intercepted** —
the deck query, the by-id lookup, the full-record fetch and the images all come
from `tests/e2e/fixtures.js`. Nothing touches artic.edu, so the suite is fast,
offline, and unaffected by which works the live collection happens to return.

The fake in `fixtures.js` copies the live API's contract rather than inventing a
convenient one, because an earlier version invented its own paging and hid two
real bugs. It orders by id, reads forward from `id >= cursor`, returns an
identical response for an identical request (the live API caches), and **refuses
offset paging with a 403**, exactly as the real one does past 1000 results.
The same fixtures serve the failure paths: pass `{ search: 'error' }`,
`{ search: 'empty' }`, `{ search: 'repeat' }` or `{ brokenImages: true }` to
`installMocks` to exercise the panels.

| Spec | Covers |
| --- | --- |
| `deck.spec.js` | card and label rendering, acquire/pass/undo by button, key and drag, spring-back, stamps, refill |
| `collection.spec.js` | badge, grid order, remove, deaccession, empty state, reload persistence, no double-acquire |
| `filters.spec.js` | department, era, the two combined, clear, deck and history reset, no-match panel |
| `detail.spec.js` | full record from card and collection, text-only description, close paths, shortcut suppression, scroll lock |
| `share-export.spec.js` | share-link round trip, paste-into-open-tab, dismiss, malformed link, JSON and HTML downloads |
| `states.spec.js` | request failure and retry, blocked images, loading skeleton, corrupt storage, view switching |
| `paging.spec.js` | reading forward without repeats, paging past the first page, seen works surviving a room switch, resuming a room, restarting an exhausted one |

Unit tests cover what end-to-end reaches poorly: entity and markup stripping,
record normalisation and its fallbacks, the Elasticsearch query the filters
build, and the export layer's HTML escaping and share-link parsing.

Two notes on running the browser suite here. It needs permission to create
sockets, so it will not run inside a restricted sandbox. And
`playwright.config.js` deliberately reuses whatever Chromium build is already in
the Playwright cache — this machine's cache is read-only, so a download would
fail — while `PLAYWRIGHT_CHROMIUM_PATH` overrides that if you need it to.

## Controls

| Input | Action |
| --- | --- |
| Drag the card, or `→` | Acquire |
| Drag left, or `←` | Pass |
| `Z`, or the Undo button | Take back the last decision |
| Full record, or a click in the collection | Open the complete catalogue entry |
| `Esc` | Close the full record |

A short, fast flick counts as a decision even if it does not travel far.

## Filtering, detail, and sharing

**Filters.** Narrow the deck by department and era. Only the ten departments
that actually hold public-domain works with images are offered — the modern and
contemporary departments are all but empty under copyright. Changing a filter
retires the current deck: the queue, the seen-ids guard and the undo history all
belonged to the old query.

**The full record.** Every card carries a *Full record* button, and works in the
collection open the same sheet. It fetches the complete catalogue entry —
attribution chain, dimensions, inscriptions, credit line, classification terms —
alongside a larger IIIF derivative. Records are cached for the session. The
API's `description` field ships HTML, so it is reduced to text rather than
injected.

**Sharing.** The collection can leave in three ways:

- *Copy share link* puts the work ids in the URL fragment (`#c=27992,11`).
  Opening that link — or pasting it into an already-open tab — offers to import
  those works.
- *Download gallery* writes a standalone, self-contained HTML page of the
  collection.
- *Download data* writes the full JSON records.

## How it works

Cards come from the [Art Institute of Chicago API](https://api.artic.edu/docs/),
which needs no key. The deck reads the ~59,000 public-domain works that have
images, topping itself up whenever it drops below six cards.

**Reading the collection is cursor-based**, and the reasons are worth recording:

- The API refuses any request reaching past its first **1000 results**, so
  offset paging cannot walk a 59,000-work collection.
- Its `_script` `Math.random()` sort looks like a shuffle but is **cached** —
  repeating a query returns the identical page forever, so a deck built on it
  runs dry after one page and can never recover.

So the deck sorts by `id` and reads forward with `id >= cursor`, which has no
depth limit and no repeats. Each query keeps its own cursor, opening at a random
point in the id space so sessions differ, wrapping once at the end before
declaring itself spent. Works already shown stay shown for the whole session
across every filter change — leaving a room and returning resumes it rather than
dealing the same cards again.

Images are IIIF derivatives served from `www.artic.edu` (through a proxy — see
Notes). They are letterboxed rather than cropped — the blurred field behind each work is the `lqip`
placeholder the API ships, so a card never flashes empty while an image loads.

Acquisitions live in `localStorage` under `arttinder.likes.v1`, storing the full
record so the collection renders without refetching.

### Layout

```
src/
├── api/artic.js              query + normalize artworks
├── constants/filters.js      departments and eras worth offering
├── lib/exportCollection.js   JSON, standalone HTML, share links
├── hooks/
│   ├── useArtworkDeck.js     queue, prefetch, dedupe, undo history
│   ├── useArtworkDetail.js   on-demand catalogue records, cached
│   └── useLikes.js           localStorage-backed acquisitions
└── components/
    ├── CardStack.jsx         the top three cards
    ├── ArtCard.jsx           drag gesture and the wall label
    ├── ActionBar.jsx         pass / undo / acquire
    ├── FilterBar.jsx         department and era
    ├── ArtworkDetail.jsx     the full-record sheet
    ├── ShareBanner.jsx       an incoming shared collection
    ├── LikesGallery.jsx      the collection grid and export tools
    └── StatusPanel.jsx       loading, error, exhausted, no matches
```

The swipe is hand-rolled on Pointer Events — one code path for mouse, touch, and
pen — and drag updates are written to the card as CSS custom properties, so
moving a card costs no React renders.

## Notes

Pinned to Vite 6 and `@vitejs/plugin-react` 4 because this project targets
Node 18; Vite 7+ requires Node 20.19+.

**Images must be proxied.** `www.artic.edu`, which serves the IIIF derivatives,
sits behind Cloudflare and rejects requests that do not carry a same-site
`Referer`. A browser cannot forge that header for an `<img>`, so hotlinking the
image URLs directly fails for every visitor — not just automated ones. Requests
therefore go through the `/iiif` proxy declared in `vite.config.js`, which adds
the header server-side.

This matters for deployment: `npm run dev` proxies for you, but a production
build is static and has none. Put an equivalent `/iiif` → `https://www.artic.edu`
proxy in front of it (nginx, a CDN rule, a serverless function) and point
`VITE_IIIF_BASE` at it. Stored records keep only the image id, so a collection
saved against one base still resolves against another.

Exports deliberately write absolute `www.artic.edu` URLs, since a downloaded
file has no proxy to rely on; those images are subject to the same restriction.

A card whose image fails for any reason keeps its blurred field and its label.

Artwork data and images are CC0 / public domain, courtesy of the Art Institute
of Chicago.
