import { useTranslation } from 'react-i18next'

export default function HeroMedia({ className = '', ...props }) {
  const { t } = useTranslation()
  return (
    <div className={`hero-media ${className}`} role="img" aria-label={t('home.heroImageAlt')}>
      <picture>
        <source media="(max-width: 768px)" srcSet="/hero-mobile.svg" type="image/svg+xml" />
        <img
          src="/hero-desktop.svg"
          alt={t('home.heroImageAlt')}
          {...props}
          className="hero-image"
          loading="eager"
          fetchPriority="high"
          width="800"
          height="600"
        />
      </picture>
    </div>
  )
}
