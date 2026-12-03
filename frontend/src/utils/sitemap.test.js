import { describe, expect, it } from 'vitest'
import { buildSitemap } from '../../scripts/generate-sitemap.mjs'

const BASE = 'https://jojo-hub.example'

describe('buildSitemap', () => {
  it('emits a valid urlset with the public routes', () => {
    const xml = buildSitemap({ baseUrl: BASE, now: new Date('2026-01-02T00:00:00Z') })
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>')
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')
    expect(xml).toContain(`<loc>${BASE}/</loc>`)
    expect(xml).toContain(`<loc>${BASE}/shop</loc>`)
    expect(xml).toContain(`<loc>${BASE}/categories</loc>`)
    expect(xml).toContain('<lastmod>2026-01-02</lastmod>')
    expect(xml.trimEnd().endsWith('</urlset>')).toBe(true)
  })

  it('never emits private or transactional routes', () => {
    const xml = buildSitemap({ baseUrl: BASE })
    for (const forbidden of [
      '/account',
      '/admin',
      '/checkout',
      '/cart',
      '/wishlist',
      '/login',
      '/signup',
    ]) {
      expect(xml).not.toContain(`<loc>${BASE}${forbidden}`)
    }
  })

  it('throws if a private route is passed in', () => {
    expect(() =>
      buildSitemap({
        baseUrl: BASE,
        routes: [{ path: '/checkout', priority: '0.1' }],
      }),
    ).toThrow(/Refusing to emit private route/)
    expect(() =>
      buildSitemap({
        baseUrl: BASE,
        routes: [{ path: '/account/orders', priority: '0.1' }],
      }),
    ).toThrow(/Refusing to emit private route/)
  })

  it('requires an absolute base URL', () => {
    expect(() => buildSitemap({ baseUrl: '' })).toThrow(/base URL is required/)
  })

  it('normalizes a trailing slash on the base URL', () => {
    const xml = buildSitemap({ baseUrl: `${BASE}/`, now: new Date('2026-01-02T00:00:00Z') })
    expect(xml).toContain(`<loc>${BASE}/</loc>`)
    expect(xml).not.toContain('//shop')
  })

  it('escapes XML special characters in the base URL', () => {
    const xml = buildSitemap({ baseUrl: 'https://exa&mple.example' })
    expect(xml).toContain('https://exa&amp;mple.example/')
  })
})