import { useCallback, useEffect, useState } from 'react'

const STORAGE_KEY = 'arttinder.likes.v1'

function read() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((a) => a && a.id)
      // Records saved before image ids were stored keep a full URL; recover the
      // id from it so they still resolve against the current base.
      .map((a) => (a.imageId ? a : { ...a, imageId: a.imageUrl?.match(/\/iiif\/2\/([^/]+)\//)?.[1] }))
      .filter((a) => a.imageId)
  } catch {
    // A corrupt or unavailable store should cost the session its history,
    // not the whole app.
    return []
  }
}

export function useLikes() {
  const [likes, setLikes] = useState(read)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(likes))
    } catch {
      /* storage full or blocked — keep running in memory */
    }
  }, [likes])

  const addLike = useCallback((artwork) => {
    setLikes((current) =>
      current.some((a) => a.id === artwork.id) ? current : [artwork, ...current],
    )
  }, [])

  const removeLike = useCallback((id) => {
    setLikes((current) => current.filter((a) => a.id !== id))
  }, [])

  const addMany = useCallback((artworks) => {
    setLikes((current) => {
      const known = new Set(current.map((a) => a.id))
      const incoming = artworks.filter((a) => a && !known.has(a.id))
      return incoming.length > 0 ? [...incoming, ...current] : current
    })
  }, [])

  const clearLikes = useCallback(() => setLikes([]), [])

  return { likes, addLike, addMany, removeLike, clearLikes }
}
