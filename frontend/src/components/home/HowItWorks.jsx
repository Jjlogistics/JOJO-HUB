import { Search, ShoppingBag, Sparkles, CreditCard, PackageCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'

function HowItWorksStep({ step, isLast }) {
  const Icon = step.icon
  return (
    <li className="how-it-works-step" aria-labelledby={`step-${step.id}-title`}>
      <article className="how-it-works-step-content">
        <div className="how-it-works-step-marker">
          <span className="how-it-works-step-number" aria-hidden="true">{step.number}</span>
        </div>
        <div className="how-it-works-step-connector" aria-hidden="true">
          {isLast ? null : <span className="how-it-works-connector-line" />}
        </div>
        <div className="how-it-works-step-body">
          <div className="how-it-works-step-icon" aria-hidden="true">
            <Icon size={24} />
          </div>
          <h3 id={`step-${step.id}-title`} className="how-it-works-step-title">
            {step.title}
          </h3>
          <p className="how-it-works-step-description">
            {step.description}
          </p>
        </div>
      </article>
    </li>
  )
}

export default function HowItWorks() {
  const { t } = useTranslation()
  const steps = [
    { id: 'discover', number: 1, icon: Search, title: t('home.discover'), description: t('home.discoverText') },
    { id: 'choose', number: 2, icon: ShoppingBag, title: t('home.choose'), description: t('home.chooseText') },
    { id: 'customize', number: 3, icon: Sparkles, title: t('home.customize'), description: t('home.customizeText') },
    { id: 'checkout', number: 4, icon: CreditCard, title: t('home.checkout'), description: t('home.checkoutText') },
    { id: 'receive', number: 5, icon: PackageCheck, title: t('home.receive'), description: t('home.receiveText') },
  ]
  return (
    <section className="how-it-works" aria-labelledby="how-it-works-heading">
      <div className="container">
        <header className="how-it-works-header">
          <span className="how-it-works-eyebrow">{t('home.howEyebrow')}</span>
          <h2 id="how-it-works-heading" className="how-it-works-heading">
            {t('home.howTitle')}
          </h2>
          <p className="how-it-works-supporting">
            {t('home.howText')}
          </p>
        </header>
        <ol className="how-it-works-steps" role="list">
          {steps.map((step, index) => (
            <HowItWorksStep key={step.id} step={step} isLast={index === steps.length - 1} />
          ))}
        </ol>
      </div>
    </section>
  )
}