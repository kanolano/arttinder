import { DEPARTMENTS, ERAS } from '../constants/filters.js'

export default function FilterBar({ filters, onChange, onReset }) {
  const active = filters.department !== 'all' || filters.era !== 'all'

  return (
    <div className="filters">
      <label className="filter">
        <span className="filter__label">Department</span>
        <select
          className="filter__select"
          value={filters.department}
          onChange={(event) => onChange({ ...filters, department: event.target.value })}
        >
          {DEPARTMENTS.map((department) => (
            <option key={department.id} value={department.id}>
              {department.label}
            </option>
          ))}
        </select>
      </label>

      <label className="filter">
        <span className="filter__label">Era</span>
        <select
          className="filter__select"
          value={filters.era}
          onChange={(event) => onChange({ ...filters, era: event.target.value })}
        >
          {ERAS.map((era) => (
            <option key={era.id} value={era.id}>
              {era.label}
            </option>
          ))}
        </select>
      </label>

      {active && (
        <button type="button" className="filter__reset" onClick={onReset}>
          Clear
        </button>
      )}
    </div>
  )
}
