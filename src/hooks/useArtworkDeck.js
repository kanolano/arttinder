import { useCallback, useEffect, useRef, useState } from 'react'
import { MAX_ARTWORK_ID, cardImage, fetchArtworks } from '../api/artic.js'

const LOW_WATER_MARK = 6
const PAGE_SIZE = 20
const HISTORY_LIMIT = 24
// Reading forward can land on a run of works already shown; keep reading a few
// times before concluding the query is spent.
const MAX_BARREN_READS = 4

export function useArtworkDeck({ onLike, onUnlike, filters }) {
  const [queue, setQueue] = useState([])
  const [history, setHistory] = useState([])
  const [status, setStatus] = useState('loading') // loading | ready | error | empty
  const [error, setError] = useState(null)

  // The ref is the authority: a swipe has to be able to read and shorten the
  // queue synchronously, before React has flushed the matching state update.
  const queueRef = useRef([])
  const historyRef = useRef([])
  // Works shown stay shown for the whole session, across every filter change —
  // switching rooms and coming back must not deal the same cards again.
  const seenIds = useRef(new Set())
  const inFlight = useRef(false)
  // Each query keeps its own place in the collection, so leaving a room and
  // returning resumes where it left off rather than starting over.
  const readers = useRef(new Map())
  // The query currently on screen, read by refill() when it runs.
  const keyRef = useRef(`${filters.department}|${filters.era}`)
  // refill() is memoized, so it reads the live filters through a ref rather
  // than being rebuilt (and re-triggering) on every filter change.
  const filtersRef = useRef(filters)
  filtersRef.current = filters
  // Bumped on every filter change so a fetch already in flight for the old
  // query cannot append its results to the new deck.
  const generation = useRef(0)

  const commitQueue = useCallback((next) => {
    queueRef.current = next
    setQueue(next)
  }, [])

  const commitHistory = useCallback((next) => {
    historyRef.current = next
    setHistory(next)
  }, [])

  // A reader is one query's place in the collection: where to read from next,
  // and whether it has already looped back around the id space.
  const readerFor = useCallback((key) => {
    if (!readers.current.has(key)) {
      readers.current.set(key, {
        // Start somewhere arbitrary so sessions do not all open on the same
        // works, then read forward from there.
        cursor: Math.floor(Math.random() * MAX_ARTWORK_ID),
        wrapped: false,
        spent: false,
      })
    }
    return readers.current.get(key)
  }, [])

  const refill = useCallback(async () => {
    if (inFlight.current) return
    const gen = generation.current
    const key = keyRef.current
    const reader = readerFor(key)
    if (reader.spent) {
      setStatus(queueRef.current.length > 0 ? 'ready' : 'empty')
      return
    }

    inFlight.current = true
    if (queueRef.current.length === 0) setStatus('loading')
    setError(null)

    try {
      let added = 0
      for (let read = 0; read < MAX_BARREN_READS && added === 0; read += 1) {
        const { works, nextCursor } = await fetchArtworks({
          limit: PAGE_SIZE,
          filters: filtersRef.current,
          after: reader.cursor,
        })
        if (gen !== generation.current) return

        const fresh = works.filter((artwork) => !seenIds.current.has(artwork.id))
        fresh.forEach((artwork) => seenIds.current.add(artwork.id))

        if (nextCursor === null) {
          // The end of the id space. Loop once back to the beginning; a second
          // pass means this query has nothing left to give.
          if (reader.wrapped) {
            reader.spent = true
            if (fresh.length > 0) {
              added = fresh.length
              commitQueue([...queueRef.current, ...fresh])
            }
            break
          }
          reader.cursor = 0
          reader.wrapped = true
        } else {
          reader.cursor = nextCursor
        }

        if (fresh.length > 0) {
          added = fresh.length
          commitQueue([...queueRef.current, ...fresh])
        }
      }

      setStatus(added === 0 && queueRef.current.length === 0 ? 'empty' : 'ready')
    } catch (caught) {
      if (gen !== generation.current) return
      setError(caught.message || 'Something went wrong reaching the collection.')
      setStatus(queueRef.current.length > 0 ? 'ready' : 'error')
    } finally {
      inFlight.current = false
    }
  }, [commitQueue, readerFor])

  // A filter change retires the current deck: the queue, the seen-ids guard
  // and the undo history all belong to the old query.
  const filterKey = `${filters.department}|${filters.era}`
  const lastFilterKey = useRef(filterKey)
  keyRef.current = filterKey

  useEffect(() => {
    if (lastFilterKey.current === filterKey) return
    lastFilterKey.current = filterKey
    generation.current += 1
    // The queue and the undo history belong to the old query. What has been
    // seen, and how far each query has read, deliberately survive.
    commitHistory([])
    commitQueue([])
    setStatus('loading')
    setError(null)
  }, [filterKey, commitQueue, commitHistory])

  // Initial load, plus a top-up whenever the deck runs low.
  useEffect(() => {
    if (status !== 'error' && status !== 'empty' && queue.length < LOW_WATER_MARK) {
      refill()
    }
  }, [queue.length, status, refill])

  // Decode the card underneath before it ever reaches the top of the stack.
  useEffect(() => {
    const next = queue[1]
    if (!next) return
    const image = new Image()
    image.src = cardImage(next.imageId)
  }, [queue])

  const advance = useCallback(
    (direction) => {
      const top = queueRef.current[0]
      if (!top) return

      commitQueue(queueRef.current.slice(1))
      commitHistory([{ artwork: top, direction }, ...historyRef.current].slice(0, HISTORY_LIMIT))
      if (direction === 'like') onLike(top)
    },
    [commitQueue, commitHistory, onLike],
  )

  const undo = useCallback(() => {
    const [last, ...rest] = historyRef.current
    if (!last) return

    commitHistory(rest)
    commitQueue([last.artwork, ...queueRef.current])
    if (last.direction === 'like') onUnlike(last.artwork.id)
    setStatus((current) => (current === 'empty' ? 'ready' : current))
  }, [commitQueue, commitHistory, onUnlike])

  // For a failed request: try the same read again, keeping every other bit of
  // session state intact.
  const retry = useCallback(() => {
    setStatus('loading')
    refill()
  }, [refill])

  // For a query with nothing left: an exhausted room can only be re-hung, so
  // forget what has been seen and read it from the top again.
  const restart = useCallback(() => {
    readers.current.clear()
    const reader = readerFor(keyRef.current)
    reader.cursor = 0
    seenIds.current = new Set()
    generation.current += 1
    commitHistory([])
    commitQueue([])
    setStatus('loading')
    setError(null)
  }, [commitHistory, commitQueue, readerFor])

  return {
    queue,
    status,
    error,
    canUndo: history.length > 0,
    lastDirection: history[0]?.direction ?? null,
    advance,
    undo,
    retry,
    restart,
  }
}
