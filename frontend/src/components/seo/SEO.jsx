import { Helmet } from 'react-helmet-async'
import { useTranslation } from 'react-i18next'
import { siteConfig } from '../../config/site'
import { serializeStructuredData } from './structuredData'

export default function SEO({
  title,
  description,
  canonical,
  robots,
  ogType = 'website',
  ogImage,
  ogUrl,
  twitterCard = 'summary_large_image',
  structuredData,
  noindex = false,
  nofollow = false,
}) {
  const { i18n } = useTranslation()
  const lang = i18n?.language || 'en'
  const pageTitle = title || siteConfig.defaultTitle
  const pageDescription = description || siteConfig.defaultDescription
  const pageCanonical = siteConfig.url
    ? canonical
      ? `${siteConfig.url}${canonical}`
      : siteConfig.url
    : null
  const imagePath = ogImage || siteConfig.ogImage
  const pageOgImage = siteConfig.url && imagePath
    ? `${siteConfig.url}${imagePath}`
    : null
  const pageOgUrl = siteConfig.url
    ? ogUrl
      ? `${siteConfig.url}${ogUrl}`
      : pageCanonical
    : null
  const robotsContent = robots || `${noindex ? 'noindex' : 'index'},${nofollow ? 'nofollow' : 'follow'}`

  return (
    <Helmet>
      <html lang={lang} />
      <title>{pageTitle}</title>
      <meta name="description" content={pageDescription} />
      <meta name="robots" content={robotsContent} />
      {pageCanonical && <link rel="canonical" href={pageCanonical} />}

      <meta property="og:site_name" content={siteConfig.name} />
      <meta property="og:type" content={ogType} />
      <meta property="og:title" content={pageTitle} />
      <meta property="og:description" content={pageDescription} />
      {pageOgUrl && <meta property="og:url" content={pageOgUrl} />}
      {pageOgImage && <meta property="og:image" content={pageOgImage} />}

      <meta name="twitter:card" content={twitterCard} />
      <meta name="twitter:title" content={pageTitle} />
      <meta name="twitter:description" content={pageDescription} />
      {pageOgImage && <meta name="twitter:image" content={pageOgImage} />}

      <meta name="theme-color" content={siteConfig.themeColor} />

      {structuredData && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeStructuredData(structuredData) }}
        />
      )}
    </Helmet>
  )
}
