import { Link } from 'react-router-dom'

export default function Logo({ className = '' }) {
  return (
    <Link to="/" className={`logo ${className}`} aria-label="JOJO HUB - Home">
      <span className="logo-mark" aria-hidden="true">
        JOJO HUB
      </span>
    </Link>
  )
}