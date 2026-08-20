import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { cardImage } from '../api/artic.js'

const COMMIT_DISTANCE = 90 // px of travel that counts as a decision
const COMMIT_VELOCITY = 0.5 // px/ms — a short, fast flick should count too
const MAX_ROTATION = 15
const FLING_MS = 360

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

const ArtCard = forwardRef(function ArtCard({ artwork, isTop, depth, onCommit, onInspect }, ref) {
  const nodeRef = useRef(null)
  const drag = useRef({ pointerId: null, startX: 0, startY: 0, lastX: 0, lastT: 0, velocity: 0 })
  const committed = useRef(false)
  const timerRef = useRef(null)
  // A fling that is still animating when the card unmounts (switching views,
  // say) would otherwise never reach its transitionend, losing the decision.
  const pending = useRef(null)
  const [imageState, setImageState] = useState('pending') // pending | loaded | failed

  // Drag updates are written straight to the node as custom properties. CSS
  // turns them into the transform and the stamp opacities, so dragging never
  // costs a React render.
  const paint = useCallback((x, y) => {
    const node = nodeRef.current
    if (!node) return
    const strength = Math.min(Math.abs(x) / COMMIT_DISTANCE, 1)
    node.style.setProperty('--tx', `${x}px`)
    node.style.setProperty('--ty', `${y}px`)
    node.style.setProperty('--rot', `${Math.max(-MAX_ROTATION, Math.min(MAX_ROTATION, x * 0.06))}deg`)
    node.style.setProperty('--acquire-strength', x > 0 ? String(strength) : '0')
    node.style.setProperty('--decline-strength', x < 0 ? String(strength) : '0')
  }, [])

  const settle = useCallback(() => {
    const node = nodeRef.current
    if (!node) return
    node.classList.add('is-returning')
    paint(0, 0)
    window.setTimeout(() => node?.classList.remove('is-returning'), 240)
  }, [paint])

  const fling = useCallback(
    (direction) => {
      const node = nodeRef.current
      if (!node || committed.current) return
      committed.current = true

      if (prefersReducedMotion()) {
        onCommit(direction)
        return
      }

      pending.current = direction

      const travel = (window.innerWidth || 800) * 1.3
      node.classList.add('is-flinging')
      paint(direction === 'like' ? travel : -travel, -40)

      const finish = () => {
        if (pending.current === null) return
        pending.current = null
        window.clearTimeout(timerRef.current)
        node.removeEventListener('transitionend', finish)
        onCommit(direction)
      }
      node.addEventListener('transitionend', finish)
      // A dropped transitionend must never wedge the deck.
      timerRef.current = window.setTimeout(finish, FLING_MS + 120)
    },
    [onCommit, paint],
  )

  useImperativeHandle(ref, () => ({ fling }), [fling])

  useEffect(
    () => () => {
      window.clearTimeout(timerRef.current)
      if (pending.current !== null) {
        const direction = pending.current
        pending.current = null
        onCommit(direction)
      }
    },
    [onCommit],
  )

  function handlePointerDown(event) {
    if (!isTop || committed.current || event.button > 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastT: event.timeStamp,
      velocity: 0,
    }
    nodeRef.current?.classList.add('is-dragging')
  }

  function handlePointerMove(event) {
    const state = drag.current
    if (state.pointerId !== event.pointerId) return

    const elapsed = event.timeStamp - state.lastT
    if (elapsed > 0) {
      state.velocity = (event.clientX - state.lastX) / elapsed
      state.lastX = event.clientX
      state.lastT = event.timeStamp
    }
    paint(event.clientX - state.startX, event.clientY - state.startY)
  }

  function handlePointerUp(event) {
    const state = drag.current
    if (state.pointerId !== event.pointerId) return
    drag.current.pointerId = null
    nodeRef.current?.classList.remove('is-dragging')

    const dx = event.clientX - state.startX
    const decisive =
      Math.abs(dx) > COMMIT_DISTANCE ||
      (Math.abs(state.velocity) > COMMIT_VELOCITY && Math.abs(dx) > 24)

    if (decisive) fling(dx > 0 ? 'like' : 'pass')
    else settle()
  }

  function handlePointerCancel(event) {
    if (drag.current.pointerId !== event.pointerId) return
    drag.current.pointerId = null
    nodeRef.current?.classList.remove('is-dragging')
    settle()
  }

  return (
    <article
      ref={nodeRef}
      className={`card${isTop ? ' card--top' : ''}`}
      style={{ '--depth': depth }}
      aria-hidden={!isTop}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
    >
      <div className="card__plate">
        {artwork.lqip && (
          <div
            className="card__lqip"
            style={{ backgroundImage: `url(${artwork.lqip})` }}
            aria-hidden="true"
          />
        )}
        <img
          className={`card__image${imageState === 'loaded' ? ' is-loaded' : ''}`}
          src={cardImage(artwork.imageId)}
          alt={artwork.alt}
          draggable="false"
          onLoad={() => setImageState('loaded')}
          onError={() => setImageState('failed')}
        />
        {imageState === 'failed' && (
          <p className="card__unavailable">Image unavailable — the label still stands</p>
        )}
        <div className="stamp stamp--acquire" aria-hidden="true">
          Acquired
        </div>
        <div className="stamp stamp--decline" aria-hidden="true">
          Declined
        </div>
      </div>

      <div className="label">
        <p className="label__artist">{artwork.artistLine}</p>
        <p className="label__title">
          <em>{artwork.title}</em>
          {artwork.date && <span className="label__date">, {artwork.date}</span>}
        </p>
        {artwork.medium && <p className="label__medium">{artwork.medium}</p>}
        <p className="label__credit">
          <span>Art Institute of Chicago</span>
          {artwork.reference && <span className="label__ref">{artwork.reference}</span>}
        </p>

        {isTop && (
          <button
            type="button"
            className="label__more"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => onInspect(artwork)}
          >
            Full record
          </button>
        )}
      </div>
    </article>
  )
})

export default ArtCard
