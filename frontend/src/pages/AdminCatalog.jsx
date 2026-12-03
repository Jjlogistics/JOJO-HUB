import { useEffect, useMemo, useState } from 'react'
import { LockKeyhole, PackageSearch, RefreshCw } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import {
  catalogDraftWritesEnabled,
  createCatalogDraft,
  getPublicationReadiness,
  listCatalogRecords,
  updateCatalogDraft,
} from '../services/catalogAdminService'
import SEO from '../components/seo/SEO'
import './AdminCatalog.css'

function formatPrice(kobo) {
  if (!Number.isSafeInteger(kobo)) return 'No verified price'
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(kobo / 100)
}

export default function AdminCatalog() {
  const { isAdminAuthenticated, adminLoading, hasAdminPermission } = useAuth()
  const canReadCatalog = isAdminAuthenticated && hasAdminPermission('products:read')
  const canWriteCatalog = isAdminAuthenticated && hasAdminPermission('products:write')
  const [records, setRecords] = useState([])
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const [draftId, setDraftId] = useState('')
  const [draftName, setDraftName] = useState('')
  const [draftSlug, setDraftSlug] = useState('')
  const [draftEditState, setDraftEditState] = useState({ id: '', fields: { name: '', slug: '', category: '', description: '' } })
  const [draftAction, setDraftAction] = useState('idle')
  const [draftError, setDraftError] = useState('')
  const [draftMessage, setDraftMessage] = useState('')

  function showLoadError(cause) {
    setStatus('error')
    const code = typeof cause?.code === 'string' ? cause.code : ''
    setError(code === 'permission-denied' || code.endsWith('/permission-denied') || code === 'CATALOG_ADMIN_REQUIRED'
        ? 'The catalog service denied this request. Confirm this administrator has the required catalog permission.'
        : 'Catalog records could not be loaded. Try again later.')
  }

  function applyRecords(next) {
    setRecords(next)
    setSelectedId((selected) => next.some((record) => record.id === selected) ? selected : next[0]?.id || '')
    setStatus('ready')
  }

  async function loadRecords() {
    if (!canReadCatalog) return
    setStatus('loading')
    setError('')
    try {
      applyRecords(await listCatalogRecords())
    } catch (cause) {
      showLoadError(cause)
    }
  }

  useEffect(() => {
    if (!canReadCatalog || adminLoading) return undefined
    let active = true
    Promise.resolve().then(() => listCatalogRecords()).then((next) => {
      if (active) applyRecords(next)
    }).catch((cause) => {
      if (active) showLoadError(cause)
    })
    return () => { active = false }
  }, [canReadCatalog, adminLoading])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return records
    return records.filter((record) => [record.name, record.slug, record.category, record.sku]
      .some((field) => typeof field === 'string' && field.toLowerCase().includes(term)))
  }, [records, search])
  const selected = filtered.find((record) => record.id === selectedId) || filtered[0]
  const selectedDraftFields = selected ? {
      name: selected.name || '',
      slug: selected.slug || '',
      category: selected.category || '',
      description: selected.description || '',
  } : { name: '', slug: '', category: '', description: '' }
  const draftEdit = draftEditState.id === selected?.id ? draftEditState.fields : selectedDraftFields

  function updateDraftField(field, value) {
    setDraftEditState((current) => ({
      id: selected.id,
      fields: { ...(current.id === selected.id ? current.fields : selectedDraftFields), [field]: value },
    }))
  }

  async function handleCreateDraft(event) {
    event.preventDefault()
    setDraftAction('saving')
    setDraftError('')
    setDraftMessage('')
    try {
      const result = await createCatalogDraft({
        id: draftId.trim(),
        name: draftName.trim(),
        slug: draftSlug.trim(),
      })
      setDraftId('')
      setDraftName('')
      setDraftSlug('')
      setSelectedId(result.id)
      setDraftMessage(`Draft ${result.id} created. It is not published or customer-visible.`)
      await loadRecords()
    } catch (cause) {
      setDraftError(cause?.code === 'CATALOG_ADMIN_REQUIRED'
        ? 'The server denied this operation. Confirm this administrator has product-write permission.'
        : cause?.code?.startsWith('INVALID_')
          ? cause.message
          : cause?.code?.includes('permission-denied')
        ? 'The server denied this operation. Confirm product-write permission.'
        : cause?.code?.includes('invalid-argument') && typeof cause.message === 'string'
          ? cause.message
          : cause?.code?.includes('already-exists')
            ? 'That product ID is already in use.'
            : 'The draft could not be created. Confirm the sandbox API is available and try again.')
    } finally {
      setDraftAction('idle')
    }
  }

  async function handleSaveDraft(event) {
    event.preventDefault()
    if (selected?.status !== 'draft') return
    setDraftAction('saving')
    setDraftError('')
    setDraftMessage('')
    try {
      await updateCatalogDraft({ id: selected.id, product: draftEdit })
      setDraftMessage(`Draft ${selected.id} saved. Verification and publication remain separate steps.`)
      await loadRecords()
    } catch (cause) {
      setDraftError(cause?.code === 'CATALOG_ADMIN_REQUIRED'
        ? 'The server denied this operation. Confirm this administrator has product-write permission.'
        : cause?.code?.startsWith('INVALID_')
          ? cause.message
          : cause?.code?.includes('permission-denied')
        ? 'The server denied this operation. Confirm product-write permission.'
        : cause?.code?.includes('invalid-argument') && typeof cause.message === 'string'
          ? cause.message
          : 'The draft could not be saved. Confirm the sandbox API is available and try again.')
    } finally {
      setDraftAction('idle')
    }
  }

  if (adminLoading) {
    return <div className="admin-catalog page-shell"><p role="status">Checking administrator access…</p></div>
  }

  if (!canReadCatalog) {
    return <div className="admin-catalog page-shell">
      <SEO title="Catalog Administration | JOJO HUB" robots="noindex,nofollow" />
      <section className="admin-state-card" aria-labelledby="admin-denied-title">
        <LockKeyhole size={28} aria-hidden="true" />
        <h1 id="admin-denied-title">Administrator access required</h1>
        <p>This area requires an authenticated administrator with a server-issued product catalog permission. Customer accounts and browser form values do not grant access.</p>
      </section>
    </div>
  }

  return <div className="admin-catalog page-shell">
    <SEO title="Catalog Administration | JOJO HUB" robots="noindex,nofollow" />
    <header className="admin-catalog-header">
      <div><p className="admin-eyebrow">JOJO HUB ADMIN</p><h1>Product catalog</h1><p>Review catalog records for the configured isolated project.</p></div>
      <button className="btn btn-secondary" type="button" onClick={loadRecords} disabled={status === 'loading'}>
        <RefreshCw size={16} aria-hidden="true" /> Refresh
      </button>
    </header>

    <aside className="admin-write-notice" role="note">
      <LockKeyhole size={18} aria-hidden="true" />
      <p>Catalog data and draft edits use the authenticated MongoDB API. Server-side JWT authentication and role-based permissions protect these operations. These controls do not publish products, archive products, or set verification evidence.</p>
    </aside>

    {catalogDraftWritesEnabled && canWriteCatalog && <section className="admin-draft-tools" aria-labelledby="admin-draft-tools-title">
      <h2 id="admin-draft-tools-title">MongoDB sandbox draft tools</h2>
      <form className="admin-draft-create" onSubmit={handleCreateDraft}>
        <label htmlFor="catalog-new-id">New product ID</label>
        <input id="catalog-new-id" className="input" value={draftId} onChange={(event) => setDraftId(event.target.value)} required maxLength={128} pattern="[A-Za-z0-9_-]{1,128}" autoComplete="off" />
        <label htmlFor="catalog-new-name">Product name</label>
        <input id="catalog-new-name" className="input" value={draftName} onChange={(event) => setDraftName(event.target.value)} required maxLength={200} />
        <label htmlFor="catalog-new-slug">Product slug</label>
        <input id="catalog-new-slug" className="input" value={draftSlug} onChange={(event) => setDraftSlug(event.target.value)} required maxLength={180} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" />
        <button className="btn btn-secondary" type="submit" disabled={draftAction === 'saving'}>Create draft</button>
      </form>
      <p>Only the product ID, name and slug are supplied. No price, availability, supplier, stock, or product facts are generated.</p>
      {draftMessage && <p role="status">{draftMessage}</p>}
      {draftError && <p role="alert">{draftError}</p>}
    </section>}

    <label className="admin-search-label" htmlFor="catalog-search">Search products</label>
    <input id="catalog-search" className="input admin-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, slug, category or SKU" />

    {status === 'loading' && <p role="status">Loading catalog records…</p>}
    {status === 'error' && <section className="admin-state-card" role="alert"><PackageSearch size={26} aria-hidden="true" /><p>{error}</p><button className="btn btn-secondary" type="button" onClick={loadRecords}>Try again</button></section>}
    {status === 'ready' && records.length === 0 && <section className="admin-state-card"><PackageSearch size={26} aria-hidden="true" /><h2>No catalog records</h2><p>There are no MongoDB product records available. Development samples are separate bundled data.</p></section>}
    {status === 'ready' && records.length > 0 && filtered.length === 0 && <p className="admin-empty-result">No products match this search.</p>}

    {status === 'ready' && filtered.length > 0 && <div className="admin-catalog-grid">
      <section className="admin-record-list" aria-label="Catalog records">
        <h2>Records <span>({filtered.length})</span></h2>
        {filtered.map((record) => <button className={`admin-record${selected?.id === record.id ? ' is-selected' : ''}`} type="button" key={record.id} onClick={() => { setSelectedId(record.id); setDraftError(''); setDraftMessage('') }}>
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
        {catalogDraftWritesEnabled && canWriteCatalog && selected.status === 'draft' && <form className="admin-draft-edit" onSubmit={handleSaveDraft}>
          <h3>Edit draft fields</h3>
          <aside className="admin-publication-guidance" role="note">
            <h4>Publication readiness checklist</h4>
            {(() => {
              const readiness = getPublicationReadiness(selected)
              return (
                <>
                  {readiness.missing.length > 0 ? (
                    <>
                      <p>Before this draft can be published, the backend will require:</p>
                      <ul>{readiness.missing.map((field) => <li key={field}>{field}</li>)}</ul>
                    </>
                  ) : (
                    <p>Basic text fields are complete. Evidence attestation, variant detail and stock remain separate operator steps outside this editor.</p>
                  )}
                  {readiness.warnings.length > 0 && (
                    <ul className="admin-publication-warnings">{readiness.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
                  )}
                </>
              )
            })()}
            <p>This editor can change only basic text fields. It cannot add images, evidence, stock, variants or shipping facts, and it cannot publish. Do not infer or invent missing details.</p>
          </aside>
          <label htmlFor="catalog-draft-name">Product name</label>
          <input id="catalog-draft-name" className="input" maxLength={200} value={draftEdit.name} onChange={(event) => updateDraftField('name', event.target.value)} />
          <label htmlFor="catalog-draft-slug">Slug</label>
          <input id="catalog-draft-slug" className="input" maxLength={180} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={draftEdit.slug} onChange={(event) => updateDraftField('slug', event.target.value)} />
          <label htmlFor="catalog-draft-category">Category</label>
          <input id="catalog-draft-category" className="input" maxLength={100} value={draftEdit.category} onChange={(event) => updateDraftField('category', event.target.value)} />
          <label htmlFor="catalog-draft-description">Description</label>
          <textarea id="catalog-draft-description" className="input" maxLength={5000} rows={4} value={draftEdit.description} onChange={(event) => updateDraftField('description', event.target.value)} />
          <button className="btn btn-secondary" type="submit" disabled={draftAction === 'saving'}>{draftAction === 'saving' ? 'Saving…' : 'Save draft'}</button>
        </form>}
      </section>}
    </div>}
  </div>
}
