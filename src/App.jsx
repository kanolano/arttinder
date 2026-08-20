import { useCallback, useEffect, useRef, useState } from 'react'
import ActionBar from './components/ActionBar.jsx'
import ArtworkDetail from './components/ArtworkDetail.jsx'
import CardStack from './components/CardStack.jsx'
import FilterBar from './components/FilterBar.jsx'
import LikesGallery from './components/LikesGallery.jsx'
import ShareBanner from './components/ShareBanner.jsx'
import StatusPanel from './components/StatusPanel.jsx'
import { DEFAULT_FILTERS } from './constants/filters.js'
import { useArtworkDeck } from './hooks/useArtworkDeck.js'
import { useLikes } from './hooks/useLikes.js'

export default function App() {
  const [view, setView] = useState('deck')
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const [inspecting, setInspecting] = useState(null)
  const topCardRef = useRef(null)

  const { likes, addLike, addMany, removeLike, clearLikes } = useLikes()
  const { queue, status, error, canUndo, advance, undo, retry, restart } = useArtworkDeck({
    onLike: addLike,
    onUnlike: removeLike,
    filters,
  })

  // Buttons and keys run through the card itself so every input path produces
  // the same fling.
  const fling = useCallback((direction) => {
    topCardRef.current?.fling(direction)
  }, [])

  useEffect(() => {
    // The deck's shortcuts stand down while the full record is open.
    if (view !== 'deck' || inspecting) return

    function handleKey(event) {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === 'ArrowRight') fling('like')
      else if (event.key === 'ArrowLeft') fling('pass')
      else if (event.key.toLowerCase() === 'z') undo()
      else return
      event.preventDefault()
    }

    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [view, inspecting, fling, undo])

  const hasCards = queue.length > 0
  const showDeck = view === 'deck'
  const filtered = filters.department !== 'all' || filters.era !== 'all'

  return (
    <div className="app">
      <header className="masthead">
        <div className="masthead__brand">
          <h1 className="masthead__title">ArtTinder</h1>
          <p className="masthead__tagline">Build a collection you could never afford</p>
        </div>

        <nav className="tabs" aria-label="Views">
          <button
            type="button"
            className={`tab${showDeck ? ' is-active' : ''}`}
            onClick={() => setView('deck')}
            aria-current={showDeck ? 'page' : undefined}
          >
            The floor
          </button>
          <button
            type="button"
            className={`tab${!showDeck ? ' is-active' : ''}`}
            onClick={() => setView('likes')}
            aria-current={!showDeck ? 'page' : undefined}
          >
            Collection
            {likes.length > 0 && <span className="tab__count">{likes.length}</span>}
          </button>
        </nav>
      </header>

      <ShareBanner onImport={addMany} />

      <main className={`stage${showDeck ? '' : ' stage--collection'}`}>
        {showDeck ? (
          <>
            <FilterBar
              filters={filters}
              onChange={setFilters}
              onReset={() => setFilters(DEFAULT_FILTERS)}
            />

            {hasCards ? (
              <CardStack
                queue={queue}
                onCommit={advance}
                onInspect={setInspecting}
                topCardRef={topCardRef}
              />
            ) : (
              <StatusPanel
                status={status}
                error={error}
                filtered={filtered}
                onRetry={retry}
                onRestart={restart}
                onClearFilters={() => setFilters(DEFAULT_FILTERS)}
              />
            )}

            <ActionBar
              onPass={() => fling('pass')}
              onUndo={undo}
              onAcquire={() => fling('like')}
              canUndo={canUndo}
              disabled={!hasCards}
            />

            <p className="hint">
              Drag the card, or use <kbd>←</kbd> <kbd>→</kbd> to decide and <kbd>Z</kbd> to undo.
            </p>
          </>
        ) : (
          <LikesGallery
            likes={likes}
            onRemove={removeLike}
            onClear={clearLikes}
            onBrowse={() => setView('deck')}
            onInspect={setInspecting}
          />
        )}
      </main>

      <footer className="colophon">
        Works from the{' '}
        <a href="https://api.artic.edu/docs/" target="_blank" rel="noreferrer">
          Art Institute of Chicago
        </a>
        , public domain.
      </footer>

      <ArtworkDetail artwork={inspecting} onClose={() => setInspecting(null)} />
    </div>
  )
}
