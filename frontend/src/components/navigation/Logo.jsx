import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

export default function Logo({ className = '' }) {
  const { t } = useTranslation()
  return (
    <Link to="/" className={`logo ${className}`} aria-label={`JOJO HUB - ${t('navigation.home')}`}>
      <span className="logo-mark" aria-hidden="true">
        JOJO HUB
      </span>
    </Link>
  )
}