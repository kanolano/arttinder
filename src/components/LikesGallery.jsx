import { useState } from 'react'
import { cardImage } from '../api/artic.js'
import { buildShareLink, exportHtml, exportJson } from '../lib/exportCollection.js'

export default function LikesGallery({ likes, onRemove, onClear, onBrowse, onInspect }) {
  const [copied, setCopied] = useState(false)

  if (likes.length === 0) {
    return (
      <div className="panel">
        <h2 className="panel__title">Nothing acquired yet</h2>
        <p className="panel__body">
          Swipe right on a work — or press the right arrow key — and it will hang here.
        </p>
        <button type="button" className="panel__action" onClick={onBrowse}>
          Back to the floor
        </button>
      </div>
    )
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(buildShareLink(likes))
      setCopied(true)
      setTimeout(() => setCopied(false), 2400)
    } catch {
      // Clipboard access can be refused; the download options still work.
      setCopied(false)
    }
  }

  return (
    <section className="collection">
      <header className="collection__head">
        <p className="collection__count">
          {likes.length} {likes.length === 1 ? 'work' : 'works'}
        </p>

        <div className="collection__tools">
          <button type="button" className="collection__tool" onClick={copyLink}>
            {copied ? 'Link copied' : 'Copy share link'}
          </button>
          <button type="button" className="collection__tool" onClick={() => exportHtml(likes)}>
            Download gallery
          </button>
          <button type="button" className="collection__tool" onClick={() => exportJson(likes)}>
            Download data
          </button>
          <button type="button" className="collection__clear" onClick={onClear}>
            Deaccession all
          </button>
        </div>
      </header>

      <ul className="collection__grid">
        {likes.map((artwork) => (
          <li key={artwork.id} className="piece">
            <div className="piece__frame">
              <button
                type="button"
                className="piece__open"
                onClick={() => onInspect(artwork)}
              >
                <img src={cardImage(artwork.imageId)} alt={artwork.alt} loading="lazy" />
                <span className="visually-hidden">Open the full record for {artwork.title}</span>
              </button>
              <button
                type="button"
                className="piece__remove"
                onClick={() => onRemove(artwork.id)}
              >
                <span aria-hidden="true">✕</span>
                <span className="visually-hidden">Remove {artwork.title}</span>
              </button>
            </div>
            <p className="piece__artist">{artwork.artistLine ?? artwork.artist}</p>
            <p className="piece__title">
              <em>{artwork.title}</em>
              {artwork.date && <span>, {artwork.date}</span>}
            </p>
            <a
              className="piece__link"
              href={artwork.sourceUrl}
              target="_blank"
              rel="noreferrer"
            >
              View at artic.edu
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
