import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarClock, Clock, Mail, PackageSearch, Phone } from 'lucide-react'
import SEO from '../components/seo/SEO'
import { getPageMetadata } from '../config/site'
import { specialDeliveryOptions } from '../data/specialDelivery'
import { useTranslation } from 'react-i18next'

function PageFrame({ page, eyebrow, title, intro, children }) {
  const metadata = getPageMetadata(page)
  return <div className="customer-page page-shell">
    <SEO title={metadata.title} description={metadata.description} robots={metadata.robots} canonical={metadata.canonical} />
    <header className="customer-page-header">
      <p className="customer-eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p>{intro}</p>
    </header>
    {children}
  </div>
}

function AboutPage() {
  const { t } = useTranslation()
  return <PageFrame page="about" eyebrow={t('customer.aboutEyebrow')} title={t('customer.aboutTitle')} intro={t('customer.aboutIntro')}>
    <section className="customer-card customer-about-card">
      <h2>{t('customer.thoughtfulFinds')}</h2>
      <p>{t('customer.aboutBody')}</p>
      <Link className="btn btn-primary" to="/shop">{t('customer.browseCatalog')} <ArrowRight size={16} aria-hidden="true" /></Link>
    </section>
  </PageFrame>
}

function HowItWorksPage() {
  const { t } = useTranslation()
  const steps = [
    [t('customer.stepBrowse'), t('customer.stepBrowseText')],
    [t('customer.stepReview'), t('customer.stepReviewText')],
    [t('customer.stepDelivery'), t('customer.stepDeliveryText')],
    [t('customer.stepGuidance'), t('customer.stepGuidanceText')],
  ]
  return <PageFrame page="how-it-works" eyebrow={t('customer.guide')} title={t('customer.howTitle')} intro={t('customer.howIntro')}>
    <ol className="customer-steps">{steps.map(([title, description], index) => <li className="customer-card" key={title}><span className="customer-step-number" aria-hidden="true">{index + 1}</span><div><h2>{title}</h2><p>{description}</p></div></li>)}</ol>
    <section className="customer-callout" aria-labelledby="purchase-status-title"><h2 id="purchase-status-title">{t('customer.purchaseDisabled')}</h2><p>{t('customer.noPurchases')}</p><Link to="/special-delivery">{t('customer.deliveryGuide')} <ArrowRight size={16} aria-hidden="true" /></Link></section>
  </PageFrame>
}

