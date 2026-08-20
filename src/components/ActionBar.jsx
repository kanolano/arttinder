export default function ActionBar({ onPass, onUndo, onAcquire, canUndo, disabled }) {
  return (
    <div className="actions">
      <button
        type="button"
        className="action action--decline"
        onClick={onPass}
        disabled={disabled}
      >
        <span aria-hidden="true">✕</span>
        <span className="action__text">Pass</span>
      </button>

      <button
        type="button"
        className="action action--undo"
        onClick={onUndo}
        disabled={!canUndo}
      >
        <span aria-hidden="true">↺</span>
        <span className="action__text">Undo</span>
      </button>

      <button
        type="button"
        className="action action--acquire"
        onClick={onAcquire}
        disabled={disabled}
      >
        <span aria-hidden="true">♥</span>
        <span className="action__text">Acquire</span>
      </button>
    </div>
  )
}
