// Build-time sitemap generator.
//
// Emits ONLY public, indexable marketing routes. It deliberately excludes:
//   - account, admin, checkout, cart, wishlist (private / transactional)
//   - login, signup, forgot-password, verify-email (auth)
//   - any product detail URL (the verified catalogue is empty; emitting
//     unverified URLs would misrepresent availability to crawlers)
//
// Output is written to public/sitemap.xml so Vite copies it into dist/.
// Nothing is submitted to any search engine and indexing is NOT claimed.

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const publicDir = resolve(here, '..', 'public')
const outputPath = resolve(publicDir, 'sitemap.xml')

// Only routes that are public and safe to index. Each entry must correspond to
// a route that exists in the app router.
const PUBLIC_ROUTES = [
  { path: '/', changefreq: 'weekly', priority: '1.0' },
  { path: '/shop', changefreq: 'daily', priority: '0.9' },
  { path: '/categories', changefreq: 'weekly', priority: '0.8' },
  { path: '/about', changefreq: 'monthly', priority: '0.5' },
  { path: '/contact', changefreq: 'monthly', priority: '0.5' },
  { path: '/how-it-works', changefreq: 'monthly', priority: '0.5' },
  { path: '/special-delivery', changefreq: 'monthly', priority: '0.5' },
  { path: '/terms', changefreq: 'yearly', priority: '0.3' },
]

// Deliberate exclusions, asserted at generation time so a future edit that
// adds a private route fails loudly instead of silently shipping it.
const FORBIDDEN_PREFIXES = [
  '/account',
  '/admin',
  '/checkout',
  '/cart',
  '/wishlist',
  '/login',
  '/signup',
  '/forgot-password',
  '/verify-email',
  '/order',
  '/payment',
]

function assertPublic(route) {
  for (const prefix of FORBIDDEN_PREFIXES) {
    if (route === prefix || route.startsWith(`${prefix}/`)) {
      throw new Error(
        `Refusing to emit private route "${route}" in sitemap.xml (matches "${prefix}").`,
      )
    }
  }
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export function buildSitemap({ baseUrl, routes = PUBLIC_ROUTES, now = new Date() } = {}) {
  if (typeof baseUrl !== 'string' || baseUrl.length === 0) {
    throw new Error('A site base URL is required to generate an absolute sitemap.')
  }
  const normalizedBase = baseUrl.replace(/\/+$/, '')
  const lastmod = Number.isFinite(now.getTime()) ? now.toISOString().slice(0, 10) : null

  const urls = routes.map((route) => {
    assertPublic(route.path)
    const loc = `${normalizedBase}${route.path}`
    const parts = [`    <loc>${escapeXml(loc)}</loc>`]
    if (lastmod) parts.push(`    <lastmod>${lastmod}</lastmod>`)
    if (route.changefreq) parts.push(`    <changefreq>${route.changefreq}</changefreq>`)
    if (route.priority) parts.push(`    <priority>${route.priority}</priority>`)
    return `  <url>\n${parts.join('\n')}\n  </url>`
  })

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`
}

function main() {
  // VITE_SITE_URL is optional; without it an absolute sitemap is impossible and
  // emitting a relative one would be invalid, so generation is skipped.
  const baseUrl = process.env.VITE_SITE_URL
  if (!baseUrl) {
    console.info(
      '[sitemap] VITE_SITE_URL is not set; skipping sitemap generation. ' +
        'Set VITE_SITE_URL to the canonical production origin to emit public/sitemap.xml.',
    )
    return
  }
  const xml = buildSitemap({ baseUrl })
  mkdirSync(publicDir, { recursive: true })
  writeFileSync(outputPath, xml, 'utf8')
  console.info(`[sitemap] wrote ${outputPath} with ${PUBLIC_ROUTES.length} public routes`)
}

// Execute only when run directly, not when imported by a test.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}