function ContactPage() {
  const { t } = useTranslation()

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    category: '',
    subject: '',
    message: '',
  })
  const [errors, setErrors] = useState({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitStatus, setSubmitStatus] = useState(null)

  function validate() {
    const next = {}
    const f = formData

    if (!f.name.trim()) {
      next.name = t('customer.contactForm.validation.nameRequired')
    }
    if (!f.email.trim()) {
      next.email = t('customer.contactForm.validation.emailRequired')
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email)) {
      next.email = t('customer.contactForm.validation.emailInvalid')
    }
    if (!f.category) {
      next.category = t('customer.contactForm.validation.categoryRequired')
    }
    if (!f.subject.trim()) {
      next.subject = t('customer.contactForm.validation.subjectRequired')
    }
    if (!f.message.trim()) {
      next.message = t('customer.contactForm.validation.messageRequired')
    } else if (f.message.trim().length < 10) {
      next.message = t('customer.contactForm.validation.messageMinLength')
    }

    return next
  }

  function focusFirstError() {
    const first = Object.keys(errors)[0]
    if (!first) return
    const el = document.getElementById(`contact-${first}`)
    if (el) el.focus()
  }

  async function handleSubmit(event) {
    event.preventDefault()

    const nextErrors = validate()
    setErrors(nextErrors)

    if (Object.keys(nextErrors).length > 0) {
      focusFirstError()
      return
    }

    setIsSubmitting(true)
    setSubmitStatus('submitting')

    // No verified backend contact endpoint exists. Simulate submission
    // latency then report that message delivery is not connected. Do not
    // clear the form and do not pretend the message was delivered.
    await new Promise((resolve) => setTimeout(resolve, 800))

    setIsSubmitting(false)
    setSubmitStatus('not-connected')
  }

  function handleChange(field, value) {
    setFormData((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev }
        delete next[field]
        return next
      })
    }
  }

  return (
    <PageFrame
      page="contact"
      eyebrow={t('navigation.contact')}
      title={t('customer.contactTitle')}
      intro={t('customer.contactIntro')}
    >
      <div className="contact-container">
        <form className="contact-form" onSubmit={handleSubmit} noValidate>
          <h2 className="contact-form-title">{t('customer.contactForm.title')}</h2>
          <p className="contact-form-intro">{t('customer.contactForm.intro')}</p>

          <div className="field-group">
            <label htmlFor="contact-name" className="form-label">
              {t('customer.contactForm.nameLabel')}
              <span className="product-required" aria-hidden="true"> *</span>
            </label>
            <input
              id="contact-name"
              type="text"
              className="input"
              value={formData.name}
              onChange={(event) => handleChange('name', event.target.value)}
              autoComplete="name"
              aria-invalid={errors.name ? 'true' : 'false'}
              aria-describedby={errors.name ? 'contact-name-error' : undefined}
            />
            {errors.name && (
              <p className="form-error" id="contact-name-error" role="alert">
                {errors.name}
              </p>
            )}
          </div>

          <div className="field-group">
            <label htmlFor="contact-email" className="form-label">
              {t('customer.contactForm.emailLabel')}
              <span className="product-required" aria-hidden="true"> *</span>
            </label>
            <input
              id="contact-email"
              type="email"
              className="input"
              value={formData.email}
              onChange={(event) => handleChange('email', event.target.value)}
              autoComplete="email"
              inputMode="email"
              aria-invalid={errors.email ? 'true' : 'false'}
              aria-describedby={errors.email ? 'contact-email-error' : undefined}
            />
            {errors.email && (
              <p className="form-error" id="contact-email-error" role="alert">
                {errors.email}
              </p>
            )}
          </div>

          <div className="field-group">
            <label htmlFor="contact-category" className="form-label">
              {t('customer.contactForm.categoryLabel')}
              <span className="product-required" aria-hidden="true"> *</span>
            </label>
            <select
              id="contact-category"
              className="select"
              value={formData.category}
              onChange={(event) => handleChange('category', event.target.value)}
              aria-invalid={errors.category ? 'true' : 'false'}
              aria-describedby={errors.category ? 'contact-category-error' : undefined}
            >
              <option value="">{t('common.selectCountry')}</option>
              <option value="general">{t('customer.contactForm.categoryGeneral')}</option>
              <option value="order">{t('customer.contactForm.categoryOrder')}</option>
              <option value="product">{t('customer.contactForm.categoryProduct')}</option>
              <option value="delivery">{t('customer.contactForm.categoryDelivery')}</option>
              <option value="other">{t('customer.contactForm.categoryOther')}</option>
            </select>
            {errors.category && (
              <p className="form-error" id="contact-category-error" role="alert">
                {errors.category}
              </p>
            )}
          </div>

          <div className="field-group">
            <label htmlFor="contact-subject" className="form-label">
              {t('customer.contactForm.subjectLabel')}
              <span className="product-required" aria-hidden="true"> *</span>
            </label>
            <input
              id="contact-subject"
              type="text"
              className="input"
              value={formData.subject}
              onChange={(event) => handleChange('subject', event.target.value)}
              autoComplete="off"
              aria-invalid={errors.subject ? 'true' : 'false'}
              aria-describedby={errors.subject ? 'contact-subject-error' : undefined}
            />
            {errors.subject && (
              <p className="form-error" id="contact-subject-error" role="alert">
                {errors.subject}
              </p>
            )}
          </div>

          <div className="field-group">
            <label htmlFor="contact-message" className="form-label">
              {t('customer.contactForm.messageLabel')}
              <span className="product-required" aria-hidden="true"> *</span>
            </label>
            <textarea
              id="contact-message"
              className="textarea"
              value={formData.message}
              onChange={(event) => handleChange('message', event.target.value)}
              rows={5}
              aria-invalid={errors.message ? 'true' : 'false'}
              aria-describedby={errors.message ? 'contact-message-error' : undefined}
            />
            {errors.message && (
              <p className="form-error" id="contact-message-error" role="alert">
                {errors.message}
              </p>
            )}
          </div>

          {submitStatus === 'submitting' && (
            <div className="contact-submitting" role="status" aria-live="polite">
              <span className="auth-spinner" aria-hidden="true" />
              <span>{t('customer.contactForm.sending')}</span>
            </div>
          )}

          {submitStatus === 'not-connected' && (
            <div className="contact-not-connected" role="status" aria-live="polite">
              <h3>{t('customer.notConnected.title')}</h3>
              <p>{t('customer.notConnected.body')}</p>
              <p>{t('customer.notConnected.required')}</p>
            </div>
          )}

          {submitStatus === 'error' && (
            <div className="contact-error" role="alert" aria-live="assertive">
              <h3>{t('customer.contactForm.error')}</h3>
              <p>{t('customer.contactForm.errorText')}</p>
            </div>
          )}

          <button
            type="submit"
            className={`btn btn-primary${isSubmitting ? ' btn-loading' : ''}`}
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <>
                <span className="auth-spinner" aria-hidden="true" />
                {t('customer.contactForm.sending')}
              </>
            ) : (
              t('customer.contactForm.send')
            )}
          </button>
        </form>

        <aside className="contact-support">
          <section className="contact-info-card">
            <h2>{t('customer.support.title')}</h2>
            <div className="support-item">
              <Mail size={18} aria-hidden="true" />
              <div>
                <p className="support-label">{t('customer.support.emailLabel')}</p>
                <p className="support-value">{t('customer.support.emailNotAvailable')}</p>
              </div>
            </div>
            <div className="support-item">
              <Phone size={18} aria-hidden="true" />
              <div>
                <p className="support-label">{t('customer.support.phoneLabel')}</p>
                <p className="support-value">{t('customer.support.phoneNotAvailable')}</p>
              </div>
            </div>
            <div className="support-item">
              <Clock size={18} aria-hidden="true" />
              <div>
                <p className="support-label">{t('customer.support.hoursLabel')}</p>
                <p className="support-value">{t('customer.support.hoursNotAvailable')}</p>
              </div>
            </div>
          </section>

          <section className="contact-faq">
            <h2>{t('customer.support.faq')}</h2>
            <p className="contact-faq-intro">{t('customer.support.faqIntro')}</p>
            <div className="faq-item">
              <h3>{t('customer.support.q1')}</h3>
              <p>{t('customer.support.a1')}</p>
            </div>
            <div className="faq-item">
              <h3>{t('customer.support.q2')}</h3>
              <p>{t('customer.support.a2')}</p>
            </div>
            <div className="faq-item">
              <h3>{t('customer.support.q3')}</h3>
              <p>{t('customer.support.a3')}</p>
            </div>
          </section>
        </aside>
      </div>
    </PageFrame>
  )
}

