import { useCallback, useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { ArrowLeft, Save, Mail, Clock, User } from 'lucide-react'
import SEO from '../../components/seo/SEO'
import { useAuth } from '../../hooks/useAuth'
import {
  getAdminTicket,
  replyToAdminTicket,
  updateTicketStatus,
  assignTicket,
  TICKET_STATUSES,
} from '../../services/ticketApi'

const STATUS_LABELS = Object.fromEntries(TICKET_STATUSES.map((s) => [s.value, s.label]))
const STATUS_COLORS = {
  open: 'var(--color-primary)',
  pending: 'var(--color-warning)',
  resolved: 'var(--color-success)',
  closed: 'var(--color-text-secondary)',
}

export default function AdminSupportTicketDetail() {
  const { ticketId } = useParams()
  const { hasAdminPermission } = useAuth()
  const navigate = useNavigate()
  const [ticket, setTicket] = useState(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [reloadToken, setReloadToken] = useState(0)

  const [replyMessage, setReplyMessage] = useState('')
  const [replyIsInternal, setReplyIsInternal] = useState(false)

  const [assignAdminId, setAssignAdminId] = useState('')
  const [assignAdminName, setAssignAdminName] = useState('')

  const [newStatus, setNewStatus] = useState('')
  const [statusNotes, setStatusNotes] = useState('')

  const canRead = hasAdminPermission('tickets:read')
  const canWrite = hasAdminPermission('tickets:write')

  useEffect(() => {
    if (!canRead) return undefined
    let active = true
    const isActive = () => active
    ;(async () => {
      setLoading(true)
      setError('')
      try {
        const response = await getAdminTicket(ticketId)
        if (!isActive()) return
        const data = response?.data
        setTicket(data)
        if (data) setNewStatus(data.status || '')
      } catch (cause) {
        if (!isActive()) return
        setError(cause.message || 'Ticket could not be loaded.')
      } finally {
        if (isActive()) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [canRead, ticketId, reloadToken])

  const reload = useCallback(() => setReloadToken((token) => token + 1), [])

  if (!canRead) {
    return (
      <div className="admin-page">
        <SEO title="Support ticket | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Support ticket</h1></div>
        <p>You do not have permission to view support tickets.</p>
      </div>
    )
  }

  if (loading) return (
    <div className="admin-page"><SEO title="Support ticket | JOJO HUB Admin" robots="noindex,nofollow" /><p>Loading ticket…</p></div>
  )

  if (!ticket && error) {
    return (
      <div className="admin-page">
        <SEO title="Support ticket | JOJO HUB Admin" robots="noindex,nofollow" />
        <div className="admin-page-header"><h1>Support ticket</h1></div>
        <div className="admin-error-alert" role="alert">{error}</div>
        <button className="btn btn-secondary btn-sm" type="button" onClick={reload}>
          Try again
        </button>
      </div>
    )
  }

  if (!ticket) {
    navigate('/admin/support/tickets')
    return null
  }

  const isTerminal = ticket.status === 'closed'

  async function handleReply(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    try {
      await replyToAdminTicket(ticketId, replyMessage, replyIsInternal)
      setTicket((prev) => prev ? { ...prev, updatedAt: new Date() } : prev)
      setReplyMessage('')
      setReplyIsInternal(false)
      setMessage('Reply sent.')
      reload()
    } catch (cause) {
      setError(cause.message || 'Reply could not be sent.')
    } finally {
      setSaving(false)
    }
  }

  async function handleStatusChange(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await updateTicketStatus(ticketId, newStatus)
      setTicket(response?.data || ticket)
      setNewStatus(response?.data?.status || ticket.status)
      setStatusNotes('')
      setMessage('Ticket status updated.')
      reload()
    } catch (cause) {
      setError(cause.message || 'Ticket status could not be updated.')
    } finally {
      setSaving(false)
    }
  }

  async function handleAssign(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    try {
      await assignTicket(ticketId, assignAdminId.trim() || null, assignAdminName.trim() || null)
      setTicket((prev) => prev ? { ...prev, assignedTo: assignAdminId || null, assignedAdminName: assignAdminName || null } : prev)
      setAssignAdminId('')
      setAssignAdminName('')
      setMessage('Ticket assigned.')
      reload()
    } catch (cause) {
      setError(cause.message || 'Ticket could not be assigned.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="admin-page">
      <SEO title={`Ticket ${ticket.ticketNumber || ticket.id} | JOJO HUB Admin`} robots="noindex,nofollow" />
      <div className="admin-page-header">
        <Link to="/admin/support/tickets" className="btn btn-secondary btn-sm" type="button">
          <ArrowLeft size={16} aria-hidden="true" /> Back to tickets
        </Link>
        <h1>Ticket {ticket.ticketNumber || ticket.id}</h1>
      </div>

      {error && <div className="admin-error-alert" role="alert">{error}</div>}
      {message && <div className="admin-success-alert" role="status">{message}</div>}

      <div className="admin-grid admin-grid-2">
        <div className="admin-card">
          <h2>Ticket details</h2>
          <dl className="admin-detail-list">
            <div className="admin-detail-row">
              <dt>Ticket number</dt><dd>{ticket.ticketNumber || ticket.id}</dd>
            </div>
            <div className="admin-detail-row">
              <dt>Customer</dt>
              <dd>
                <div>{ticket.customerEmail || '—'}</div>
                <div style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>{ticket.customerId || '—'}</div>
              </dd>
            </div>
            <div className="admin-detail-row">
              <dt>Category</dt>
              <dd>{ticket.category ? ticket.category.charAt(0).toUpperCase() + ticket.category.slice(1) : '—'}</dd>
            </div>
            <div className="admin-detail-row">
              <dt>Priority</dt>
              <dd>{ticket.priority ? ticket.priority.charAt(0).toUpperCase() + ticket.priority.slice(1) : '—'}</dd>
            </div>
            <div className="admin-detail-row">
              <dt>Status</dt>
              <dd>
                <span className={`admin-badge`} style={{ background: STATUS_COLORS[ticket.status] + '15', color: STATUS_COLORS[ticket.status], border: '1px solid', borderColor: STATUS_COLORS[ticket.status] + '40' }}>
                  {STATUS_LABELS[ticket.status] || ticket.status}
                </span>
              </dd>
            </div>
            <div className="admin-detail-row">
              <dt>Assigned to</dt>
              <dd>{ticket.assignedAdminName || ticket.assignedTo || '<span style="color:var(--color-text-secondary)">Unassigned</span>'}</dd>
            </div>
            <div className="admin-detail-row">
              <dt>Created</dt><dd>{ticket.createdAt ? new Date(ticket.createdAt).toLocaleString() : '—'}</dd>
            </div>
            <div className="admin-detail-row">
              <dt>Last updated</dt><dd>{ticket.updatedAt ? new Date(ticket.updatedAt).toLocaleString() : '—'}</dd>
            </div>
          </dl>

          <div className="admin-detail-row" style={{ borderTop: '1px solid var(--color-soft-gray)', paddingTop: 'var(--space-4)', marginTop: 'var(--space-4)' }}>
            <dt>Subject</dt>
            <dd>{ticket.subject}</dd>
          </div>
          <div className="admin-detail-row">
            <dt>Customer request</dt>
            <dd>{ticket.description}</dd>
          </div>
        </div>

        <div className="admin-card">
          <h2>Reply to customer</h2>
          {canWrite ? (
            <form className="admin-form" onSubmit={handleReply}>
              <div className="admin-form-field">
                <label htmlFor="ticket-reply-message">Message</label>
                <textarea
                  id="ticket-reply-message"
                  className="admin-form-input"
                  value={replyMessage}
                  onChange={(e) => setReplyMessage(e.target.value)}
                  rows="4"
                  disabled={saving}
                  placeholder="Type your response to the customer…"
                />
              </div>
              <div className="admin-form-field" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                <input
                  id="ticket-reply-internal"
                  type="checkbox"
                  checked={replyIsInternal}
                  onChange={(e) => setReplyIsInternal(e.target.checked)}
                  disabled={saving}
                />
                <label htmlFor="ticket-reply-internal" style={{ margin: 0, fontSize: '0.875rem' }}>
                  Internal note (not visible to customer)
                </label>
              </div>
              <div className="admin-form-actions">
                <button
                  className="btn btn-primary"
                  type="submit"
                  disabled={saving || !replyMessage.trim() || !canWrite}
                >
                  {saving ? (<><Save size={16} aria-hidden="true" /> Sending…</>) : (
                    <>
                      <Mail size={16} aria-hidden="true" /> Send reply
                    </>
                  )}
                </button>
                <button className="btn btn-outline" type="button" onClick={reload}>
                  Refresh
                </button>
              </div>
            </form>
          ) : (
            <p>You do not have permission to reply to tickets.</p>
          )}
        </div>
      </div>

      <div className="admin-grid admin-grid-2">
        <div className="admin-card">
          <h2>Change ticket status</h2>
          {isTerminal ? (
            <p className="admin-read-only">This ticket is closed. No further status changes are available.</p>
          ) : canWrite ? (
            <form className="admin-form" onSubmit={handleStatusChange}>
              <div className="admin-form-field">
                <label htmlFor="ticket-new-status">New status</label>
                <select
                  id="ticket-new-status"
                  className="admin-form-input"
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                  disabled={saving}
                >
                  <option value="">Select a status</option>
                  {TICKET_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {STATUS_LABELS[s.value] || s.value}
                    </option>
                  ))}
                </select>
                <p className="admin-form-hint">Changing status notifies the customer and updates the ticket timeline.</p>
              </div>
              <div className="admin-form-field">
                <label htmlFor="ticket-status-notes">Notes (optional)</label>
                <textarea
                  id="ticket-status-notes"
                  className="admin-form-input"
                  value={statusNotes}
                  onChange={(e) => setStatusNotes(e.target.value)}
                  rows="2"
                  disabled={saving}
                  placeholder="Add a note about this status change"
                />
              </div>
              <div className="admin-form-actions">
                <button
                  className="btn btn-primary"
                  type="submit"
                  disabled={saving || !newStatus || !canWrite}
                >
                  {saving ? (<><Save size={16} aria-hidden="true" /> Updating…</>) : (
                    <>
                      <Clock size={16} aria-hidden="true" /> Update status
                    </>
                  )}
                </button>
                <button className="btn btn-outline" type="button" onClick={reload}>
                  Refresh
                </button>
              </div>
            </form>
          ) : (
            <p>You do not have permission to change ticket status.</p>
          )}
        </div>

        <div className="admin-card">
          <h2>Assign ticket</h2>
          {canWrite ? (
            <form className="admin-form" onSubmit={handleAssign}>
              <div className="admin-form-field">
                <label htmlFor="ticket-assign-admin">Assign to administrator</label>
                <input
                  id="ticket-assign-admin"
                  className="admin-form-input"
                  type="text"
                  value={assignAdminId}
                  onChange={(e) => setAssignAdminId(e.target.value)}
                  placeholder="Administrator ID or email"
                  disabled={saving}
                />
              </div>
              <div className="admin-form-field">
                <label htmlFor="ticket-assign-admin-name">Display name (optional)</label>
                <input
                  id="ticket-assign-admin-name"
                  className="admin-form-input"
                  type="text"
                  value={assignAdminName}
                  onChange={(e) => setAssignAdminName(e.target.value)}
                  placeholder="Support agent name"
                  disabled={saving}
                />
              </div>
              <div className="admin-form-actions">
                <button
                  className="btn btn-primary"
                  type="submit"
                  disabled={saving || !canWrite}
                >
                  {saving ? (<><Save size={16} aria-hidden="true" /> Assigning…</>) : (
                    <>
                      <User size={16} aria-hidden="true" /> Assign
                    </>
                  )}
                </button>
                <button className="btn btn-outline" type="button" onClick={reload}>
                  Refresh
                </button>
              </div>
              <p className="admin-form-hint">Enter the administrator ID (from /api/admin/users) to assign this ticket.</p>
            </form>
          ) : (
            <p>You do not have permission to assign tickets.</p>
          )}
        </div>
      </div>

      <div className="admin-card">
        <h2>Conversation</h2>
        <div className="admin-conversation" role="log" aria-label="Ticket conversation">
          {ticket.messages && ticket.messages.length > 0 ? (
            ticket.messages.map((msg, index) => (
              <div key={msg._id || index} className={`admin-conversation-message ${msg.senderType === 'customer' ? 'admin-msg-customer' : 'admin-msg-admin'}`}>
                <div className="admin-conversation-message-header">
                  <span className="admin-conversation-message-sender">
                    {msg.senderType === 'customer' ? ticket.customerEmail : msg.senderName || 'Administrator'}
                    {msg.senderType === 'admin' && msg.isInternal ? ' <span className="admin-msg-internal">(internal)</span>' : ''}
                  </span>
                  <time className="admin-conversation-message-time">
                    {msg.createdAt ? new Date(msg.createdAt).toLocaleString() : '—'}
                  </time>
                </div>
                <p className="admin-conversation-message-text">{msg.message}</p>
              </div>
            ))
          ) : (
            <p className="admin-read-only">No messages yet.</p>
          )}
        </div>
      </div>
    </div>
  )
}
