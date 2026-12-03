import { useState } from 'react'
import { Mail } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export default function JoinUs() {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState('')

  const handleSubmit = (e) => {
    e.preventDefault()
    if (email.trim()) {
      setStatus(t('home.joinUsNotConnected'))
    }
  }

  return (
    <section className="join-us" aria-labelledby="join-us-heading">
      <div className="container join-us-container">
        <header className="join-us-header">
          <span className="join-us-eyebrow">{t('home.joinUsEyebrow')}</span>
          <h2 id="join-us-heading" className="join-us-heading">
            {t('home.joinUsTitle')}
          </h2>
          <p className="join-us-supporting">
            {t('home.joinUsText')}
          </p>
        </header>
        <form className="join-us-form" onSubmit={handleSubmit} noValidate>
          <div className="join-us-form-field">
            <label htmlFor="newsletter-email" className="join-us-label">
              {t('home.joinUsEmailLabel')}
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
                placeholder={t('home.joinUsEmailPlaceholder')}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                aria-describedby="join-us-privacy"
              />
            </div>
          </div>
          <button type="submit" className="join-us-submit">
            {t('home.joinUsSubscribe')}
          </button>
          <p id="join-us-privacy" className="join-us-privacy">
            {t('home.joinUsPrivacy')}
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
