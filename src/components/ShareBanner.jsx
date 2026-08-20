import { useEffect, useState } from 'react'
import { fetchArtworksByIds } from '../api/artic.js'
import { clearSharedIds, readSharedIds } from '../lib/exportCollection.js'

// A link of the form #c=27992,11,154054 carries someone else's collection.
export default function ShareBanner({ onImport }) {
  const [works, setWorks] = useState([])

  useEffect(() => {
    const controller = new AbortController()

    function load() {
      const ids = readSharedIds()
      if (ids.length === 0) return
      fetchArtworksByIds(ids, controller.signal)
        .then(setWorks)
        .catch(() => setWorks([]))
    }

    load()
    // Pasting a share link into an already-open tab only changes the fragment,
    // which never remounts the app.
    window.addEventListener('hashchange', load)

    return () => {
      controller.abort()
      window.removeEventListener('hashchange', load)
    }
  }, [])

  if (works.length === 0) return null

  function dismiss() {
    clearSharedIds()
    setWorks([])
  }

  return (
    <div className="share-banner" role="status">
      <p className="share-banner__text">
        A shared collection of {works.length} {works.length === 1 ? 'work' : 'works'} came in
        with this link.
      </p>
      <div className="share-banner__actions">
        <button
          type="button"
          className="share-banner__accept"
          onClick={() => {
            onImport(works)
            dismiss()
          }}
        >
          Add to my collection
        </button>
        <button type="button" className="share-banner__dismiss" onClick={dismiss}>
          Dismiss
        </button>
      </div>
    </div>
  )
}