function TermsPage() {
  const { t } = useTranslation()
  return <PageFrame page="terms" eyebrow={t('customer.information')} title={t('customer.terms')} intro={t('customer.termsIntro')}>
    <div className="customer-prose">
      <section><h2>{t('customer.termsCatalog')}</h2><p>{t('customer.termsCatalogText')}</p></section>
      <section><h2>{t('customer.termsPayment')}</h2><p>{t('customer.termsPaymentText')}</p></section>
      <section><h2>{t('customer.termsDelivery')}</h2><p>{t('customer.termsDeliveryText')}</p></section>
      <section><h2>{t('customer.termsConfirm')}</h2><p>{t('customer.termsConfirmText')}</p></section>
    </div>
  </PageFrame>
}

function SpecialDeliveryPage() {
  const { t } = useTranslation()
  return <PageFrame page="special-delivery" eyebrow={t('customer.deliveryGuide')} title={t('customer.specialDelivery')} intro={t('customer.deliveryIntro')}>
    <div className="delivery-estimate-grid">{specialDeliveryOptions.map((option) => {
      const optionKey = `specialDelivery.options.${option.id}`
      const deliveryTimeLabel =
        option.deliveryTime === 'Same day / Next day'
          ? t('specialDelivery.deliveryTimes.sameNextDay')
          : t('specialDelivery.deliveryTimes.twoToFourDays')
      const countryLabels = option.countries
        .map((c) => (c === 'USA' ? t('specialDelivery.countries.usa') : t('specialDelivery.countries.canada')))
        .join(' and ')
      return (
        <article className="customer-card delivery-estimate" key={option.id}>
          <img src={option.visual} alt="" />
          <div>
            <h2>{t(`${optionKey}.name`)}</h2>
            <p className="delivery-estimate-time"><CalendarClock size={17} aria-hidden="true" />{deliveryTimeLabel}</p>
            <p>{t('specialDelivery.eligibleDestinations')}: {countryLabels}.</p>
          </div>
        </article>
      )
    })}</div>
    <section className="customer-callout"><h2>{t('customer.locationLimits')}</h2><p>{t('customer.specialLocationsText')}</p><p>{t('customer.standardDeliveryText')}</p><p>{t('customer.pickupText')}</p><Link to="/shop">{t('customer.browseDevelopment')} <PackageSearch size={16} aria-hidden="true" /></Link></section>
  </PageFrame>
}

const pages = { about: AboutPage, 'how-it-works': HowItWorksPage, contact: ContactPage, terms: TermsPage, 'special-delivery': SpecialDeliveryPage }
export default function CustomerPage({ page }) { const Page = pages[page] || AboutPage; return <Page /> }
