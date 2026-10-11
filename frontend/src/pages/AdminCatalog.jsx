import { useEffect, useMemo, useState } from 'react'
import { LockKeyhole, PackageSearch, RefreshCw } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { listCatalogRecords } from '../services/catalogAdminService'
import SEO from '../components/seo/SEO'
import './AdminCatalog.css'

function formatPrice(kobo) {
  if (!Number.isSafeInteger(kobo)) return 'No verified price'
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(kobo / 100)
}

export default function AdminCatalog() {
  const { isAuthenticated, loading: authLoading, catalogAdmin, claimsLoading } = useAuth()
  const [records, setRecords] = useState([])
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')

  function showLoadError(cause) {
    setStatus('error')
    const code = typeof cause?.code === 'string' ? cause.code : ''
    setError(code === 'permission-denied' || code.endsWith('/permission-denied')
      ? 'The catalog service denied this request. Confirm this account still has the server-issued catalogAdmin claim and that the Functions integration is available.'
      : code === 'catalog/not-configured'
        ? 'Firebase is not configured. Catalog records cannot be loaded.'
        : 'Catalog records could not be loaded. Try again later.')
  }

  function applyRecords(next) {
    setRecords(next)
    setSelectedId((selected) => next.some((record) => record.id === selected) ? selected : next[0]?.id || '')
    setStatus('ready')
  }

  async function loadRecords() {
    setStatus('loading')
    setError('')
    try {
      applyRecords(await listCatalogRecords())
    } catch (cause) {
      showLoadError(cause)
    }
  }

  useEffect(() => {
    if (!isAuthenticated || !catalogAdmin || claimsLoading) return undefined
    let active = true
    Promise.resolve().then(() => listCatalogRecords()).then((next) => {
      if (active) applyRecords(next)
    }).catch((cause) => {
      if (active) showLoadError(cause)
    })
    return () => { active = false }
  }, [isAuthenticated, catalogAdmin, claimsLoading])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return records
    return records.filter((record) => [record.name, record.slug, record.category, record.sku]
      .some((field) => typeof field === 'string' && field.toLowerCase().includes(term)))
  }, [records, search])
  const selected = filtered.find((record) => record.id === selectedId) || filtered[0]

  if (authLoading || claimsLoading) {
    return <main className="admin-catalog page-shell"><p role="status">Checking administrator access…</p></main>
  }

  if (!isAuthenticated || !catalogAdmin) {
    return <main className="admin-catalog page-shell">
      <SEO title="Catalog Administration | JOJO HUB" robots="noindex,nofollow" />
      <section className="admin-state-card" aria-labelledby="admin-denied-title">
        <LockKeyhole size={28} aria-hidden="true" />
        <h1 id="admin-denied-title">Administrator access required</h1>
        <p>This area requires the server-issued <code>catalogAdmin</code> Firebase custom claim. Account email and browser form values do not grant access. Claims are managed by an authorized local operator.</p>
      </section>
    </main>
  }

  return <main className="admin-catalog page-shell">
    <SEO title="Catalog Administration | JOJO HUB" robots="noindex,nofollow" />
    <header className="admin-catalog-header">
      <div><p className="admin-eyebrow">JOJO HUB ADMIN</p><h1>Product catalog</h1><p>Review production catalog records and publication data.</p></div>
      <button className="btn btn-secondary" type="button" onClick={loadRecords} disabled={status === 'loading'}>
        <RefreshCw size={16} aria-hidden="true" /> Refresh
      </button>
    </header>

    <aside className="admin-write-notice" role="note">
      <LockKeyhole size={18} aria-hidden="true" />
      <p>Catalog editing, creation, publication, and archiving remain disabled until Functions and Firestore emulator checks pass and the admin actions are integrated. Firestore rules deny direct product writes. No image upload is configured; records can only reference a safe local asset path or HTTPS image URL.</p>
    </aside>

    <label className="admin-search-label" htmlFor="catalog-search">Search products</label>
    <input id="catalog-search" className="input admin-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, slug, category or SKU" />

    {status === 'loading' && <p role="status">Loading catalog records…</p>}
    {status === 'error' && <section className="admin-state-card" role="alert"><PackageSearch size={26} aria-hidden="true" /><p>{error}</p><button className="btn btn-secondary" type="button" onClick={loadRecords}>Try again</button></section>}
    {status === 'ready' && records.length === 0 && <section className="admin-state-card"><PackageSearch size={26} aria-hidden="true" /><h2>No catalog records</h2><p>There are no production records to manage. Development sample products are not copied into Firestore.</p></section>}
    {status === 'ready' && records.length > 0 && filtered.length === 0 && <p className="admin-empty-result">No products match this search.</p>}

    {status === 'ready' && filtered.length > 0 && <div className="admin-catalog-grid">
      <section className="admin-record-list" aria-label="Catalog records">
        <h2>Records <span>({filtered.length})</span></h2>
        {filtered.map((record) => <button className={`admin-record${selected?.id === record.id ? ' is-selected' : ''}`} type="button" key={record.id} onClick={() => setSelectedId(record.id)}>
          <span className="admin-record-name">{record.name || 'Unnamed product'}</span><span>{record.category || 'No category'} · {record.status || 'unknown status'}</span>
        </button>)}
      </section>
      {selected && <section className="admin-record-detail" aria-labelledby="admin-record-heading">
        <h2 id="admin-record-heading">{selected.name || 'Unnamed product'}</h2>
        <dl>
          <div><dt>Product ID</dt><dd>{selected.id}</dd></div><div><dt>Slug</dt><dd>{selected.slug || '—'}</dd></div>
          <div><dt>Category</dt><dd>{selected.category || '—'}{selected.subcategory ? ` / ${selected.subcategory}` : ''}</dd></div>
          <div><dt>Status</dt><dd>{selected.status || 'unknown'}</dd></div><div><dt>Base price</dt><dd>{formatPrice(selected.priceKobo)} {selected.priceVerification?.status === 'verified' ? '(verified)' : '(unverified)'}</dd></div>
          <div><dt>Availability</dt><dd>{selected.availability?.status || 'unverified'}</dd></div><div><dt>Stock tracking</dt><dd>{selected.inventory?.trackingMode || 'unknown'}{Number.isSafeInteger(selected.inventory?.quantity) ? ` · ${selected.inventory.quantity} units` : ''}</dd></div>
          <div><dt>SKU</dt><dd>{selected.sku || '—'}</dd></div><div><dt>Variants</dt><dd>{Array.isArray(selected.variants) ? selected.variants.length : 0}</dd></div>
        </dl>
        <p className="admin-record-description">{selected.description || 'No description.'}</p>
        {Array.isArray(selected.images) && selected.images.length > 0 && <ul className="admin-image-list">{selected.images.map((image, index) => <li key={`${image.url}-${index}`}><span>{image.url}</span><span>{image.altText || 'Missing alt text'}</span></li>)}</ul>}
      </section>}
    </div>}
  </main>
}
