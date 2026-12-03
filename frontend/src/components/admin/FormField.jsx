import { useState, useCallback } from 'react'

export function FormField({ label, id, type = 'text', value, onChange, required = false, disabled = false, error, helper, selectOptions }) {
  const [focused, setFocused] = useState(false)

  const handleFocus = useCallback(() => setFocused(true), [])
  const handleBlur = useCallback(() => setFocused(false), [])

  if (selectOptions) {
    return (
      <div className="admin-form-field">
        <label className="admin-form-label" htmlFor={id}>
          {label}
          {required && <span style={{ color: 'var(--color-error)' }} aria-hidden="true">*</span>}
        </label>
        <select
          id={id}
          className={`admin-form-input ${error ? 'admin-form-input-error' : ''} ${focused ? 'admin-form-input-focused' : ''}`}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          onFocus={handleFocus}
          onBlur={handleBlur}
          disabled={disabled}
          required={required}
        >
          <option value="">Select an option</option>
          {selectOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        {error && <span className="admin-form-error" role="alert">{error}</span>}
        {helper && !error && <span className="admin-form-hint">{helper}</span>}
      </div>
    )
  }

  return (
    <div className="admin-form-field">
      <label className="admin-form-label" htmlFor={id}>
        {label}
        {required && <span style={{ color: 'var(--color-error)' }} aria-hidden="true">*</span>}
      </label>
      <input
        id={id}
        className={`admin-form-input ${error ? 'admin-form-input-error' : ''} ${focused ? 'admin-form-input-focused' : ''}`}
        type={type}
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        onFocus={handleFocus}
        onBlur={handleBlur}
        disabled={disabled}
        required={required}
      />
      {error && <span className="admin-form-error" role="alert">{error}</span>}
      {helper && !error && <span className="admin-form-hint">{helper}</span>}
    </div>
  )
}

export function TextAreaField({ label, id, value, onChange, required = false, disabled = false, error, helper, rows = 4 }) {
  const [focused, setFocused] = useState(false)

  return (
    <div className="admin-form-field">
      <label className="admin-form-label" htmlFor={id}>
        {label}
        {required && <span style={{ color: 'var(--color-error)' }} aria-hidden="true">*</span>}
      </label>
      <textarea
        id={id}
        className={`admin-form-input ${error ? 'admin-form-input-error' : ''} ${focused ? 'admin-form-input-focused' : ''}`}
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        disabled={disabled}
        required={required}
        rows={rows}
      />
      {error && <span className="admin-form-error" role="alert">{error}</span>}
      {helper && !error && <span className="admin-form-hint">{helper}</span>}
    </div>
  )
}
