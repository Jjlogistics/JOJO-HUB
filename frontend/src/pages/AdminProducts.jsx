import { useCallback, useEffect, useMemo, useState } from 'react'
import { CheckCircle2, LockKeyhole, PackageSearch, RefreshCw, Save, ShieldCheck, Upload, XCircle } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import {
  listProducts,
  rejectProduct,
  setProductStatus,
  setIdTokenGetter,
  updateProduct,
  verifyProduct,
} from '../services/catalogProductsService'
import SEO from '../components/seo/SEO'
import './AdminAliExpress.css'
import './AdminProducts.css'

function toKoboFromNaira(value) {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return null
  const kobo = Math.round(parsed * 100)
  return Number.isSafeInteger(kobo) && kobo > 0 ? kobo : null
}

function formatKobo(kobo) {
  if (!Number.isSafeInteger(kobo) || kobo <= 0) return 'No verified price'
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(kobo / 100)
}

function supplierImagesOf(product) {
  const images = Array.isArray(product?.supplier?.supplierImages) ? product.supplier.supplierImages : []
  return images
    .filter((image) => image && typeof image.url === 'string' && /^https:\/\//i.test(image.url))
    .map((image) => ({ url: image.url, altText: image.altText || 'Supplier product image' }))
}

function buildAttestation({ actor, sourceRef }) {
  return {
    status: 'verified',
    sourceRef: sourceRef || 'admin-attestation',
    verificationMethod: 'admin-attestation-v1',
    verifiedBy: actor,
    verifiedAt: new Date().toISOString(),
  }
}

function buildEditorState(product, images) {
  return {
    productId: product.id,
    form: {
      priceNaira: Number.isSafeInteger(product.priceKobo) && product.priceKobo > 0
        ? String(product.priceKobo / 100)
        : '',
      category: product.category || product.supplier?.supplierCategory || '',
      categoryId: product.categoryId || '',
      description: product.description || product.supplier?.supplierDescription || '',
      stockQuantity: Number.isSafeInteger(product.inventory?.quantity) ? String(product.inventory.quantity) : '0',
    },
    images: images.map((image) => image.url),
  }
}

export default function AdminProducts() {
  const { isAuthenticated, loading: authLoading, catalogAdmin, claimsLoading, user, getFirebaseIdToken } = useAuth()
  const [records, setRecords] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [editor, setEditor] = useState({ productId: null, form: null, images: [] })

  useEffect(() => {
    if (getFirebaseIdToken) {
      setIdTokenGetter(() => getFirebaseIdToken())
    }
  }, [getFirebaseIdToken])

  const loadDrafts = useCallback(async () => {
    setStatus('loading')
    setError('')
    try {
      const { items } = await listProducts({ status: 'draft', page: 1, limit: 50 })
      setRecords(items)
      setSelectedId((current) => (items.some((item) => item.id === current) ? current : items[0]?.id || ''))
      setStatus('ready')
    } catch (cause) {
      setStatus('error')
      setError(cause?.code === 'permission-denied' || cause?.status === 403
        ? 'This account does not have the catalog administrator permission required to manage products.'
        : cause?.message || 'Draft products could not be loaded.')
    }
  }, [])

  useEffect(() => {
    if (!isAuthenticated || !catalogAdmin || claimsLoading) return
    Promise.resolve().then(loadDrafts)
  }, [isAuthenticated, catalogAdmin, claimsLoading, loadDrafts])

  const selected = useMemo(
    () => records.find((record) => record.id === selectedId) || null,
    [records, selectedId],
  )

  const availableImages = useMemo(() => (selected ? supplierImagesOf(selected) : []), [selected])

  // Adjust editor state during render when the selected product changes. This is
  // React's recommended pattern for derived form state and avoids an effect that
  // would cascade synchronous re-renders.
  if (selected && editor.productId !== selected.id) {
    setEditor(buildEditorState(selected, availableImages))
    setError('')
    setNotice('')
  } else if (!selected && editor.productId !== null) {
    setEditor({ productId: null, form: null, images: [] })
  }

  const form = selected && editor.productId === selected.id ? editor.form : null
  const imageSelection = selected && editor.productId === selected.id ? editor.images : []

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return records
    return records.filter((record) => [record.name, record.slug, record.category, record.sku]
      .some((field) => typeof field === 'string' && field.toLowerCase().includes(term)))
  }, [records, search])

  function toggleImage(url) {
    setEditor((current) => ({
      ...current,
      images: current.images.includes(url)
        ? current.images.filter((item) => item !== url)
        : [...current.images, url],
    }))
  }

  function updateField(field, value) {
    setEditor((current) => ({
      ...current,
      form: { ...current.form, [field]: value },
    }))
  }

  function actor() {
    return user?.email || user?.uid || 'catalog-admin'
  }

  async function saveDraft() {
    if (!selected || !form) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const priceKobo = toKoboFromNaira(form.priceNaira)
      const attestation = buildAttestation({
        actor: actor(),
        sourceRef: selected.supplier?.supplierSourceUrl || selected.slug || selected.id,
      })
      const images = imageSelection.map((url, index) => {
        const source = availableImages.find((image) => image.url === url)
        return { url, altText: source?.altText || 'Product image', order: index, primary: index === 0 }
      })
      const changes = {
        description: form.description || '',
        category: form.category || '',
        categoryId: form.categoryId || (form.category
          ? form.category.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
          : ''),
        inventory: { trackingMode: 'tracked', quantity: Number.parseInt(form.stockQuantity, 10) || 0 },
        images,
        availability: attestation,
      }
      if (priceKobo) {
        changes.priceKobo = priceKobo
        changes.priceVerification = attestation
      }
      await updateProduct(selected.id, changes)
      setNotice('Draft saved. Selling price, images, inventory and availability were stored privately.')
      await loadDrafts()
    } catch (cause) {
      setError(cause?.errors?.length ? cause.errors.join(' ') : cause?.message || 'The draft could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  async function verify() {
    if (!selected) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await verifyProduct(selected.id, { inspectionNotes: 'Verified against genuine supplier product data.' })
      setNotice('Product marked as verified.')
      await loadDrafts()
    } catch (cause) {
      setError(cause?.message || 'The product could not be verified.')
    } finally {
      setBusy(false)
    }
  }

  async function publish() {
    if (!selected) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await setProductStatus(selected.id, 'published')
      setNotice('Product published to the staging storefront.')
      await loadDrafts()
    } catch (cause) {
      setError(cause?.errors?.length
        ? `Cannot publish yet: ${cause.errors.join(' ')}`
        : cause?.message || 'The product could not be published.')
    } finally {
      setBusy(false)
    }
  }

  async function reject() {
    if (!selected) return
    const reason = window.prompt('Reason for rejecting this product:')
    if (!reason || !reason.trim()) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await rejectProduct(selected.id, { rejectionReason: reason.trim() })
      setNotice('Product rejected.')
      await loadDrafts()
    } catch (cause) {
      setError(cause?.message || 'The product could not be rejected.')
    } finally {
      setBusy(false)
    }
  }

  if (authLoading || claimsLoading) {
    return <main className="admin-products page-shell"><p role="status">Checking administrator access…</p></main>
  }

  if (!isAuthenticated || !catalogAdmin) {
    return (
      <main className="admin-products page-shell">
        <SEO title="Product Management | JOJO HUB" robots="noindex,nofollow" />
        <section className="admin-state-card" aria-labelledby="admin-products-denied">
          <LockKeyhole size={28} aria-hidden="true" />
          <h1 id="admin-products-denied">Administrator access required</h1>
          <p>This area requires the server-issued <code>catalogAdmin</code> claim. Imported AliExpress drafts are reviewed, priced and published here.</p>
        </section>
      </main>
    )
  }

  const missingPublishRequirements = []
  if (!form || !toKoboFromNaira(form.priceNaira)) missingPublishRequirements.push('a valid selling price')
  if (!imageSelection.length) missingPublishRequirements.push('at least one storefront image')
  if (!form?.category || !form?.categoryId) missingPublishRequirements.push('a category name and ID')
  if (selected?.verificationStatus !== 'verified') missingPublishRequirements.push('product verification')
  const canPublish = missingPublishRequirements.length === 0

  return (
    <main className="admin-products page-shell">
      <SEO title="Product Management | JOJO HUB" robots="noindex,nofollow" />
      <header className="admin-header">
        <div>
          <p className="admin-eyebrow">JOJO HUB ADMIN · PRODUCTS</p>
          <h1>Product management</h1>
          <p>Review imported supplier drafts, set the JOJO HUB selling price, verify, and publish to the staging storefront. Supplier cost stays private.</p>
        </div>
        <button className="btn btn-secondary" type="button" onClick={loadDrafts} disabled={status === 'loading'}>
          <RefreshCw size={16} aria-hidden="true" /> Refresh
        </button>
      </header>

      {error && (
        <section className="admin-state-card admin-alert" role="alert">
          <XCircle size={24} aria-hidden="true" />
          <p>{error}</p>
          <button className="btn btn-secondary" type="button" onClick={() => setError('')}>Dismiss</button>
        </section>
      )}
      {notice && (
        <section className="admin-state-card admin-notice" role="status">
          <CheckCircle2 size={24} aria-hidden="true" />
          <p>{notice}</p>
        </section>
      )}

      {status === 'loading' && <p role="status">Loading draft products…</p>}
      {status === 'error' && !error && <p role="alert">Draft products could not be loaded.</p>}
      {status === 'ready' && records.length === 0 && (
        <section className="admin-state-card">
          <PackageSearch size={26} aria-hidden="true" />
          <h2>No draft products</h2>
          <p>Import a genuine AliExpress product from the AliExpress dashboard to create a draft here.</p>
        </section>
      )}

      {status === 'ready' && records.length > 0 && (
        <div className="admin-catalog-grid">
          <section className="admin-record-list" aria-label="Draft products">
            <label className="admin-search-label" htmlFor="products-search">Search drafts</label>
            <input id="products-search" className="input admin-search" type="search" value={search}
              onChange={(event) => setSearch(event.target.value)} placeholder="Name, slug or category" />
            <h2>Drafts <span>({filtered.length})</span></h2>
            {filtered.length === 0 && <p className="admin-empty-result">No drafts match this search.</p>}
            {filtered.map((record) => (
              <button className={`admin-record${selected?.id === record.id ? ' is-selected' : ''}`} type="button"
                key={record.id} onClick={() => setSelectedId(record.id)}>
                <span className="admin-record-name">{record.name || 'Unnamed product'}</span>
                <span>{record.category || 'No category'} · {record.verificationStatus || 'unverified'}</span>
              </button>
            ))}
          </section>

          {selected && form && (
            <section className="admin-record-detail" aria-labelledby="admin-product-heading">
              <h2 id="admin-product-heading">{selected.name || 'Unnamed product'}</h2>
              <dl className="admin-detail-summary">
                <div><dt>Supplier</dt><dd>#{selected.supplier?.supplierProductId || '—'}</dd></div>
                <div><dt>Supplier price</dt><dd>{selected.supplier?.supplierCurrency || ''} {selected.supplier?.supplierPrice ?? '—'}</dd></div>
                <div><dt>Verification</dt><dd>{selected.verificationStatus || 'unverified'}</dd></div>
                <div><dt>Current price</dt><dd>{formatKobo(selected.priceKobo)}</dd></div>
              </dl>

              <div className="admin-form-grid">
                <label className="admin-field">
                  <span>Selling price (NGN)</span>
                  <input className="input" type="number" min="0" step="0.01" value={form.priceNaira}
                    onChange={(event) => updateField('priceNaira', event.target.value)} />
                </label>
                <label className="admin-field">
                  <span>Stock quantity</span>
                  <input className="input" type="number" min="0" step="1" value={form.stockQuantity}
                    onChange={(event) => updateField('stockQuantity', event.target.value)} />
                </label>
                <label className="admin-field">
                  <span>Category name</span>
                  <input className="input" type="text" value={form.category}
                    onChange={(event) => updateField('category', event.target.value)} />
                </label>
                <label className="admin-field">
                  <span>Category ID</span>
                  <input className="input" type="text" value={form.categoryId}
                    onChange={(event) => updateField('categoryId', event.target.value)} placeholder="e.g. electronics" />
                </label>
              </div>

              <label className="admin-field">
                <span>Description</span>
                <textarea className="input admin-textarea" rows={4} value={form.description}
                  onChange={(event) => updateField('description', event.target.value)} />
              </label>

              <div className="admin-image-picker">
                <h3>Storefront images</h3>
                {availableImages.length === 0 && (
                  <p className="admin-hint">No supplier images are available. A product needs at least one image before it can be published.</p>
                )}
                {availableImages.length > 0 && (
                  <ul className="admin-picker-list">
                    {availableImages.map((image) => (
                      <li key={image.url}>
                        <label>
                          <input type="checkbox" checked={imageSelection.includes(image.url)}
                            onChange={() => toggleImage(image.url)} />
                          <img src={image.url} alt="" loading="lazy" />
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="admin-actions admin-publish-actions">
                <button className="btn btn-secondary" type="button" onClick={saveDraft} disabled={busy}>
                  <Save size={16} aria-hidden="true" /> Save draft
                </button>
                <button className="btn btn-secondary" type="button" onClick={verify} disabled={busy || selected.verificationStatus === 'verified'}>
                  <ShieldCheck size={16} aria-hidden="true" /> Verify
                </button>
                <button className="btn btn-primary" type="button" onClick={publish} disabled={busy || !canPublish}>
                  <Upload size={16} aria-hidden="true" /> Publish
                </button>
                <button className="btn btn-danger" type="button" onClick={reject} disabled={busy}>
                  <XCircle size={16} aria-hidden="true" /> Reject
                </button>
              </div>
              {!canPublish && (
                <p className="admin-hint">
                  Publishing is disabled until this product has {missingPublishRequirements.join(', ')}.
                </p>
              )}
            </section>
          )}
        </div>
      )}
    </main>
  )
}