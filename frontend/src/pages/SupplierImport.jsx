import { useEffect, useRef, useState } from 'react'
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
import { getAliExpressConfig, initiateAliExpressAuth } from '../services/adminService'
import {
  getSupplierProductDetails,
  importSupplierProduct,
  searchSupplierProducts,
} from '../services/supplierService'
import SEO from '../components/seo/SEO'

function toDraftVariants(product) {
  const supplierVariants = Array.isArray(product?.supplierVariants) ? product.supplierVariants : []
  const options = supplierVariants.map((variant, index) => {
    const labelSource = variant.supplierSku || variant.supplierVariantId || 'Option'
    return {
      id: `aliexpress-option-${index + 1}`,
      label: `${labelSource.slice(0, 90)} (${index + 1})`,
      ...(variant.supplierSku ? { sku: variant.supplierSku } : {}),
      status: variant.supplierStatus === 'inactive' ? 'inactive' : 'active',
      stockTrackingMode: 'untracked',
      stockQuantity: null,
    }
  })

  return options.length > 0
    ? [{
        id: 'aliexpress-variants',
        name: 'Supplier option',
        required: true,
        options,
        status: 'active',
      }]
    : []
}

export default function SupplierImport() {
  const { t } = useTranslation()
  const { admin, adminLoading, hasAdminPermission } = useAuth()
  const canReadSuppliers = Boolean(admin && hasAdminPermission('suppliers:read'))
  const canWriteSuppliers = Boolean(admin && hasAdminPermission('suppliers:write'))
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [selectedProduct, setSelectedProduct] = useState(null)
  const [productInput, setProductInput] = useState({})
  const [importStatus, setImportStatus] = useState('idle')
  const [importError, setImportError] = useState('')
  const [importedProductId, setImportedProductId] = useState('')
  const [connection, setConnection] = useState(null)
  const [connectionStatus, setConnectionStatus] = useState('loading')
  const [connectionError, setConnectionError] = useState('')
  const [connectStatus, setConnectStatus] = useState('idle')
  const searchInputRef = useRef(null)

  useEffect(() => {
    if (adminLoading || !canReadSuppliers || !canWriteSuppliers) return undefined
    let active = true
    getAliExpressConfig()
      .then((response) => {
        const data = response?.data
        if (!data || typeof data.appConfigured !== 'boolean') {
          throw new Error(t('supplier.connectionFailed'))
        }
        if (active) {
          setConnection(data)
          setConnectionStatus('ready')
        }
      })
      .catch((cause) => {
        if (active) {
          setConnectionError(cause?.message || t('supplier.connectionFailed'))
          setConnectionStatus('error')
        }
      })
    return () => { active = false }
  }, [adminLoading, canReadSuppliers, canWriteSuppliers, t])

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
      showError(cause?.message || t('supplier.error'))
    }
  }

  async function handleViewDetails(supplierProductId) {
    setStatus('loading')
    setError('')
    try {
      const result = await getSupplierProductDetails({ supplierProductId })
      const product = result.product || result
      const supplierImages = Array.isArray(product.supplierImages) ? product.supplierImages : []
      setSelectedProduct(product)
      setProductInput({
        name: product.supplierName || '',
        slug: '',
        description: product.supplierDescription || '',
        category: product.supplierCategory || '',
        images: supplierImages,
        variants: toDraftVariants(product),
        inventory: { trackingMode: 'untracked', quantity: null },
      })
      setImportedProductId('')
      setImportError('')
      setStatus('ready')
    } catch (cause) {
      showError(cause?.message || t('supplier.error'))
    }
  }

  async function handleConnect() {
    setConnectStatus('loading')
    setConnectionError('')
    try {
      const response = await initiateAliExpressAuth()
      const authUrl = response?.data?.authUrl
      if (typeof authUrl !== 'string') {
        throw new Error(t('supplier.connectionFailed'))
      }
      const destination = new URL(authUrl)
      if (destination.protocol !== 'https:') {
        throw new Error(t('supplier.connectionFailed'))
      }
      window.location.assign(destination.toString())
    } catch (cause) {
      setConnectionError(cause?.message || t('supplier.connectionFailed'))
      setConnectStatus('idle')
    }
  }

  async function handleImport() {
    setImportStatus('loading')
    setImportError('')
    try {
      const result = await importSupplierProduct({
        supplierProductId: selectedProduct.supplierProductId,
        product: {
          name: productInput.name,
          slug: productInput.slug || undefined,
          description: productInput.description,
          category: productInput.category,
          images: productInput.images,
          variants: productInput.variants,
          inventory: productInput.inventory,
        },
      })
      setImportedProductId(result.id || '')
      setImportStatus('success')
    } catch (cause) {
      const code = typeof cause?.code === 'string' ? cause.code : ''
      if (code === 'SUPPLIER_PRODUCT_ALREADY_IMPORTED') {
        setImportError(t('supplier.alreadyImported'))
      } else if (code === 'permission-denied' || code.endsWith('/permission-denied')) {
        setImportError(cause?.message || t('supplier.importFailed'))
      } else {
        setImportError(cause?.message || t('supplier.importFailed'))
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

  if (!admin || !canReadSuppliers || !canWriteSuppliers) {
    return (
      <div className="admin-catalog page-shell">
        <SEO title={`${t('supplier.title')} | JOJO HUB`} robots="noindex,nofollow" />
        <section className="admin-state-card" aria-labelledby="admin-denied-title">
          <X size={28} aria-hidden="true" />
          <h1 id="admin-denied-title">Administrator access required</h1>
          <p>Supplier product import requires the server-issued <code>suppliers:read</code> and <code>suppliers:write</code> permissions.</p>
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

      <section className="supplier-connection-card" aria-labelledby="supplier-connection-title">
        <h2 id="supplier-connection-title">{t('supplier.connectionTitle')}</h2>
        {connectionStatus === 'loading' && <p role="status">{t('supplier.connectionLoading')}</p>}
        {connectionStatus === 'error' && <p role="alert">{connectionError}</p>}
        {connectionStatus === 'ready' && !connection?.appConfigured && (
          <p role="alert">{t('supplier.connectionMissing')}</p>
        )}
        {connectionStatus === 'ready' && connection?.appConfigured && (
          <p role="status">
            {connection.connected ? t('supplier.connectionConnected') : t('supplier.connectionDisconnected')}
          </p>
        )}
        {connectionStatus === 'ready' && connection?.appConfigured && (
          <button
            className="btn btn-secondary"
            type="button"
            onClick={handleConnect}
            disabled={connectStatus === 'loading'}
          >
            {connectStatus === 'loading'
              ? <><Loader2 size={16} aria-hidden="true" /> {t('supplier.connecting')}</>
              : connection.connected ? t('supplier.reconnect') : t('supplier.connect')}
          </button>
        )}
      </section>

      {connection?.connected && <section className="supplier-import-section">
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
              <p className="field-hint">{t('supplier.generatedIdNotice')}</p>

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

              <label htmlFor="draft-slug">{t('supplier.draftSlug')}</label>
              <input
                id="draft-slug"
                className="input"
                type="text"
                value={productInput.slug || ''}
                onChange={(event) =>
                  setProductInput({ ...productInput, slug: event.target.value })
                }
                placeholder={t('supplier.draftSlugPlaceholder')}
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
                disabled={importStatus === 'loading' || importStatus === 'success'}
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
                <div className="import-success">
                  <p><CheckCircle2 size={16} aria-hidden="true" /> {t('supplier.importedSuccess')}</p>
                  {importedProductId && <p>{t('supplier.importedProductId', { id: importedProductId })}</p>}
                </div>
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
      </section>}
    </div>
  )
}
