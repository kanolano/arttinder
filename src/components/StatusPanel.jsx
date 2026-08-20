export default function StatusPanel({ status, error, filtered, onRetry, onRestart, onClearFilters }) {
  if (status === 'loading') {
    return (
      <div className="stack">
        <div className="card card--skeleton" aria-live="polite">
          <div className="card__plate skeleton__plate" />
          <div className="label">
            <span className="skeleton__line skeleton__line--short" />
            <span className="skeleton__line" />
            <span className="skeleton__line skeleton__line--short" />
          </div>
          <p className="visually-hidden">Bringing works up from the vault.</p>
        </div>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="panel" role="alert">
        <h2 className="panel__title">The vault is closed</h2>
        <p className="panel__body">{error}</p>
        <button type="button" className="panel__action" onClick={onRetry}>
          Try again
        </button>
      </div>
    )
  }

  if (filtered) {
    return (
      <div className="panel">
        <h2 className="panel__title">Nothing hangs in this room</h2>
        <p className="panel__body">
          No public-domain works match that department and era together. Widen the filters to
          keep going.
        </p>
        <button type="button" className="panel__action" onClick={onClearFilters}>
          Clear the filters
        </button>
      </div>
    )
  }

  return (
    <div className="panel">
      <h2 className="panel__title">You have seen it all</h2>
      <p className="panel__body">
        Every work in this room has been through the deck. Start over to hang them again, or
        widen the filters for something new.
      </p>
      <button type="button" className="panel__action" onClick={onRestart}>
        Start over
      </button>
    </div>
  )
}
