import {
  Briefcase,
  Home,
  MapPin,
  Pencil,
  Star,
  Trash2,
} from 'lucide-react'
import { getCountryByCode } from '../../data/countries'
import { formatPhoneForDisplay } from '../../utils/phoneValidation'

const LABEL_ICONS = {
  Home,
  Work: Briefcase,
}

export default function AddressCard({
  address,
  isPending,
  onEdit,
  onDelete,
  onSetDefault,
}) {
  const LabelIcon = LABEL_ICONS[address.label] || MapPin
  const country = getCountryByCode(address.country)
  const line1 = [address.street, address.apartment]
    .filter(Boolean)
    .join(', ')
  const line2 = [address.city, address.stateRegion, address.postalCode]
    .filter(Boolean)
    .join(', ')

  return (
    <article
      className={`address-card${address.isDefault ? ' address-card--default' : ''}`}
      aria-label={`${address.label} address`}
    >
      <header className="address-card-header">
        <span className="address-card-label">
          <LabelIcon size={16} aria-hidden="true" />
          <span>{address.label}</span>
          {address.isDefault && (
            <span className="address-card-badge">
              <Star size={12} aria-hidden="true" />
              Default
            </span>
          )}
        </span>
      </header>

      <dl className="address-card-body">
        <div className="address-card-row">
          <dt className="sr-only">Name</dt>
          <dd>
            {address.firstName} {address.lastName}
          </dd>
        </div>
        {line1 && (
          <div className="address-card-row">
            <dt className="sr-only">Street address</dt>
            <dd>{line1}</dd>
          </div>
        )}
        {line2 && (
          <div className="address-card-row">
            <dt className="sr-only">City and region</dt>
            <dd>{line2}</dd>
          </div>
        )}
        {country && (
          <div className="address-card-row">
            <dt className="sr-only">Country</dt>
            <dd>{country.name}</dd>
          </div>
        )}
        {address.phone && (
          <div className="address-card-row">
            <dt className="sr-only">Phone</dt>
            <dd>
              <a
                className="address-card-phone"
                href={`tel:${address.phone.replace(/\s/g, '')}`}
              >
                {formatPhoneForDisplay(address.phone, address.country)}
              </a>
            </dd>
          </div>
        )}
      </dl>

      <footer className="address-card-actions">
        {!address.isDefault && (
          <button
            type="button"
            className="btn btn-ghost address-card-action"
            onClick={() => onSetDefault(address)}
            disabled={isPending}
          >
            <Star size={15} aria-hidden="true" />
            Set as Default
          </button>
        )}
        <button
          type="button"
          className="btn btn-ghost address-card-action"
          onClick={() => onEdit(address)}
          disabled={isPending}
        >
          <Pencil size={15} aria-hidden="true" />
          Edit
        </button>
        <button
          type="button"
          className="btn btn-ghost address-card-action address-card-delete"
          onClick={() => onDelete(address)}
          disabled={isPending}
        >
          <Trash2 size={15} aria-hidden="true" />
          Delete
        </button>
      </footer>
    </article>
  )
}
