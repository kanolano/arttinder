import { useEffect, useRef, useState } from 'react'
import { fetchArtworkDetail } from '../api/artic.js'

// Detail records are fetched on demand and kept for the session — reopening a
// work should not cost another request.
export function useArtworkDetail(artwork) {
  const [detail, setDetail] = useState(null)
  const [status, setStatus] = useState('idle') // idle | loading | ready | error
  const cache = useRef(new Map())

  useEffect(() => {
    if (!artwork) {
      setDetail(null)
      setStatus('idle')
      return
    }

    const cached = cache.current.get(artwork.id)
    if (cached) {
      setDetail(cached)
      setStatus('ready')
      return
    }

    // Show what the card already knows while the full record loads.
    setDetail(artwork)
    setStatus('loading')

    const controller = new AbortController()
    fetchArtworkDetail(artwork.id, controller.signal)
      .then((full) => {
        cache.current.set(artwork.id, full)
        setDetail(full)
        setStatus('ready')
      })
      .catch((error) => {
        if (error.name === 'AbortError') return
        setStatus('error')
      })

    return () => controller.abort()
  }, [artwork])

  return { detail, status }
}
