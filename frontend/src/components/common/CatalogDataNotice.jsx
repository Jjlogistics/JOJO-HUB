import { catalogConfig, getCatalogNotice } from '../../data/catalogConfig'
import { products } from '../../data/products'

export default function CatalogDataNotice() {
  return (
    <aside className="catalog-data-notice" role="note" data-catalog-mode={catalogConfig.mode}>
      {getCatalogNotice(catalogConfig.mode, products.length)}
    </aside>
  )
}
