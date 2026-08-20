import { useEffect, useRef } from 'react'
import { detailImage } from '../api/artic.js'
import { useArtworkDetail } from '../hooks/useArtworkDetail.js'

export default function ArtworkDetail({ artwork, onClose }) {
  const { detail, status } = useArtworkDetail(artwork)
  const closeRef = useRef(null)

  useEffect(() => {
    if (!artwork) return

    function handleKey(event) {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
      }
    }

    // Capture phase, so Escape closes the sheet before the deck's own
    // keyboard shortcuts see the event.
    window.addEventListener('keydown', handleKey, true)
    closeRef.current?.focus()
    document.body.style.overflow = 'hidden'

    return () => {
      window.removeEventListener('keydown', handleKey, true)
      document.body.style.overflow = ''
    }
  }, [artwork, onClose])

  if (!artwork || !detail) return null

  const rows = [
    ['Artist', detail.artistFull],
    ['Date', detail.date],
    ['Origin', detail.origin],
    ['Medium', detail.medium],
    ['Dimensions', detail.dimensions],
    ['Inscriptions', detail.inscriptions],
    ['Department', detail.department],
    ['Credit', detail.creditLine],
    ['Reference', detail.reference],
  ].filter(([, value]) => value)

  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label={detail.title}>
      <button
        type="button"
        className="sheet__scrim"
        onClick={onClose}
        tabIndex={-1}
        aria-hidden="true"
      />

      <article className="sheet__panel">
        <button type="button" className="sheet__close" onClick={onClose} ref={closeRef}>
          <span aria-hidden="true">✕</span>
          <span className="visually-hidden">Close</span>
        </button>

        <div className="sheet__plate">
          <img src={detailImage(detail.imageId)} alt={detail.alt} />
        </div>

        <div className="sheet__body">
          <p className="sheet__artist">{detail.artistLine}</p>
          <h2 className="sheet__title">
            <em>{detail.title}</em>
            {detail.date && <span className="sheet__date">, {detail.date}</span>}
          </h2>

          {detail.blurb && <p className="sheet__blurb">{detail.blurb}</p>}
          {status === 'loading' && <p className="sheet__note">Fetching the full record…</p>}
          {status === 'error' && (
            <p className="sheet__note">Only the label data loaded for this work.</p>
          )}

          <dl className="sheet__facts">
            {rows.map(([term, value]) => (
              <div key={term} className="sheet__fact">
                <dt>{term}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>

          {detail.tags.length > 0 && (
            <ul className="sheet__tags">
              {detail.tags.map((tag) => (
                <li key={tag}>{tag}</li>
              ))}
            </ul>
          )}

          <a className="sheet__link" href={detail.sourceUrl} target="_blank" rel="noreferrer">
            View at artic.edu
          </a>
        </div>
      </article>
    </div>
  )
}
