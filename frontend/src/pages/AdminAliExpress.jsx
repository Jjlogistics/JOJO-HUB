import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, LockKeyhole, Plus, RefreshCw, Search, ShoppingBag, Truck, X } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import {
  disconnectIntegration,
  getConnectionStatus,
  getProductDetails,
  importProduct,
  initiateAuthorization,
  queryFreight,
  refreshImportedProduct,
  refreshTokens,
  searchProducts,
  setIdTokenGetter,
} from '../services/aliExpressService'
import SEO from '../components/seo/SEO'
import './AdminAliExpress.css'

const OAUTH_STATE_STORAGE_KEY = 'jojo_aliexpress_oauth_state'

function formatPrice(amount, currency) {
  if (amount == null || !Number.isFinite(Number(amount))) return '—'
  const value = Number(amount)
  const code = typeof currency === 'string' && currency.trim() ? currency.trim() : ''
  return code ? `${code} ${value}` : String(value)
}

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString()
}

function toPrice(value) {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

function toStock(value) {
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null
}

function buildImportPayload(details, selectedSkuIds) {
  const skus = Array.isArray(details?.skus) ? details.skus : []
  const chosen = selectedSkuIds.length > 0
    ? skus.filter((sku) => selectedSkuIds.includes(sku.skuId))
    : skus
  const primary = chosen[0] || skus[0] || {}
  const productId = details?.productId ? String(details.productId) : ''
  const title = typeof details?.title === 'string' && details.title.trim()
    ? details.title.trim()
    : `AliExpress Product ${productId}`

  const supplierImages = (Array.isArray(details?.images) ? details.images : [])
    .filter((url) => typeof url === 'string' && /^https:\/\//i.test(url))
    .slice(0, 12)
    .map((url, index) => ({ url, altText: `${title} image ${index + 1}`.slice(0, 250) }))

  const supplierVariants = chosen
    .map((sku) => {
      const variant = { supplierStatus: 'active' }
      const variantId = sku?.skuId != null ? String(sku.skuId) : ''
      if (!variantId) return null
      variant.supplierVariantId = variantId.slice(0, 128)
      if (sku.skuName) variant.supplierSku = String(sku.skuName).slice(0, 100)
      const price = toPrice(sku.price)
      if (price != null) variant.supplierPrice = price
      const stock = toStock(sku.stock)
      if (stock != null) variant.supplierStock = stock
      if (sku.currency) variant.supplierCurrency = String(sku.currency).slice(0, 10)
      return variant
    })
    .filter(Boolean)

  const sourceUrl = productId ? `https://www.aliexpress.com/item/${productId}.html` : undefined

  return {
    name: title.slice(0, 200),
    description: typeof details?.description === 'string' ? details.description.slice(0, 5000) : '',
    supplierProductName: title.slice(0, 200),
    supplierCurrency: (details?.currency || primary.currency || 'USD').toString().slice(0, 10),
    supplierPrice: toPrice(primary.price),
    supplierStock: toStock(primary.stock),
    supplierCategory: typeof details?.category === 'string' && details.category.trim()
      ? details.category.trim().slice(0, 100)
      : undefined,
    supplierSourceUrl: sourceUrl,
    supplierUrl: sourceUrl,
    supplierImages,
    supplierVariants,
  }
}

export default function AdminAliExpress() {
  const { isAuthenticated, loading: authLoading, getFirebaseIdToken } = useAuth()
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const [connection, setConnection] = useState(null)
  const [view, setView] = useState('search')
  const [loading, setLoading] = useState(false)

  const [keyword, setKeyword] = useState('')
  const [countryCode, setCountryCode] = useState('NG')
  const [currency, setCurrency] = useState('USD')
  const [sortBy, setSortBy] = useState('default')
  const [page, setPage] = useState(1)
  const [searchResults, setSearchResults] = useState([])
  const [searchMeta, setSearchMeta] = useState(null)

  const [details, setDetails] = useState(null)
  const [selectedSkuIds, setSelectedSkuIds] = useState([])

  const [freightForm, setFreightForm] = useState({ destinationCountry: 'NG', quantity: '1', province: '', provinceCode: '', cityCode: '' })
  const [freight, setFreight] = useState(null)
  const [importResult, setImportResult] = useState(null)
  const [refreshMessage, setRefreshMessage] = useState('')

  useEffect(() => {
    if (getFirebaseIdToken) {
      setIdTokenGetter(() => getFirebaseIdToken())
    }
  }, [getFirebaseIdToken])

  const loadConnection = useCallback(async () => {
    setStatus('loading')
    setError('')
    try {
      setConnection(await getConnectionStatus())
      setStatus('ready')
    } catch (cause) {
      setStatus('error')
      setError(cause?.message || 'Unable to load AliExpress connection status.')
    }
  }, [])

  useEffect(() => {
    if (!isAuthenticated || authLoading) return
    Promise.resolve().then(() => loadConnection())
  }, [isAuthenticated, authLoading, loadConnection])

  function showError(cause) {
    setError(cause?.message || 'Request failed.')
  }

  async function authorize() {
    setError('')
    setLoading(true)
    try {
      const result = await initiateAuthorization()
      if (!result?.authorizationUrl) {
        throw new Error('No authorization URL was returned by the server.')
      }
      try {
        sessionStorage.setItem(OAUTH_STATE_STORAGE_KEY, result.state || '')
      } catch {
        // sessionStorage may be unavailable; the callback still validates state
        // server-side and will report a mismatch if it cannot be restored.
      }
      window.location.assign(result.authorizationUrl)
    } catch (cause) {
      showError(cause)
    } finally {
      setLoading(false)
    }
  }

  async function refresh() {
    setError('')
    setLoading(true)
    try {
      await refreshTokens()
      await loadConnection()
    } catch (cause) {
      showError(cause)
    } finally {
      setLoading(false)
    }
  }

  async function disconnect() {
    if (!window.confirm('Disconnect the AliExpress integration? Stored tokens will be cleared.')) return
    setError('')
    setLoading(true)
    try {
      await disconnectIntegration()
      setConnection(null)
      await loadConnection()
    } catch (cause) {
      showError(cause)
    } finally {
      setLoading(false)
    }
  }

  async function runSearch(nextPage = 1) {
    const term = keyword.trim()
    if (!term) {
      setError('Enter a keyword to search AliExpress.')
      return
    }
    setError('')
    setLoading(true)
    try {
      const params = { keyword: term, countryCode, currency, pageIndex: nextPage, pageSize: 20 }
      if (sortBy && sortBy !== 'default') params.sortBy = sortBy
      const result = await searchProducts(params)
      const items = Array.isArray(result) ? result : Array.isArray(result?.products) ? result.products : []
      setSearchResults(items)
      setSearchMeta({ page: nextPage, hasResults: items.length > 0 })
      setPage(nextPage)
    } catch (cause) {
      showError(cause)
    } finally {
      setLoading(false)
    }
  }

  async function openDetails(item) {
    const productId = item?.itemId || item?.productId || item?.id
    if (!productId) {
      setError('This result has no supplier product ID.')
      return
    }
    setError('')
    setLoading(true)
    setView('details')
    setFreight(null)
    setImportResult(null)
    setRefreshMessage('')
    setSelectedSkuIds([])
    try {
      const normalized = await getProductDetails({ productId, shipToCountry: countryCode, targetCurrency: currency })
      setDetails(normalized || null)
    } catch (cause) {
      setDetails(null)
      showError(cause)
    } finally {
      setLoading(false)
    }
  }

  function toggleSku(skuId) {
    setSelectedSkuIds((current) =>
      current.includes(skuId) ? current.filter((id) => id !== skuId) : [...current, skuId])
  }

  async function runFreight() {
    const productId = details?.productId
    if (!productId) {
      setError('No product is selected for a freight query.')
      return
    }
    const quantity = Number(freightForm.quantity)
    if (!Number.isSafeInteger(quantity) || quantity <= 0) {
      setError('Quantity must be a positive whole number.')
      return
    }
    setError('')
    setLoading(true)
    try {
      const params = {
        productId: String(productId),
        quantity,
        destinationCountry: freightForm.destinationCountry.trim().toUpperCase(),
      }
      if (freightForm.province.trim()) params.province = freightForm.province.trim()
      if (freightForm.provinceCode.trim()) params.provinceCode = freightForm.provinceCode.trim()
      if (freightForm.cityCode.trim()) params.cityCode = freightForm.cityCode.trim()
      if (selectedSkuIds.length === 1) params.skuId = selectedSkuIds[0]
      if (currency) params.currency = currency
      setFreight(await queryFreight(params))
    } catch (cause) {
      showError(cause)
    } finally {
      setLoading(false)
    }
  }

  async function runImport() {
    const productId = details?.productId
    if (!productId) {
      setError('No product is selected to import.')
      return
    }
    setError('')
    setLoading(true)
    try {
      const productData = buildImportPayload(details, selectedSkuIds)
      const result = await importProduct({ supplierProductId: String(productId), productData })
      setImportResult(result)
    } catch (cause) {
      showError(cause)
    } finally {
      setLoading(false)
    }
  }

  async function runRefreshSupplier() {
    const productId = details?.productId
    if (!productId) {
      setError('No product is selected to refresh.')
      return
    }
    setError('')
    setRefreshMessage('')
    setLoading(true)
    try {
      await refreshImportedProduct({
        supplierProductId: String(productId),
        shipToCountry: countryCode,
        targetCurrency: currency,
      })
      setRefreshMessage('Supplier information refreshed. Selling price and publication status were not changed.')
    } catch (cause) {
      showError(cause)
    } finally {
      setLoading(false)
    }
  }

  const isConnected = connection?.status === 'connected'

  if (authLoading) {
    return <main className="admin-ali-express page-shell"><p role="status">Checking administrator access…</p></main>
  }

  if (!isAuthenticated) {
    return (
      <main className="admin-ali-express page-shell">
        <SEO title="AliExpress Integration | JOJO HUB" robots="noindex,nofollow" />
        <section className="admin-state-card" aria-labelledby="admin-ali-denied-title">
          <LockKeyhole size={28} aria-hidden="true" />
          <h1 id="admin-ali-denied-title">Sign in required</h1>
          <p>Sign in with an administrator account to manage the AliExpress integration.</p>
        </section>
      </main>
    )
  }

  const skus = Array.isArray(details?.skus) ? details.skus : []
  const shippingOptions = Array.isArray(freight?.shippingOptions) ? freight.shippingOptions : []

  return (
    <main className="admin-ali-express page-shell">
      <SEO title="AliExpress Integration | JOJO HUB" robots="noindex,nofollow" />
      <header className="admin-header">
        <div>
          <p className="admin-eyebrow">JOJO HUB ADMIN · ALIEXPRESS</p>
          <h1>AliExpress dropshipping integration</h1>
          <p>Connect the central supplier account, search products, check freight, and import draft products. No supplier purchases or payments are ever made by this integration.</p>
        </div>
        <button className="btn btn-secondary" type="button" onClick={loadConnection} disabled={status === 'loading'}>
          <RefreshCw size={16} aria-hidden="true" /> Refresh status
        </button>
      </header>

      {error && (
        <section className="admin-state-card admin-alert" role="alert">
          <LockKeyhole size={24} aria-hidden="true" />
          <p>{error}</p>
          <button className="btn btn-secondary" type="button" onClick={() => setError('')}>Dismiss</button>
        </section>
      )}

      <section className="admin-connection">
        <h2>Connection</h2>
        <div className="admin-connection-row">
          <div className={`admin-badge ${isConnected ? 'admin-badge-connected' : 'admin-badge-disconnected'}`}>
            {isConnected ? 'Connected' : connection?.status ? connection.status : 'Disconnected'}
          </div>
          {!isConnected && (
            <button className="btn btn-primary" type="button" onClick={authorize} disabled={loading}>
              <ShoppingBag size={16} aria-hidden="true" /> Connect to AliExpress
            </button>
          )}
          {isConnected && (
            <div className="admin-actions">
              <button className="btn btn-secondary" type="button" onClick={refresh} disabled={loading}>
                <RefreshCw size={16} aria-hidden="true" /> Refresh tokens
              </button>
              <button className="btn btn-danger" type="button" onClick={disconnect} disabled={loading}>
                <X size={16} aria-hidden="true" /> Disconnect
              </button>
            </div>
          )}
        </div>
        {connection && (
          <dl className="admin-connection-meta">
            <div><dt>Provider</dt><dd>{connection.provider || '—'}</dd></div>
            <div><dt>Status</dt><dd>{connection.status || '—'}</dd></div>
            <div><dt>Account</dt><dd>{connection.aliexpressAccountId || '—'}</dd></div>
            <div><dt>Access token expires</dt><dd>{formatDate(connection.accessTokenExpiresAt)}</dd></div>
            <div><dt>Refresh token expires</dt><dd>{formatDate(connection.refreshTokenExpiresAt)}</dd></div>
            <div><dt>Last successful connection</dt><dd>{formatDate(connection.lastSuccessfulConnectionAt)}</dd></div>
            {connection.lastError && <div><dt>Last error</dt><dd>{connection.lastError}</dd></div>}
          </dl>
        )}
        {status === 'loading' && <p role="status">Loading connection status…</p>}
      </section>

      <section className="admin-product-search">
        <h2>Product search</h2>
        <div className="admin-search-bar">
          <label htmlFor="ali-search">Search keywords</label>
          <input id="ali-search" className="input" type="search" value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') runSearch(1) }}
            placeholder="e.g. wireless earbuds" />
          <label htmlFor="ali-country">Destination</label>
          <input id="ali-country" className="input admin-search-input--small" type="text" maxLength={2}
            value={countryCode} onChange={(event) => setCountryCode(event.target.value.toUpperCase())} />
          <label htmlFor="ali-currency">Currency</label>
          <input id="ali-currency" className="input admin-search-input--small" type="text" maxLength={3}
            value={currency} onChange={(event) => setCurrency(event.target.value.toUpperCase())} />
          <label htmlFor="ali-sort">Sort</label>
          <select id="ali-sort" className="input admin-search-input--small" value={sortBy}
            onChange={(event) => setSortBy(event.target.value)}>
            <option value="default">Default</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
            <option value="orders_desc">Most orders</option>
          </select>
          <button className="btn btn-primary" type="button" onClick={() => runSearch(1)} disabled={loading || !keyword.trim()}>
            <Search size={16} aria-hidden="true" /> Search
          </button>
        </div>

        {loading && <p role="status">Searching AliExpress…</p>}

        {!loading && searchMeta && searchResults.length === 0 && (
          <div className="admin-state-card">
            <ShoppingBag size={24} aria-hidden="true" />
            <p>No products matched “{keyword}”. Try a different keyword or destination.</p>
          </div>
        )}

        {searchResults.length > 0 && (
          <div className="admin-results">
            {searchResults.map((product) => {
              const id = product.itemId || product.productId || product.id
              return (
                <button className="admin-result-row" type="button" key={id}
                  onClick={() => openDetails(product)}>
                  <div className="admin-result-thumb">
                    {product.itemMainPic ? <img src={product.itemMainPic} alt="" loading="lazy" /> : <ShoppingBag size={20} aria-hidden="true" />}
                  </div>
                  <div className="admin-result-info">
                    <div className="admin-result-title">{product.title || 'Untitled product'}</div>
                    <div className="admin-result-meta">
                      #{id} · {formatPrice(product.targetSalePrice ?? product.salePrice, product.currency)}
                      {product.orders != null ? ` · ${product.orders} orders` : ''}
                      {product.evaluateRate != null ? ` · ★ ${product.evaluateRate}` : ''}
                    </div>
                  </div>
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              )
            })}
            <div className="admin-pagination">
              <button className="btn btn-secondary" type="button" onClick={() => runSearch(page - 1)} disabled={loading || page <= 1}>
                Previous
              </button>
              <span>Page {page}</span>
              <button className="btn btn-secondary" type="button" onClick={() => runSearch(page + 1)} disabled={loading || !searchMeta?.hasResults}>
                Next
              </button>
            </div>
          </div>
        )}
      </section>

      {view === 'details' && (
        <section className="admin-product-details">
          <header className="admin-details-header">
            <button className="btn btn-secondary admin-back" type="button" onClick={() => { setView('search'); setDetails(null); setFreight(null); setImportResult(null) }}>
              <ArrowRight size={14} className="flip" aria-hidden="true" /> Back to search
            </button>
            <div>
              <h2>Product details</h2>
              <p>{details?.title || (loading ? 'Loading product details…' : 'Product details unavailable')}</p>
            </div>
          </header>

          {details && (
            <>
              <div className="admin-details-grid">
                <div className="admin-detail-card">
                  <h3>Supplier info</h3>
                  <dl>
                    <div><dt>Product ID</dt><dd>{details.productId || '—'}</dd></div>
                    <div><dt>Category</dt><dd>{details.category || '—'}</dd></div>
                    <div><dt>Store</dt><dd>{details.store || '—'}</dd></div>
                    <div><dt>Currency</dt><dd>{details.currency || '—'}</dd></div>
                    <div><dt>Total stock</dt><dd>{details.stock ?? '—'}</dd></div>
                  </dl>
                  {details.description && <p className="admin-detail-description">{details.description.slice(0, 600)}</p>}
                </div>
                <div className="admin-detail-card">
                  <h3>Actions</h3>
                  <div className="admin-actions">
                    <button className="btn btn-secondary" type="button" onClick={runFreight} disabled={loading}>
                      <Truck size={16} aria-hidden="true" /> Query freight
                    </button>
                    <button className="btn btn-primary" type="button" onClick={runImport} disabled={loading || !isConnected}>
                      <Plus size={16} aria-hidden="true" /> Import as draft
                    </button>
                    {importResult && (
                      <button className="btn btn-secondary" type="button" onClick={runRefreshSupplier} disabled={loading || !isConnected}>
                        <RefreshCw size={16} aria-hidden="true" /> Refresh supplier info
                      </button>
                    )}
                  </div>
                  <p className="admin-hint">Importing creates a draft product. It is never published automatically and no supplier order is placed.</p>
                  {refreshMessage && <p className="admin-hint" role="status">{refreshMessage}</p>}
                </div>
              </div>

              {Array.isArray(details.images) && details.images.length > 0 && (
                <div className="admin-detail-images">
                  {details.images.slice(0, 8).map((url, index) => (
                    <img key={`${url}-${index}`} src={url} alt={`${details.title || 'Product'} ${index + 1}`} loading="lazy" />
                  ))}
                </div>
              )}

              <div className="admin-detail-card admin-variants">
                <h3>Variants ({skus.length})</h3>
                {skus.length === 0 && <p className="admin-hint">No SKU variants were supplied for this product.</p>}
                {skus.length > 0 && (
                  <ul className="admin-variant-list">
                    {skus.map((sku) => {
                      const id = String(sku.skuId ?? '')
                      return (
                        <li key={id || sku.skuName} className="admin-variant-row">
                          <label>
                            <input type="checkbox" checked={selectedSkuIds.includes(id)} onChange={() => toggleSku(id)} />
                            <span>{sku.skuName || id || 'Variant'}</span>
                          </label>
                          <span className="admin-variant-meta">
                            {formatPrice(sku.price, sku.currency)} · stock {sku.stock ?? '—'}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                )}
                <p className="admin-hint">Select the variants to import. If none are selected, all variants are imported.</p>
              </div>

              <div className="admin-detail-card admin-freight-form">
                <h3>Freight lookup</h3>
                <div className="admin-search-bar">
                  <label htmlFor="freight-country">Country</label>
                  <input id="freight-country" className="input admin-search-input--small" maxLength={2}
                    value={freightForm.destinationCountry}
                    onChange={(event) => setFreightForm({ ...freightForm, destinationCountry: event.target.value.toUpperCase() })} />
                  <label htmlFor="freight-qty">Qty</label>
                  <input id="freight-qty" className="input admin-search-input--small" type="number" min="1"
                    value={freightForm.quantity}
                    onChange={(event) => setFreightForm({ ...freightForm, quantity: event.target.value })} />
                  <label htmlFor="freight-province">Province</label>
                  <input id="freight-province" className="input admin-search-input--small"
                    value={freightForm.province}
                    onChange={(event) => setFreightForm({ ...freightForm, province: event.target.value })} />
                  <label htmlFor="freight-province-code">Province code</label>
                  <input id="freight-province-code" className="input admin-search-input--small"
                    value={freightForm.provinceCode}
                    onChange={(event) => setFreightForm({ ...freightForm, provinceCode: event.target.value })} />
                  <label htmlFor="freight-city-code">City code</label>
                  <input id="freight-city-code" className="input admin-search-input--small"
                    value={freightForm.cityCode}
                    onChange={(event) => setFreightForm({ ...freightForm, cityCode: event.target.value })} />
                </div>
                {freight && (
                  <div className="admin-freight">
                    <h4>Shipping options</h4>
                    {shippingOptions.length === 0 && <p className="admin-hint">No shipping options were returned for this destination.</p>}
                    {shippingOptions.length > 0 && (
                      <dl className="admin-freight-meta">
                        {shippingOptions.map((option, index) => (
                          <div key={`${option.shippingCompany}-${index}`}>
                            <dt>{option.shippingCompany || 'Carrier'}</dt>
                            <dd>
                              {option.freeShipping ? 'Free shipping' : formatPrice(option.shippingFee, option.shippingFeeCurrency)}
                              {option.minDeliveryDays != null ? ` · ${option.minDeliveryDays}-${option.maxDeliveryDays ?? '?'} days` : ''}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                )}
              </div>

              {importResult && (
                <div className="admin-state-card" role="status">
                  <Plus size={24} aria-hidden="true" />
                  <h2>Import submitted</h2>
                  <p>Product {importResult.supplierProductId || details.productId} was imported as a draft. It is not published and no supplier order was placed.</p>
                  <Link className="btn btn-primary" to="/admin/products">
                    Review, price &amp; publish in Product Management
                  </Link>
                  <button className="btn btn-secondary" type="button" onClick={() => setImportResult(null)}>Dismiss</button>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </main>
  )
}