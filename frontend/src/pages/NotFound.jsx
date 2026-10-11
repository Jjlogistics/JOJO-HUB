import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import SEO from '../components/seo/SEO'

export default function NotFound() {
  return (
    <main className="not-found-page">
      <SEO
        title="Page Not Found | JOJO HUB"
        description="The page you are looking for could not be found."
        canonical="/not-found"
        noindex
      />
      <div className="container">
        <div className="not-found-card">
          <div className="not-found-icon" aria-hidden="true">
            <Compass size={40} />
          </div>
          <h1 className="not-found-title">404 — Page not found</h1>
          <p className="not-found-description">
            The page you are looking for does not exist or may have moved.
          </p>
          <div className="not-found-actions">
            <Link to="/" className="btn btn-primary">
              Back to Home
            </Link>
            <Link to="/shop" className="btn btn-secondary">
              Browse the Shop
            </Link>
          </div>
        </div>
      </div>
    </main>
  )
}
