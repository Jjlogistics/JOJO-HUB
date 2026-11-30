import { useEffect, useMemo, useState } from 'react'
import SEO from '../components/seo/SEO'
import CategoryGrid from '../components/home/CategoryGrid'
import { categories } from '../data/categories'
import { useCatalog } from '../hooks/useCatalog'
import { fetchCatalogCategories } from '../services/catalogService'
import { pageMetadata } from '../config/site'

export default function Categories() {
  const { products } = useCatalog()
  const [backendCategories, setBackendCategories] = useState([])

  useEffect(() => {
    let active = true
    fetchCatalogCategories()
      .then((items) => {
        if (active) setBackendCategories(Array.isArray(items) ? items : [])
      })
      .catch(() => {
        // Category listing still works from the static catalogue on failure.
        if (active) setBackendCategories([])
      })
    return () => { active = false }
  }, [])

  const categoriesWithProducts = useMemo(() => {
    const populatedSlugs = new Set(products.map((product) => product.categorySlug).filter(Boolean))
    const result = categories
      .filter((category) => populatedSlugs.has(category.slug))
      .map((category) => ({ ...category }))
    const knownSlugs = new Set(result.map((category) => category.slug))
    for (const category of backendCategories) {
      if (!category || typeof category.slug !== 'string' || !category.slug) continue
      if (knownSlugs.has(category.slug)) continue
      if (!populatedSlugs.has(category.slug)) continue
      result.push({
        id: String(category.id ?? category.slug),
        name: String(category.name ?? category.slug),
        slug: category.slug,
        description: typeof category.description === 'string' ? category.description : '',
      })
      knownSlugs.add(category.slug)
    }
    return result
  }, [products, backendCategories])

  return (
    <main className="page-shell">
      <SEO
        title={pageMetadata.categories.title}
        description={pageMetadata.categories.description}
        canonical={pageMetadata.categories.canonical}
        robots={pageMetadata.categories.robots}
      />
      <section className="page-placeholder" aria-labelledby="categories-heading">
        <span className="page-eyebrow">Browse</span>
        <h1 id="categories-heading">Shop by category</h1>
        <p>Explore the collections currently represented in our catalog.</p>
        <CategoryGrid categories={categoriesWithProducts} />
      </section>
    </main>
  )
}
