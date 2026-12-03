import { useTranslation } from 'react-i18next'

export default function ProductVariants({ variants, selectedVariants, errors, onSelect }) {
  const { t } = useTranslation()
  if (!variants || variants.length === 0) return null

  return (
    <section className="product-section product-variants" aria-labelledby="product-variants-heading">
      <h2 id="product-variants-heading" className="product-section-title">
        {t('product.options')}
      </h2>
      {variants.map((variant) => {
        const errorKey = `variant:${variant.name}`
        const error = errors[errorKey]
        const selectedValue = selectedVariants[variant.name]

        return (
          <fieldset key={variant.name} className="product-variant-group">
            <legend className="product-variant-legend">
              {variant.name}
              {variant.required !== false && (
                <span className="product-required" aria-hidden="true">
                  {' '}
                  *
                </span>
              )}
            </legend>
            <div className="product-variant-options" role="radiogroup" aria-label={variant.name}>
              {variant.options.map((option) => {
                const value = typeof option === 'string'
                  ? option
                  : option.id || option.value || option.label
                const label = typeof option === 'string' ? option : option.label || value
                const unavailable = typeof option === 'object' && option.available === false
                const isSelected = selectedValue === value
                const inputId = `variant-${variant.name}-${value}`.replace(/\s+/g, '-')

                return (
                  <label key={`${variant.id || variant.name}-${value}`} className="product-variant-option">
                    <input
                      type="radio"
                      id={inputId}
                      name={`variant-${variant.name}`}
                      className="product-variant-radio"
                      value={value}
                      checked={isSelected}
                      onChange={() => onSelect(variant.name, value)}
                      disabled={unavailable}
                      aria-invalid={error ? 'true' : 'false'}
                      aria-describedby={error ? `error-${errorKey}` : undefined}
                    />
                    <span className="product-variant-chip">{label}{unavailable ? ' — Unavailable' : ''}</span>
                  </label>
                )
              })}
            </div>
            {error && (
              <p className="product-field-error" id={`error-${errorKey}`} role="alert">
                {error}
              </p>
            )}
          </fieldset>
        )
      })}
    </section>
  )
}
