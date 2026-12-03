import { catalogConfig, getCatalogNotice } from '../../data/catalogConfig'
import { useCatalogSnapshot } from '../../data/products'

export default function CatalogDataNotice() {
  const { products } = useCatalogSnapshot()
  // A plain div carrying role="note": an <aside> would additionally expose a
  // complementary landmark, which is not what this catalog notice is.
  return (
    <div className="catalog-data-notice" role="note" data-catalog-mode={catalogConfig.mode}>
      {getCatalogNotice(catalogConfig.mode, products.length)}
    </div>
  )
}
