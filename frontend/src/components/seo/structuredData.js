import { siteConfig } from '../../config/site'

const HTML_SCRIPT_ESCAPES = {
  '<': '\\u003c',
  '>': '\\u003e',
  '&': '\\u0026',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029',
}

// JSON-LD is embedded in a script element. Escape HTML-sensitive
// characters after JSON serialization so text such as </script> cannot
// terminate the element when product data is rendered here.
export function serializeStructuredData(value) {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, (character) => HTML_SCRIPT_ESCAPES[character])
}

export function generateOrganizationStructuredData() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: siteConfig.name,
    url: siteConfig.url || undefined,
  }
}

export function generateWebsiteStructuredData() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: siteConfig.name,
    url: siteConfig.url || undefined,
  }
}

export function generateProductStructuredData(product) {
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description:
      product.description ||
      `Shop the ${product.name} from JOJO HUB. Explore product details, pricing and available options.`,
    image: product.image && siteConfig.url ? `${siteConfig.url}${product.image}` : undefined,
    sku: product.id,
    brand: {
      '@type': 'Brand',
      name: siteConfig.name,
    },
  }

  return structuredData
}

export function generateBreadcrumbStructuredData(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.label,
      item: item.path.startsWith('http')
        ? item.path
        : siteConfig.url
          ? `${siteConfig.url}${item.path}`
          : undefined,
    })),
  }
}
