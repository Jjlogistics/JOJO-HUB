import { useRef } from 'react'
import { Upload, X } from 'lucide-react'
import { countWords } from '../../utils/formatters'
import { useTranslation } from 'react-i18next'

export default function ProductPersonalization({
  personalization,
  deliveryOption,
  values,
  files,
  senderName,
  giftNote,
  errors,
  onFieldChange,
  onFileRemove,
  onSenderNameChange,
  onGiftNoteChange,
}) {
  const { t } = useTranslation()
  const fileInputRefs = useRef({})

  const hasPersonalizationFields =
    personalization?.enabled && personalization.fields?.length > 0
  const showSenderDetails =
    deliveryOption && (deliveryOption.senderNameRequired || deliveryOption.noteOptional)

  if (!hasPersonalizationFields && !showSenderDetails) return null

  const maxWords = deliveryOption?.noteMaxWords || 30
  const giftNoteWords = countWords(giftNote)
  const giftNoteError = errors['gift-note']
  const senderNameError = errors['sender-name']

  function handleRemoveFile(fieldId) {
    onFileRemove(fieldId)
    if (fileInputRefs.current[fieldId]) {
      fileInputRefs.current[fieldId].value = ''
    }
  }

  return (
    <div className="product-customization">
      {hasPersonalizationFields && (
        <section className="product-section product-personalization" aria-labelledby="product-personalization-heading">
          <h2 id="product-personalization-heading" className="product-section-title">
            {t('product.personalization')}
          </h2>
          <div className="product-personalization-fields">
            {personalization.fields.map((field) => {
              const errorKey = `personalization:${field.id}`
              const error = errors[errorKey]
              const value = values[field.id] || ''
              const file = files[field.id]
              const isFileField = field.type === 'image' || field.type === 'document'
              const fieldId = `personalization-${field.id}`

              return (
                <div key={field.id} className="product-personalization-field">
                  {field.type === 'textarea' ? (
                    <>
                      <label htmlFor={fieldId} className="product-personalization-label">
                        {field.label}
                        {field.required && <span className="product-required" aria-hidden="true"> *</span>}
                      </label>
                      <textarea
                        id={fieldId}
                        className="textarea product-personalization-textarea"
                        value={value}
                        maxLength={field.maxLength}
                        required={field.required}
                        rows={4}
                        onChange={(e) => onFieldChange(field.id, e.target.value)}
                        aria-invalid={error ? 'true' : 'false'}
                        aria-describedby={error ? `error-${errorKey}` : undefined}
                      />
                      {field.maxLength && (
                        <span className="product-personalization-counter" aria-hidden="true">
                          {value.length} / {field.maxLength}
                        </span>
                      )}
                    </>
                  ) : isFileField ? (
                    <>
                      <span className="product-personalization-label" id={`${fieldId}-label`}>
                        {field.label}
                        {field.required && <span className="product-required" aria-hidden="true"> *</span>}
                      </span>
                      {file ? (
                        <div className="product-file-chip">
                          <Upload size={16} aria-hidden="true" />
                          <span className="product-file-name">{file.name}</span>
                          <button
                            type="button"
                            className="product-file-remove"
                            onClick={() => handleRemoveFile(field.id)}
                            aria-label={t('product.removeFile', { name: file.name })}
                          >
                            <X size={14} aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <div className="product-file-upload product-file-upload--disabled" aria-disabled="true">
                          <Upload size={18} aria-hidden="true" />
                          <span>{t('product.uploadUnavailable', 'Image/document upload is not available yet.')}</span>
                          <p className="product-personalization-counter" role="note">
                            {t('product.uploadUnavailableDetail', 'Customer customization uploads remain unavailable and cannot be submitted.')}
                          </p>
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <label htmlFor={fieldId} className="product-personalization-label">
                        {field.label}
                        {field.required && <span className="product-required" aria-hidden="true"> *</span>}
                      </label>
                      <input
                        id={fieldId}
                        type="text"
                        className="input product-personalization-input"
                        value={value}
                        maxLength={field.maxLength}
                        required={field.required}
                        onChange={(e) => onFieldChange(field.id, e.target.value)}
                        aria-invalid={error ? 'true' : 'false'}
                        aria-describedby={error ? `error-${errorKey}` : undefined}
                      />
                      {field.maxLength && (
                        <span className="product-personalization-counter" aria-hidden="true">
                          {value.length} / {field.maxLength}
                        </span>
                      )}
                    </>
                  )}
                  {error && (
                    <p className="product-field-error" id={`error-${errorKey}`} role="alert">
                      {error}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      )}

      {showSenderDetails && (
        <section className="product-section product-sender-details" aria-labelledby="product-sender-details-heading">
          <h2 id="product-sender-details-heading" className="product-section-title">
            {t('product.senderDetails')}
          </h2>
          <div className="product-personalization-fields">
            {deliveryOption.senderNameRequired && (
              <div className="product-personalization-field">
                <label htmlFor="sender-name" className="product-personalization-label">
                  {t('product.senderName')}
                  <span className="product-required" aria-hidden="true"> *</span>
                </label>
                <input
                  id="sender-name"
                  type="text"
                  className="input product-personalization-input"
                  value={senderName}
                  maxLength={60}
                  required
                  onChange={(e) => onSenderNameChange(e.target.value)}
                  aria-invalid={senderNameError ? 'true' : 'false'}
                  aria-describedby={senderNameError ? 'error-sender-name' : undefined}
                />
                {senderNameError && (
                  <p className="product-field-error" id="error-sender-name" role="alert">
                    {senderNameError}
                  </p>
                )}
              </div>
            )}
            {deliveryOption.noteOptional && (
              <div className="product-personalization-field">
                <label htmlFor="gift-note" className="product-personalization-label">
                  {t('product.giftNoteOptional')}
                </label>
                <textarea
                  id="gift-note"
                  className="textarea product-personalization-textarea"
                  value={giftNote}
                  rows={3}
                  onChange={(e) => onGiftNoteChange(e.target.value)}
                  aria-invalid={giftNoteError ? 'true' : 'false'}
                  aria-describedby={giftNoteError ? 'error-gift-note' : 'gift-note-counter'}
                />
                <span
                  className={`product-personalization-counter ${giftNoteError ? 'product-personalization-counter--error' : ''}`}
                  id="gift-note-counter"
                  aria-hidden="true"
                >
                  {t('product.wordsCounter', { count: giftNoteWords, max: maxWords })}
                </span>
                {giftNoteError && (
                  <p className="product-field-error" id="error-gift-note" role="alert">
                    {giftNoteError}
                  </p>
                )}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
