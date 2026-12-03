import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import {
  getVerificationQueue as apiGetVerificationQueue,
  verifyProduct as apiVerifyProduct,
  rejectProduct as apiRejectProduct,
  bulkVerifyProducts as apiBulkVerifyProducts,
} from '../../services/adminService'
import { ArrowLeft, CheckCircle2, XCircle, Eye, Package, RefreshCw, Check, Loader2 } from 'lucide-react'
import { Modal } from '../../components/admin/Modal'
import { FormField, TextAreaField } from '../../components/admin/FormField'
import SEO from '../../components/seo/SEO'

const VERIFICATION_STATUS_LABELS = {
  unverified: 'Unverified',
  verified: 'Verified',
  rejected: 'Rejected',
}

export default function AdminProductVerification() {
  const { hasAdminPermission } = useAuth()
  const navigate = useNavigate()
  const [queue, setQueue] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 })
  const [requestedPage, setRequestedPage] = useState(1)
  const [reloadToken, setReloadToken] = useState(0)

  const [openVerify, setOpenVerify] = useState(false)
  const [openReject, setOpenReject] = useState(false)
  const [openBulkVerify, setOpenBulkVerify] = useState(false)
  const [verifyingProduct, setVerifyingProduct] = useState(null)
  const [rejectingProduct, setRejectingProduct] = useState(null)
  const [saveLoading, setSaveLoading] = useState(false)
  const [verifyForm, setVerifyForm] = useState({ inspectionNotes: '' })
  const [rejectForm, setRejectForm] = useState({ rejectionReason: '', inspectionNotes: '' })
  const [bulkVerifyForm, setBulkVerifyForm] = useState({ inspectionNotes: '' })
  const [selectedProductIds, setSelectedProductIds] = useState([])

  const canReadProducts = hasAdminPermission('products:read')
  const canWriteProducts = hasAdminPermission('products:write')

  useEffect(() => {
    if (!canReadProducts) return undefined
    let active = true
    const isActive = () => active
    ;(async () => {
      setLoading(true)
      setError('')
      try {
        const response = await apiGetVerificationQueue({ page: requestedPage, limit: pagination.limit })
        if (!isActive()) return
        const data = response?.data
        setQueue(Array.isArray(data) ? data : [])
        if (response?.pagination) {
          setPagination((prev) => ({
            ...prev,
            page: response.pagination.page ?? prev.page,
            total: response.pagination.total ?? prev.total,
            totalPages: response.pagination.totalPages ?? prev.totalPages,
          }))
        }
      } catch (cause) {
        if (!isActive()) return
        setError(cause.message || 'Verification queue could not be loaded.')
      } finally {
        if (isActive()) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [canReadProducts, requestedPage, pagination.limit, reloadToken])

  const reload = useCallback(() => {
    setReloadToken((token) => token + 1)
  }, [])

  const handleVerify = async (product) => {
    setVerifyingProduct(product)
    setVerifyForm({ inspectionNotes: '' })
    setOpenVerify(true)
    setError('')
  }

  const handleReject = (product) => {
    setRejectingProduct(product)
    setRejectForm({ rejectionReason: '', inspectionNotes: '' })
    setOpenReject(true)
    setError('')
  }

  const handleBulkVerify = () => {
    if (selectedProductIds.length === 0) return
    setBulkVerifyForm({ inspectionNotes: '' })
    setOpenBulkVerify(true)
    setError('')
  }

  const handleToggleSelect = (productId) => {
    setSelectedProductIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    )
  }

  const handleSelectAll = () => {
    if (selectedProductIds.length === queue.length) {
      setSelectedProductIds([])
    } else {
      setSelectedProductIds(queue.map((p) => p.id))
    }
  }

  async function submitVerify(event) {
    event.preventDefault()
    if (!verifyingProduct || !canWriteProducts) return
    setSaveLoading(true)
    setError('')
    setMessage('')
    try {
      await apiVerifyProduct(verifyingProduct.id, { inspectionNotes: verifyForm.inspectionNotes.trim() })
      setMessage('Product verified successfully.')
      setOpenVerify(false)
      setVerifyingProduct(null)
      reload()
    } catch (cause) {
      setError(cause.message || 'Product could not be verified.')
    } finally {
      setSaveLoading(false)
    }
  }

  async function submitReject(event) {
    event.preventDefault()
    if (!rejectingProduct || !canWriteProducts) return
    if (!rejectForm.rejectionReason.trim()) {
      setError('Rejection reason is required.')
      return
    }
    setSaveLoading(true)
    setError('')
    setMessage('')
    try {
      await apiRejectProduct(rejectingProduct.id, {
        rejectionReason: rejectForm.rejectionReason.trim(),
        inspectionNotes: rejectForm.inspectionNotes.trim(),
      })
      setMessage('Product rejected successfully.')
      setOpenReject(false)
      setRejectingProduct(null)
      reload()
    } catch (cause) {
      setError(cause.message || 'Product could not be rejected.')
    } finally {
      setSaveLoading(false)
    }
  }

  async function submitBulkVerify(event) {
    event.preventDefault()
    if (selectedProductIds.length === 0 || !canWriteProducts) return
    setSaveLoading(true)
    setError('')
    setMessage('')
    try {
      const response = await apiBulkVerifyProducts({
        productIds: selectedProductIds,
        inspectionNotes: bulkVerifyForm.inspectionNotes.trim(),
      })
      setMessage(`${response.data?.verifiedCount || 0} products verified successfully.`)
      setOpenBulkVerify(false)
      setSelectedProductIds([])
      reload()
    } catch (cause) {
      setError(cause.message || 'Bulk verification failed.')
    } finally {
      setSaveLoading(false)
    }
  }

  if (!canReadProducts) {
    return (
      <div className="admin-page">
        <SEO title="Product Verification | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Product Verification</h1></div>
        <p>You do not have permission to view the verification queue.</p>
      </div>
    )
  }

  return (
    <div className="admin-page">
      <SEO title="Product Verification | JOJO HUB Admin" robots="noindex,nofollow" />
      <div className="admin-page-header">
        <button className="btn btn-secondary btn-sm" type="button" onClick={() => navigate('/admin/products')}>
          <ArrowLeft size={16} aria-hidden="true" /> Back to Products
        </button>
        <h1>Product Verification Queue</h1>
      </div>

      {error && <div className="admin-error-alert" role="alert">{error}</div>}
      {message && <div className="admin-success-alert" role="status">{message}</div>}

      <div className="admin-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-4)' }}>
          <h2>Products Awaiting Verification</h2>
          <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
            {canWriteProducts && selectedProductIds.length > 0 && (
              <button
                className="btn btn-primary"
                type="button"
                onClick={handleBulkVerify}
                disabled={saveLoading}
              >
                <Check size={16} aria-hidden="true" /> Verify Selected ({selectedProductIds.length})
              </button>
            )}
            <button className="btn btn-secondary" type="button" onClick={reload} disabled={loading}>
              <RefreshCw size={16} aria-hidden="true" /> Refresh
            </button>
          </div>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th style={{ width: '40px' }}>
                  {queue.length > 0 && (
                    <input
                      type="checkbox"
                      checked={selectedProductIds.length === queue.length && queue.length > 0}
                      indeterminate={selectedProductIds.length > 0 && selectedProductIds.length < queue.length}
                      onChange={handleSelectAll}
                      aria-label="Select all products"
                    />
                  )}
                </th>
                <th>Product</th>
                <th>Supplier</th>
                <th>Cost (NGN)</th>
                <th>Status</th>
                <th>Supplier SKU</th>
                <th>Last Updated</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="8">Loading verification queue…</td></tr>
              ) : queue.length === 0 ? (
                <tr><td colSpan="8">No products awaiting verification.</td></tr>
              ) : (
                queue.map((product) => (
                  <tr key={product.id}>
                    <td>
                      {canWriteProducts && (
                        <input
                          type="checkbox"
                          checked={selectedProductIds.includes(product.id)}
                          onChange={() => handleToggleSelect(product.id)}
                          aria-label={`Select ${product.name}`}
                        />
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                        {product.images?.[0]?.url && (
                          <img
                            src={product.images[0].url}
                            alt={product.name}
                            style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 'var(--radius-sm)' }}
                          />
                        )}
                        <div>
                          <strong>{product.name || 'Unnamed product'}</strong>
                          <br />
                          <span className="admin-read-only">{product.slug || '—'}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div>
                        {product.supplierName && <div><strong>Name:</strong> {product.supplierName}</div>}
                        {product.supplierBrand && <div className="admin-read-only"><strong>Brand:</strong> {product.supplierBrand}</div>}
                        {product.supplierCategory && <div className="admin-read-only"><strong>Category:</strong> {product.supplierCategory}</div>}
                        {product.supplierUrl && (
                          <a href={product.supplierUrl} target="_blank" rel="noopener noreferrer" className="admin-link">
                            <Package size={14} aria-hidden="true" /> Supplier Link
                          </a>
                        )}
                      </div>
                    </td>
                    <td>{product.costPriceKobo != null ? (product.costPriceKobo / 100).toLocaleString('en-NG', { style: 'currency', currency: 'NGN' }) : '—'}</td>
                    <td>
                      <span className={`admin-badge admin-badge-${product.verificationStatus || 'unverified'}`}>
                        {VERIFICATION_STATUS_LABELS[product.verificationStatus] || product.verificationStatus || 'unverified'}
                      </span>
                    </td>
                    <td>{product.supplierSku || product.sku || '—'}</td>
                    <td>{product.updatedAt ? new Date(product.updatedAt).toLocaleString() : '—'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 'var(--space-1)' }}>
                        <button
                          className="btn btn-sm btn-outline"
                          type="button"
                          onClick={() => handleVerify(product)}
                          disabled={!canWriteProducts || product.verificationStatus === 'verified' || saveLoading}
                          title="View & Verify"
                        >
                          <Eye size={14} aria-hidden="true" />
                        </button>
                        {canWriteProducts && product.verificationStatus !== 'verified' && product.status !== 'archived' && (
                          <>
                            <button
                              className="btn btn-sm btn-outline"
                              type="button"
                              onClick={() => handleVerify(product)}
                              disabled={saveLoading}
                              title="Verify"
                              style={{ color: 'var(--color-success)' }}
                            >
                              <CheckCircle2 size={14} aria-hidden="true" />
                            </button>
                            <button
                              className="btn btn-sm btn-outline"
                              type="button"
                              onClick={() => handleReject(product)}
                              disabled={saveLoading}
                              title="Reject"
                              style={{ color: 'var(--color-error)' }}
                            >
                              <XCircle size={14} aria-hidden="true" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {pagination.totalPages > 1 && (
          <div className="admin-pagination">
            <button
              className="btn btn-outline btn-sm"
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => setRequestedPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span>Page {pagination.page} of {pagination.totalPages}</span>
            <button
              className="btn btn-outline btn-sm"
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setRequestedPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        )}
      </div>

      {canWriteProducts && (
        <Modal isOpen={openVerify} onClose={() => { setOpenVerify(false); setVerifyingProduct(null) }} title="Verify Product">
          <form className="admin-form" onSubmit={submitVerify}>
            <p>Verify <strong>{verifyingProduct?.name || 'this product'}</strong>?</p>
            <p className="admin-form-hint">This will mark the product as verified and make it visible in the customer catalog.</p>
            <TextAreaField
              label="Inspection Notes (optional)"
              id="verify-inspection-notes"
              value={verifyForm.inspectionNotes}
              onChange={(v) => setVerifyForm({ inspectionNotes: v })}
              disabled={saveLoading}
              placeholder="Add notes about your verification inspection"
              rows={3}
            />
            <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-4)' }}>
              <button className="btn btn-primary" type="button" disabled={saveLoading} onClick={() => submitVerify(new Event('submit'))}>
                {saveLoading ? <><Loader2 size={16} aria-hidden="true" className="spin" /> Verifying…</> : <><CheckCircle2 size={16} aria-hidden="true" /> Verify</>}
              </button>
              <button className="btn btn-outline" type="button" onClick={() => { setOpenVerify(false); setVerifyingProduct(null) }}>Cancel</button>
            </div>
          </form>
        </Modal>
      )}

      {canWriteProducts && (
        <Modal isOpen={openReject} onClose={() => { setOpenReject(false); setRejectingProduct(null) }} title="Reject Product">
          <form className="admin-form" onSubmit={submitReject}>
            <p>Reject <strong>{rejectingProduct?.name || 'this product'}</strong>?</p>
            <p className="admin-form-hint">Rejected products are excluded from the customer catalog.</p>
            <FormField
              label="Rejection Reason"
              id="reject-reason"
              required
              value={rejectForm.rejectionReason}
              onChange={(v) => setRejectForm({ rejectionReason: v, inspectionNotes: rejectForm.inspectionNotes })}
              disabled={saveLoading}
              placeholder="Explain why this product cannot be verified"
            />
            <TextAreaField
              label="Inspection Notes (optional)"
              id="reject-inspection-notes"
              value={rejectForm.inspectionNotes}
              onChange={(v) => setRejectForm({ rejectionReason: rejectForm.rejectionReason, inspectionNotes: v })}
              disabled={saveLoading}
              placeholder="Additional notes about the rejection"
              rows={3}
            />
            <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-4)' }}>
              <button className="btn btn-danger" type="button" disabled={saveLoading} onClick={() => submitReject(new Event('submit'))}>
                {saveLoading ? <><Loader2 size={16} aria-hidden="true" className="spin" /> Rejecting…</> : <><XCircle size={16} aria-hidden="true" /> Reject</>}
              </button>
              <button className="btn btn-outline" type="button" onClick={() => { setOpenReject(false); setRejectingProduct(null) }}>Cancel</button>
            </div>
          </form>
        </Modal>
      )}

      {canWriteProducts && selectedProductIds.length > 0 && (
        <Modal isOpen={openBulkVerify} onClose={() => { setOpenBulkVerify(false); }} title="Bulk Verify Products">
          <form className="admin-form" onSubmit={submitBulkVerify}>
            <p>Verify <strong>{selectedProductIds.length}</strong> selected product(s)?</p>
            <p className="admin-form-hint">This will mark all selected products as verified and make them visible in the customer catalog.</p>
            <TextAreaField
              label="Inspection Notes (optional, applies to all)"
              id="bulk-verify-inspection-notes"
              value={bulkVerifyForm.inspectionNotes}
              onChange={(v) => setBulkVerifyForm({ inspectionNotes: v })}
              disabled={saveLoading}
              placeholder="Add notes about your verification inspection"
              rows={3}
            />
            <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-4)' }}>
              <button className="btn btn-primary" type="button" disabled={saveLoading} onClick={() => submitBulkVerify(new Event('submit'))}>
                {saveLoading ? <><Loader2 size={16} aria-hidden="true" className="spin" /> Verifying…</> : <><CheckCircle2 size={16} aria-hidden="true" /> Verify All</>}
              </button>
              <button className="btn btn-outline" type="button" onClick={() => setOpenBulkVerify(false)}>Cancel</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}