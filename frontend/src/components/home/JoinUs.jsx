import { useState } from 'react'
import { Mail } from 'lucide-react'

export default function JoinUs() {
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState('')

  const handleSubmit = (e) => {
    e.preventDefault()
    if (email.trim()) {
      setStatus('Newsletter signup is not connected yet. Your email was not saved.')
    }
  }

  return (
    <section className="join-us" aria-labelledby="join-us-heading">
      <div className="container join-us-container">
        <header className="join-us-header">
          <span className="join-us-eyebrow">STAY CONNECTED</span>
          <h2 id="join-us-heading" className="join-us-heading">
            Join the JOJO HUB Community
          </h2>
          <p className="join-us-supporting">
            Stay up to date with new products, special finds and marketplace updates.
          </p>
        </header>
        <form className="join-us-form" onSubmit={handleSubmit} noValidate>
          <div className="join-us-form-field">
            <label htmlFor="newsletter-email" className="join-us-label">
              Email address
            </label>
            <div className="join-us-input-wrapper">
              <span className="join-us-input-icon" aria-hidden="true">
                <Mail size={20} />
              </span>
              <input
                type="email"
                id="newsletter-email"
                name="email"
                className="join-us-input"
                placeholder="Enter your email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                aria-describedby="join-us-privacy"
              />
            </div>
          </div>
          <button type="submit" className="join-us-submit">
            Subscribe
          </button>
          <p id="join-us-privacy" className="join-us-privacy">
            By subscribing, you agree to receive JOJO HUB updates. You can unsubscribe at any time.
          </p>
          {status && (
            <p className="join-us-status" aria-live="polite" role="status">
              {status}
            </p>
          )}
        </form>
      </div>
    </section>
  )
}
