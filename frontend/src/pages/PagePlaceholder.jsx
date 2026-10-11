import SEO from '../components/seo/SEO'
import { getPageMetadata } from '../config/site'

export default function PagePlaceholder({
  title,
  description,
  eyebrow = 'Coming soon',
  seoKey,
  seoParams,
}) {
  const metadata = seoKey ? getPageMetadata(seoKey, seoParams) : null

  return (
    <>
      {metadata && (
        <SEO
          title={metadata.title}
          description={metadata.description}
          robots={metadata.robots}
          canonical={metadata.canonical}
        />
      )}
      <main className="page-shell">
        <section className="page-placeholder">
          <span className="page-eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
          <p>{description}</p>
        </section>
      </main>
    </>
  )
}