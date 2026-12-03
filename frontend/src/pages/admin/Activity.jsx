import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { listActivityLogs as apiListActivityLogs } from '../../services/adminService'
import { RefreshCw } from 'lucide-react'
import SEO from '../../components/seo/SEO'

export default function AdminActivity() {
  const { hasAdminPermission } = useAuth()
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 1 })
  // Requested page kept separate from pagination.page (the server-reported
  // page) so adopting the server page does not re-trigger the loader effect.
  const [requestedPage, setRequestedPage] = useState(1)
  const [reloadToken, setReloadToken] = useState(0)

  const canReadLogs = hasAdminPermission('activity:read')

  // `loadActivityLogs` is invoked from the effect only. It receives a guard so
  // a response that arrives after the query changed (or the page unmounted)
  // is discarded instead of overwriting fresher state.
  useEffect(() => {
    if (!canReadLogs) return undefined
    let active = true
    const isActive = () => active
    ;(async () => {
      setLoading(true)
      setError('')
      try {
        const response = await apiListActivityLogs({ page: requestedPage, limit: pagination.limit })
        if (!isActive()) return
        setLogs(Array.isArray(response?.data) ? response.data : [])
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
        setError(cause.message || 'Activity logs could not be loaded.')
      } finally {
        if (isActive()) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [canReadLogs, requestedPage, pagination.limit, reloadToken])

  const refresh = useCallback(() => {
    setReloadToken((token) => token + 1)
  }, [])

  if (!canReadLogs) {
    return (
      <div className="admin-page">
        <SEO title="Activity Log | JOJO HUB Admin" robots="noindex,nofollow" />
        <h1>Activity Log</h1>
        <p>You do not have permission to view activity logs.</p>
      </div>
    )
  }

  return (
    <div className="admin-page">
      <SEO title="Activity Log | JOJO HUB Admin" robots="noindex,nofollow" />
      <div className="admin-page-header">
        <h1>Activity Log</h1>
        <div className="admin-page-actions">
          <button className="btn btn-secondary" type="button" onClick={refresh} disabled={loading}>
            <RefreshCw size={16} aria-hidden="true" /> Refresh
          </button>
        </div>
      </div>

      {error && <div className="admin-error-alert" role="alert">{error}</div>}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Administrator</th>
              <th>Action</th>
              <th>Resource Type</th>
              <th>Resource ID</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="5">Loading activity logs…</td></tr>
            ) : logs.length === 0 ? (
              <tr><td colSpan="5">No activity logs found.</td></tr>
            ) : (
              logs.map((log) => (
                <tr key={`${log.createdAt}-${log.action}-${log.resourceId}`}>
                  <td>{log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}</td>
                  <td>{log.adminEmail || '—'}</td>
                  <td>{log.action}</td>
                  <td>{log.resourceType}</td>
                  <td>{log.resourceId || '—'}</td>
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
  )
}