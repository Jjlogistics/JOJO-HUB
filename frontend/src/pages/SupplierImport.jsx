import { useRef, useState } from 'react'
import {
  ArrowLeft,
  CheckCircle2,
  FolderPlus,
  Loader2,
  Plus,
  Search,
  Truck,
  X,
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import {
  getSupplierProductDetails,
  importSupplierProduct,
  searchSupplierProducts,
} from '../services/supplierService'
import SEO from '../components/seo/SEO'

const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/

export default function SupplierImport() {
  const { t } = useTranslation()
  const { admin, adminLoading, hasAdminPermission } = useAuth()
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [selectedProduct, setSelectedProduct] = useState(null)
  const [productInput, setProductInput] = useState({})
  const [importStatus, setImportStatus] = useState('idle')
  const [importError, setImportError] = useState('')
  const [jojoHubId, setJojoHubId] = useState('')
  const searchInputRef = useRef(null)

  function showError(message) {
    setStatus('error')
    setError(message)
  }

  async function handleSearch() {
    const keyword = search.trim()
    if (!keyword) return
    setStatus('loading')
    setError('')
    setSearchResults([])
    setSelectedProduct(null)
    try {
      const result = await searchSupplierProducts({
        keywords: keyword,
        pageNo: 1,
        pageSize: 20,
      })
      setSearchResults(Array.isArray(result.products) ? result.products : [])
      setStatus('ready')
    } catch (cause) {
      const code = typeof cause?.code === 'string' ? cause.code : ''
      if (code === 'permission-denied' || code.endsWith('/permission-denied')) {
        showError(t('supplier.error'))
      } else if (code === 'supplier/not-configured') {
        showError(t('supplier.error'))
      } else {
        showError(t('supplier.error'))
      }
    }
  }

  async function handleViewDetails(supplierProductId) {
    setStatus('loading')
    setError('')
    try {
      const result = await getSupplierProductDetails({ supplierProductId })
      const product = result.product || result
      setSelectedProduct(product)
      setProductInput({
        name: product.supplierName || '',
        description: product.supplierDescription || '',
        category: product.supplierCategory || '',
        subcategory: null,
        images: product.supplierImages || [],
        sku: '',
        baseCurrency: 'NGN',
        priceKobo: null,
        variants: product.supplierVariants?.map((v) => ({
          id: v.supplierVariantId || '',
          name: 'Variant',
          required: true,
          options: v.supplierVariantId ? [
            { id: v.supplierVariantId, label: v.supplierSku || 'Default', status: 'active' },
          ] : [],
          status: 'active',
        })) || [],
        inventory: { trackingMode: 'untracked', quantity: null },
        specialDeliveryType: null,
      })
      setJojoHubId('')
      setStatus('ready')
    } catch (cause) {
      const code = typeof cause?.code === 'string' ? cause.code : ''
      if (code === 'not-found') {
        showError(t('supplier.error'))
      } else if (code === 'permission-denied' || code.endsWith('/permission-denied')) {
        showError(t('supplier.error'))
      } else if (code === 'supplier/not-configured') {
        showError(t('supplier.error'))
      } else {
        showError(t('supplier.error'))
      }
    }
  }

  async function handleImport() {
    if (!jojoHubId.trim()) {
      setImportError(t('supplier.error'))
      return
    }
    if (!ID_PATTERN.test(jojoHubId.trim())) {
      setImportError(t('supplier.error'))
      return
    }
    setImportStatus('loading')
    setImportError('')
    try {
      await importSupplierProduct({
        supplierProductId: selectedProduct.supplierProductId,
        jojoHubId: jojoHubId.trim(),
        product: productInput,
      })
      setImportStatus('success')
    } catch (cause) {
      const code = typeof cause?.code === 'string' ? cause.code : ''
      if (code === 'already-exists') {
        setImportError('A product with this ID already exists.')
      } else if (code === 'permission-denied' || code.endsWith('/permission-denied')) {
        setImportError('Product import is not authorized for this account.')
      } else if (code === 'supplier/not-configured') {
        setImportError('Supplier integration is not configured.')
      } else {
        setImportError('Product import failed. Try again later.')
      }
      setImportStatus('idle')
    }
  }

  if (adminLoading) {
    return (
      <div className="admin-catalog page-shell">
        <p role="status">{t('common.checking')}</p>
      </div>
    )
  }

  if (!admin || !hasAdminPermission('suppliers:write')) {
    return (
      <div className="admin-catalog page-shell">
        <SEO title={`${t('supplier.title')} | JOJO HUB`} robots="noindex,nofollow" />
        <section className="admin-state-card" aria-labelledby="admin-denied-title">
          <X size={28} aria-hidden="true" />
          <h1 id="admin-denied-title">Administrator access required</h1>
          <p>Supplier product import requires the server-issued <code>suppliers:write</code> permission.</p>
        </section>
      </div>
    )
  }

  return (
    <div className="admin-catalog page-shell">
      <SEO title={`${t('supplier.title')} | JOJO HUB`} robots="noindex,nofollow" />
      <header className="admin-catalog-header">
        <div>
          <p className="admin-eyebrow">JOJO HUB ADMIN</p>
          <h1>{t('supplier.title')}</h1>
          <p>{t('supplier.subtitle')}</p>
        </div>
        <button
          className="btn btn-secondary"
          type="button"
          onClick={() => window.location.href = '/admin/catalog'}
          disabled={status === 'loading'}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {t('supplier.backToCatalog')}
        </button>
      </header>

      <section className="supplier-import-section">
        <div className="supplier-search-card">
          <h2>{t('supplier.feedSearch')}</h2>
          <p className="supplier-feed-notice">{t('supplier.feedBasedNotice')}</p>
          <div className="supplier-search-row">
            <input
              ref={searchInputRef}
              className="input supplier-search-input"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('supplier.placeholder')}
              disabled={status === 'loading'}
            />
            <button
              className="btn btn-primary"
              type="button"
              onClick={handleSearch}
              disabled={status === 'loading' || !search.trim()}
            >
              {status === 'loading' ? <Loader2 size={16} aria-hidden="true" /> : <Search size={16} aria-hidden="true" />}
              {status === 'loading' ? t('supplier.searching') : t('supplier.search')}
            </button>
          </div>
          {status === 'error' && (
            <section className="admin-state-card" role="alert">
              <X size={16} aria-hidden="true" />
              <p>{error}</p>
              <button className="btn btn-secondary" type="button" onClick={() => setStatus('idle')}>
                {t('supplier.dismiss')}
              </button>
            </section>
          )}
          {status === 'ready' && searchResults.length === 0 && (
            <p className="admin-empty-result">{t('supplier.noResults')}</p>
          )}
          {status === 'ready' && searchResults.length > 0 && (
            <ul className="supplier-result-list" role="list">
              {searchResults.map((product) => (
                <li key={product.supplierProductId} className="supplier-result-item">
                  <div className="supplier-result-info">
                    <h3>{product.supplierName || 'Unnamed product'}</h3>
                    <p>
                      {product.supplierPrice != null &&
                        product.supplierCurrency &&
                        `${product.supplierCurrency} ${product.supplierPrice}`}
                    </p>
                    <p className="supplier-result-id">{product.supplierProductId}</p>
                  </div>
                  <button
                    className="btn btn-secondary"
                    type="button"
                    onClick={() => handleViewDetails(product.supplierProductId)}
                  >
                    <FolderPlus size={16} aria-hidden="true" />
                    {t('supplier.reviewImport')}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {selectedProduct && (
          <div className="supplier-detail-card">
            <div className="supplier-detail-header">
              <h2>{t('supplier.reviewProduct')}</h2>
              <button className="btn btn-outline" type="button" onClick={() => setSelectedProduct(null)}>
                <X size={16} aria-hidden="true" />
                {t('supplier.close')}
              </button>
            </div>
            <dl className="supplier-detail-meta">
              <div>
                <dt>{t('supplier.supplierProductId')}</dt>
                <dd>{selectedProduct.supplierProductId}</dd>
              </div>
              <div>
                <dt>{t('supplier.supplier')}</dt>
                <dd>AliExpress Open Platform</dd>
              </div>
              <div>
                <dt>{t('supplier.price')}</dt>
                <dd>
                  {selectedProduct.supplierPrice != null && selectedProduct.supplierCurrency
                    ? `${selectedProduct.supplierCurrency} ${selectedProduct.supplierPrice}`
                    : t('supplier.notAvailable')}
                </dd>
              </div>
              <div>
                <dt>{t('supplier.stock')}</dt>
                <dd>
                  {Number.isSafeInteger(selectedProduct.supplierStock)
                    ? selectedProduct.supplierStock
                    : t('supplier.notAvailable')}
                </dd>
              </div>
              <div>
                <dt>{t('supplier.category')}</dt>
                <dd>{selectedProduct.supplierCategory || 'Not specified'}</dd>
              </div>
              <div>
                <dt>{t('supplier.brand')}</dt>
                <dd>{selectedProduct.supplierBrand || 'Not specified'}</dd>
              </div>
              <div>
                <dt>{t('supplier.shipping')}</dt>
                <dd>{selectedProduct.supplierShippingInfo || 'Not specified'}</dd>
              </div>
              <div>
                <dt>{t('supplier.images')}</dt>
                <dd>
                  {Array.isArray(selectedProduct.supplierImages) && selectedProduct.supplierImages.length > 0
                    ? t('supplier.imagesCount', { count: selectedProduct.supplierImages.length })
                    : 'No images'}
                </dd>
              </div>
              <div>
                <dt>{t('supplier.variants')}</dt>
                <dd>
                  {Array.isArray(selectedProduct.supplierVariants) && selectedProduct.supplierVariants.length > 0
                    ? t('supplier.variantsCount', { count: selectedProduct.supplierVariants.length })
                    : 'No variants'}
                </dd>
              </div>
            </dl>

            <p className="supplier-import-notice">
              <Truck size={14} aria-hidden="true" />
              {t('supplier.importNotice')}
            </p>

            <div className="supplier-import-form">
              <h3>{t('supplier.draftDetails')}</h3>
              <label htmlFor="jojo-hub-id">{t('supplier.jojoHubId')}</label>
              <input
                id="jojo-hub-id"
                className="input"
                type="text"
                value={jojoHubId}
                onChange={(event) => setJojoHubId(event.target.value)}
                placeholder="e.g. rose-gold-pendant-01"
                disabled={importStatus === 'loading'}
              />
              <p className="field-hint">{t('supplier.idHint')}</p>

              <label htmlFor="draft-name">{t('supplier.draftName')}</label>
              <input
                id="draft-name"
                className="input"
                type="text"
                value={productInput.name || ''}
                onChange={(event) =>
                  setProductInput({ ...productInput, name: event.target.value })
                }
                placeholder="Enter JOJO HUB product name"
                disabled={importStatus === 'loading'}
              />

              <label htmlFor="draft-description">{t('supplier.draftDescription')}</label>
              <textarea
                id="draft-description"
                className="textarea"
                value={productInput.description || ''}
                onChange={(event) =>
                  setProductInput({ ...productInput, description: event.target.value })
                }
                placeholder="Enter JOJO HUB product description"
                rows={4}
                disabled={importStatus === 'loading'}
              />

              <label htmlFor="draft-category">{t('supplier.draftCategory')}</label>
              <input
                id="draft-category"
                className="input"
                type="text"
                value={productInput.category || ''}
                onChange={(event) =>
                  setProductInput({ ...productInput, category: event.target.value })
                }
                placeholder="Enter JOJO HUB category"
                disabled={importStatus === 'loading'}
              />

              <button
                className="btn btn-primary"
                type="button"
                onClick={handleImport}
                disabled={importStatus === 'loading' || !jojoHubId.trim() || !ID_PATTERN.test(jojoHubId.trim())}
              >
                {importStatus === 'loading' ? (
                  <>
                    <Loader2 size={16} aria-hidden="true" />
                    {t('supplier.importing')}
                  </>
                ) : importStatus === 'success' ? (
                  <>
                    <CheckCircle2 size={16} aria-hidden="true" />
                    {t('supplier.imported')}
                  </>
                ) : (
                  <>
                    <Plus size={16} aria-hidden="true" />
                    {t('supplier.importDraft')}
                  </>
                )}
              </button>
              {importStatus === 'success' && (
                <p className="import-success">
                  <CheckCircle2 size={16} aria-hidden="true" />
                  {t('supplier.importedSuccess')}
                </p>
              )}
              {importError && (
                <section className="admin-state-card" role="alert">
                  <X size={16} aria-hidden="true" />
                  <p>{importError}</p>
                  <button className="btn btn-secondary" type="button" onClick={() => setImportError('')}>
                    {t('supplier.dismiss')}
                  </button>
                </section>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
