import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { ArrowLeft, Save } from 'lucide-react'
import SEO from '../../components/seo/SEO'
import { useAuth } from '../../hooks/useAuth'
import { createSupplier } from '../../services/adminService'

export default function AdminSupplierForm() {
  const { supplierId } = useParams()
  const { hasAdminPermission } = useAuth()
  const navigate = useNavigate()
  const canWrite = hasAdminPermission('suppliers:write')
  const isEdit = !!supplierId

  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const [form, setForm] = useState({
    businessName: '',
    description: '',
    contactName: '',
    contactEmail: '',
    contactPhone: '',
    website: '',
    address: '',
    country: '',
    city: '',
    categories: '',
    productTypes: '',
    notes: '',
    status: 'active',
    verificationStatus: 'pending',
  })

  async function fetchSupplier(id) {
    const { getSupplier } = await import('../../services/adminService')
    return getSupplier(id)
  }

  useEffect(() => {
    if (!canWrite) return undefined
    let active = true
    if (isEdit) {
      ;(async () => {
        setLoading(true)
        try {
          const response = await fetchSupplier(supplierId)
          if (!active) return
          setForm((prev) => ({
            ...prev,
            businessName: response?.data?.businessName || '',
            description: response?.data?.description || '',
            contactName: response?.data?.contactName || '',
            contactEmail: response?.data?.contactEmail || '',
            contactPhone: response?.data?.contactPhone || '',
            website: response?.data?.website || '',
            address: response?.data?.address || '',
            country: response?.data?.country || '',
            city: response?.data?.city || '',
            categories: Array.isArray(response?.data?.categories) ? response.data.categories.join(', ') : '',
            productTypes: Array.isArray(response?.data?.productTypes) ? response.data.productTypes.join(', ') : '',
            notes: response?.data?.notes || '',
            status: response?.data?.status || 'active',
            verificationStatus: response?.data?.verificationStatus || 'pending',
          }))
        } catch {
          if (!active) return
          setError('Supplier could not be loaded.')
        } finally {
          if (active) setLoading(false)
        }
      })()
    }
    return () => { active = false }
  }, [canWrite, isEdit, supplierId])

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const payload = {
        businessName: form.businessName,
        description: form.description,
        contactName: form.contactName,
        contactEmail: form.contactEmail,
        contactPhone: form.contactPhone,
        website: form.website,
        address: form.address,
        country: form.country,
        city: form.city,
        categories: form.categories ? form.categories.split(',').map((c) => c.trim()).filter(Boolean) : [],
        productTypes: form.productTypes ? form.productTypes.split(',').map((c) => c.trim()).filter(Boolean) : [],
        notes: form.notes,
        status: form.status,
        verificationStatus: form.verificationStatus,
      }

      if (isEdit) {
        const { updateSupplier } = await import('../../services/adminService')
        const response = await updateSupplier(supplierId, payload)
        setMessage('Supplier updated.')
        setForm((prev) => ({ ...prev, ...response?.data }))
      } else {
        const response = await createSupplier(payload)
        setMessage('Supplier created.')
        navigate(`/admin/suppliers/${response?.data?.id}`)
      }
    } catch (cause) {
      setError(cause.message || `Supplier could not be ${isEdit ? 'updated' : 'created'}.`)
    } finally {
      setSaving(false)
    }
  }

  const handleChange = useCallback((event) => {
    const { name, value } = event.target
    setForm((prev) => ({ ...prev, [name]: value }))
  }, [])

  if (!canWrite) {
    return (
      <div className="admin-page">
        <SEO title="Supplier | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Supplier</h1></div>
        <p>You do not have permission to manage suppliers.</p>
      </div>
    )
  }

  return (
    <div className="admin-page">
      <SEO title={`${isEdit ? 'Edit' : 'New'} Supplier | JOJO HUB Admin`} robots="noindex,nofollow" />
      <div className="admin-page-header">
        <Link to="/admin/suppliers" className="btn btn-secondary btn-sm" type="button">
          <ArrowLeft size={16} aria-hidden="true" /> Back to suppliers
        </Link>
        <h1>{isEdit ? 'Edit supplier' : 'Register supplier'}</h1>
        <p>{isEdit ? 'Update supplier information.' : 'Register a new supplier with JOJO HUB.'}</p>
      </div>

      {error && <div className="admin-error-alert" role="alert">{error}</div>}
      {message && <div className="admin-success-alert" role="status">{message}</div>}

      <div className="admin-card">
        <form className="admin-form" onSubmit={handleSubmit}>
          <div className="admin-form-grid">
            <div className="admin-form-field">
              <label htmlFor="supplier-business-name">Business name <span style={{ color: 'var(--color-error)' }}>*</span></label>
              <input
                id="supplier-business-name"
                className="admin-form-input"
                name="businessName"
                type="text"
                value={form.businessName}
                onChange={handleChange}
                required
                disabled={saving || loading}
                placeholder="Enter supplier business name"
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-description">Description</label>
              <textarea
                id="supplier-description"
                className="admin-form-input"
                name="description"
                rows="3"
                value={form.description}
                onChange={handleChange}
                disabled={saving || loading}
                placeholder="Describe what this supplier provides…"
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-contact-name">Contact name</label>
              <input
                id="supplier-contact-name"
                className="admin-form-input"
                name="contactName"
                type="text"
                value={form.contactName}
                onChange={handleChange}
                disabled={saving || loading}
                placeholder="Primary contact person"
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-contact-email">Contact email</label>
              <input
                id="supplier-contact-email"
                className="admin-form-input"
                name="contactEmail"
                type="email"
                value={form.contactEmail}
                onChange={handleChange}
                disabled={saving || loading}
                placeholder="contact@example.com"
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-contact-phone">Contact phone</label>
              <input
                id="supplier-contact-phone"
                className="admin-form-input"
                name="contactPhone"
                type="text"
                value={form.contactPhone}
                onChange={handleChange}
                disabled={saving || loading}
                placeholder="+1-555-0100"
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-website">Website</label>
              <input
                id="supplier-website"
                className="admin-form-input"
                name="website"
                type="text"
                value={form.website}
                onChange={handleChange}
                disabled={saving || loading}
                placeholder="https://example.com"
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-address">Address</label>
              <input
                id="supplier-address"
                className="admin-form-input"
                name="address"
                type="text"
                value={form.address}
                onChange={handleChange}
                disabled={saving || loading}
                placeholder="Street address"
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-country">Country</label>
              <input
                id="supplier-country"
                className="admin-form-input"
                name="country"
                type="text"
                value={form.country}
                onChange={handleChange}
                disabled={saving || loading}
                placeholder="e.g. US"
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-city">City</label>
              <input
                id="supplier-city"
                className="admin-form-input"
                name="city"
                type="text"
                value={form.city}
                onChange={handleChange}
                disabled={saving || loading}
                placeholder="e.g. Chicago"
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-categories">Supplier categories (comma-separated)</label>
              <input
                id="supplier-categories"
                className="admin-form-input"
                name="categories"
                type="text"
                value={form.categories}
                onChange={handleChange}
                disabled={saving || loading}
                placeholder="e.g. electronics, home goods"
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-product-types">Product types (comma-separated)</label>
              <input
                id="supplier-product-types"
                className="admin-form-input"
                name="productTypes"
                type="text"
                value={form.productTypes}
                onChange={handleChange}
                disabled={saving || loading}
                placeholder="e.g. electronics, apparel"
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-notes">Internal notes</label>
              <textarea
                id="supplier-notes"
                className="admin-form-input"
                name="notes"
                rows="3"
                value={form.notes}
                onChange={handleChange}
                disabled={saving || loading}
                placeholder="Internal administrative notes about this supplier…"
              />
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-status">Status</label>
              <select
                id="supplier-status"
                className="admin-form-input"
                name="status"
                value={form.status}
                onChange={handleChange}
                disabled={saving || loading}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
            <div className="admin-form-field">
              <label htmlFor="supplier-verification-status">Verification status</label>
              <select
                id="supplier-verification-status"
                className="admin-form-input"
                name="verificationStatus"
                value={form.verificationStatus}
                onChange={handleChange}
                disabled={saving || loading}
              >
                <option value="pending">Pending verification</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
          </div>

          <div className="admin-form-actions">
            <button
              className="btn btn-primary"
              type="submit"
              disabled={saving || loading}
            >
              {saving ? (<><Save size={16} aria-hidden="true" /> Saving…</>) : (
                <>
                  <Save size={16} aria-hidden="true" />
                  {isEdit ? 'Save changes' : 'Register supplier'}
                </>
              )}
            </button>
            <button className="btn btn-outline" type="button" onClick={() => navigate('/admin/suppliers')}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
