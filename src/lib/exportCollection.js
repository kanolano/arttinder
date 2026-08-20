import { absoluteImage } from '../api/artic.js'

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ESCAPES[char])
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  // Revoking immediately can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

function stamp() {
  return new Date().toISOString().slice(0, 10)
}

export function exportJson(likes) {
  const payload = {
    exported: new Date().toISOString(),
    source: 'Art Institute of Chicago — api.artic.edu',
    count: likes.length,
    works: likes,
  }
  download(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    `arttinder-collection-${stamp()}.json`,
  )
}

export function exportHtml(likes) {
  const cards = likes
    .map(
      (work) => `      <figure>
        <img src="${escapeHtml(absoluteImage(work.imageId))}" alt="${escapeHtml(work.alt)}" loading="lazy" />
        <figcaption>
          <p class="artist">${escapeHtml(work.artistLine ?? work.artist)}</p>
          <p class="title"><em>${escapeHtml(work.title)}</em>${
            work.date ? `, ${escapeHtml(work.date)}` : ''
          }</p>
          ${work.medium ? `<p class="medium">${escapeHtml(work.medium)}</p>` : ''}
          <p class="credit">Art Institute of Chicago${
            work.reference ? ` · ${escapeHtml(work.reference)}` : ''
          }</p>
        </figcaption>
      </figure>`,
    )
    .join('\n')

  const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>A collection from ArtTinder</title>
<style>
  :root { color-scheme: light; }
  body { margin: 0; padding: 3rem 1.5rem; background: #8b8477;
    background-image: radial-gradient(120% 90% at 50% 0%, #9d9587 0%, #8b8477 45%, #6e685c 100%);
    background-attachment: fixed; font-family: Archivo, Helvetica, Arial, sans-serif; color: #f4efe6; }
  header { max-width: 1080px; margin: 0 auto 2.5rem; }
  h1 { margin: 0; font-family: Newsreader, Georgia, serif; font-weight: 600; font-size: 2rem; }
  header p { margin: .3rem 0 0; font-size: .78rem; letter-spacing: .06em; color: rgba(244,239,230,.7); }
  main { display: grid; max-width: 1080px; margin: 0 auto;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 2rem 1.4rem; }
  figure { margin: 0; }
  figure img { width: 100%; aspect-ratio: 1; object-fit: contain; padding: .5rem; background: #f4efe6;
    border-radius: 2px; box-shadow: 0 2px 6px rgba(24,21,17,.28), 0 12px 22px rgba(24,21,17,.2); }
  figcaption { margin-top: .6rem; }
  .artist { margin: 0 0 .15rem; font-size: .58rem; font-weight: 700; letter-spacing: .14em;
    text-transform: uppercase; color: rgba(244,239,230,.85); }
  .title { margin: 0; font-family: Newsreader, Georgia, serif; font-size: .95rem; line-height: 1.35; }
  .medium { margin: .25rem 0 0; font-size: .72rem; color: rgba(244,239,230,.62); }
  .credit { margin: .35rem 0 0; font-size: .55rem; letter-spacing: .1em; text-transform: uppercase;
    color: rgba(244,239,230,.45); }
  footer { max-width: 1080px; margin: 3rem auto 0; font-size: .68rem; letter-spacing: .06em;
    color: rgba(244,239,230,.55); }
</style>
</head>
<body>
  <header>
    <h1>A collection from ArtTinder</h1>
    <p>${likes.length} ${likes.length === 1 ? 'work' : 'works'} · assembled ${stamp()}</p>
  </header>
  <main>
${cards}
  </main>
  <footer>Works from the Art Institute of Chicago, public domain. Images served from artic.edu.</footer>
</body>
</html>`

  download(new Blob([page], { type: 'text/html' }), `arttinder-collection-${stamp()}.html`)
}

export function buildShareLink(likes) {
  const ids = likes.map((work) => work.id).join(',')
  return `${window.location.origin}${window.location.pathname}#c=${ids}`
}

export function readSharedIds() {
  const match = window.location.hash.match(/^#c=([\d,]+)$/)
  if (!match) return []
  return [...new Set(match[1].split(',').map(Number).filter(Boolean))].slice(0, 100)
}

export function clearSharedIds() {
  window.history.replaceState(null, '', window.location.pathname + window.location.search)
}
