import { useEffect, useRef } from 'react'
import { AlertTriangle, Trash2, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { getCountryByCode } from '../../data/countries'

export default function DeleteAddressDialog({
  address,
  isDeleting = false,
  onConfirm,
  onClose,
}) {
  const { t } = useTranslation()
  const dialogRef = useRef(null)
  const confirmRef = useRef(null)

  useEffect(() => {
    if (confirmRef.current) confirmRef.current.focus()

    document.body.style.overflow = 'hidden'

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.stopPropagation()
        if (!isDeleting) onClose()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const focusable = dialogRef.current.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      )
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = ''
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isDeleting, onClose])

  if (!address) return null

  const country = getCountryByCode(address.country)
  const summary = [
    `${address.firstName} ${address.lastName}`.trim(),
    [address.street, address.apartment].filter(Boolean).join(', '),
    [address.city, address.stateRegion, address.postalCode]
      .filter(Boolean)
      .join(', '),
    country?.name || address.country,
  ]
    .filter(Boolean)
    .join(', ')

  return (
    <div
      className="dialog-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isDeleting) {
          onClose()
        }
      }}
    >
      <div
        className="dialog-card dialog-card--alert"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-address-title"
        aria-describedby="delete-address-description"
        ref={dialogRef}
      >
        <header className="dialog-header">
          <h2 id="delete-address-title" className="dialog-title">
            <AlertTriangle size={18} aria-hidden="true" />
            {t('account.deleteAddressTitle')}
          </h2>
          <button
            type="button"
            className="dialog-close"
            onClick={onClose}
            disabled={isDeleting}
            aria-label={t('common.close')}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <p id="delete-address-description" className="dialog-description">
          {t('account.deleteAddressDescription')}
        </p>
        <p className="dialog-address-summary">{summary}</p>
        {address.isDefault && (
          <p className="dialog-note">
            {t('account.deleteDefaultAddressNote')}
          </p>
        )}

        <div className="dialog-actions">
          <button
            type="button"
            className="btn btn-ghost"
          onClick={onClose}
          disabled={isDeleting}
        >
          {t('common.cancel')}
        </button>
        <button
          type="button"
          className={`btn btn-danger${isDeleting ? ' btn-loading' : ''}`}
          onClick={onConfirm}
          disabled={isDeleting}
          ref={confirmRef}
        >
          <Trash2 size={15} aria-hidden="true" />
          {isDeleting ? t('account.deleting') : t('account.deleteAddressConfirm')}
        </button>
        </div>
      </div>
    </div>
  )
}
