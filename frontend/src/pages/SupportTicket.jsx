import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { ArrowLeft, Mail, RefreshCw, Save, Ticket, CheckCircle2, AlertCircle } from 'lucide-react'
import SEO from '../components/seo/SEO'
import { useAuth } from '../hooks/useAuth'
import { getCustomerTicket, replyToCustomerTicket, TICKET_STATUSES } from '../services/ticketApi'

const STATUS_LABELS = Object.fromEntries(TICKET_STATUSES.map((s) => [s.value, s.label]))

function statusClass(status) {
  return `support-badge support-badge-${status}`
}

export default function SupportTicket() {
  const { ticketId } = useParams()
  const { isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [ticket, setTicket] = useState(null)
  const [replying, setReplying] = useState(false)
  const [replyMessage, setReplyMessage] = useState('')
  const [replyError, setReplyError] = useState('')
  const [replySuccess, setReplySuccess] = useState('')
  const cancelled = useRef(false)

  const loadTicket = useCallback(async () => {
    if (!ticketId) {
      navigate('/account/support')
      return
    }
    if (!isAuthenticated) {
      setLoading(false)
      return
    }
    setError('')
    await Promise.resolve()
    setLoading(true)
    try {
      const response = await getCustomerTicket(ticketId)
      const data = response?.data
      if (!cancelled.current) {
        if (!data) {
          setError('Ticket not found.')
          setLoading(false)
          return
        }
        setTicket(data)
      }
    } catch (err) {
      if (!cancelled.current) {
        setError(err.message || 'The ticket could not be loaded.')
        setLoading(false)
      }
    } finally {
      if (!cancelled.current) setLoading(false)
    }
  }, [ticketId, isAuthenticated, navigate])

  useEffect(() => {
    cancelled.current = false
    queueMicrotask(() => loadTicket())
    return () => { cancelled.current = true }
  }, [loadTicket])

  const handleRetry = () => {
    loadTicket()
  }

  async function handleReply(event) {
    event.preventDefault()
    setReplying(true)
    setReplyError('')
    setReplySuccess('')
    try {
      await replyToCustomerTicket(ticketId, replyMessage)
      setReplyMessage('')
      setReplySuccess('Your reply has been sent.')
    } catch (err) {
      setReplyError(err.message || 'Your reply could not be sent.')
    } finally {
      setReplying(false)
    }
  }

  if (!isAuthenticated) {
    return (
      <div className="account-page">
        <SEO title="Support | JOJO HUB" />
        <div className="account-page-header">
          <h1 className="account-page-title">Support</h1>
        </div>
        <section className="account-empty-panel" aria-labelledby="support-signin-heading">
          <span className="account-missing-icon" aria-hidden="true">
            <Ticket size={28} />
          </span>
          <h2 id="support-signin-heading" className="account-status-title">Sign in to view support tickets</h2>
          <p className="account-status-description">
            Please sign in to view your support tickets and send replies.
          </p>
        </section>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="account-page">
        <SEO title="Support | JOJO HUB" />
        <div className="account-page-header">
          <h1 className="account-page-title">Support</h1>
        </div>
        <div className="account-status-panel" role="status">
          <span className="auth-spinner" aria-hidden="true" />
          <span>Loading ticket…</span>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="account-page">
        <SEO title="Support | JOJO HUB" />
        <div className="account-page-header">
          <h1 className="account-page-title">Support</h1>
        </div>
        <section className="account-status-panel" aria-labelledby="support-error-heading" role="alert">
          <h2 id="support-error-heading" className="account-status-title">
            <AlertCircle size={18} aria-hidden="true" />
            Unable to load ticket
          </h2>
          <p>{error}</p>
          <div className="account-status-actions">
            <button type="button" className="btn btn-primary" onClick={handleRetry}>
              <RefreshCw size={16} aria-hidden="true" />
              Try again
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate('/account/support')}>
              Back to tickets
            </button>
          </div>
        </section>
      </div>
    )
  }

  if (!ticket) {
    navigate('/account/support')
    return null
  }

  const isClosed = ticket.status === 'resolved' || ticket.status === 'closed'

  return (
    <div className="account-page">
      <SEO title={`Ticket ${ticket.ticketNumber || ticket.id} | JOJO HUB Support`} />
      <div className="account-page-header">
        <Link to="/account/support" className="btn btn-secondary btn-sm">
          <ArrowLeft size={14} aria-hidden="true" />
          Back to tickets
        </Link>
        <div>
          <h1 className="account-page-title">Support ticket</h1>
          <p className="account-page-description">
            Ticket <strong>{ticket.ticketNumber || ticket.id}</strong> &middot;
            <span className={`${statusClass(ticket.status)} support-badge`}>
              {STATUS_LABELS[ticket.status] || ticket.status}
            </span>
          </p>
        </div>
      </div>

      <section className="account-panel" aria-labelledby="ticket-details-heading">
        <div className="account-panel-header">
          <h2 id="ticket-details-heading" className="account-panel-title">Ticket details</h2>
        </div>
        <dl className="support-ticket-detail-list">
          <div className="support-ticket-detail-row">
            <dt>Ticket number</dt>
            <dd>{ticket.ticketNumber || ticket.id}</dd>
          </div>
          <div className="support-ticket-detail-row">
            <dt>Category</dt>
            <dd>{ticket.category ? ticket.category.charAt(0).toUpperCase() + ticket.category.slice(1) : '—'}</dd>
          </div>
          <div className="support-ticket-detail-row">
            <dt>Priority</dt>
            <dd>{ticket.priority ? ticket.priority.charAt(0).toUpperCase() + ticket.priority.slice(1) : '—'}</dd>
          </div>
          <div className="support-ticket-detail-row">
            <dt>Status</dt>
            <dd>
              <span className={`${statusClass(ticket.status)} support-badge`}>
                {STATUS_LABELS[ticket.status] || ticket.status}
              </span>
            </dd>
          </div>
          <div className="support-ticket-detail-row">
            <dt>Subject</dt>
            <dd>{ticket.subject}</dd>
          </div>
          <div className="support-ticket-detail-row">
            <dt>Created</dt>
            <dd>{ticket.createdAt ? new Date(ticket.createdAt).toLocaleString() : '—'}</dd>
          </div>
          <div className="support-ticket-detail-row">
            <dt>Last updated</dt>
            <dd>{ticket.updatedAt ? new Date(ticket.updatedAt).toLocaleString() : '—'}</dd>
          </div>
        </dl>

        <div className="support-ticket-description">
          <h3 className="support-ticket-section-title">Your request</h3>
          <p className="support-ticket-description-text">{ticket.description}</p>
        </div>
      </section>

      <section className="account-panel" aria-labelledby="conversation-heading">
        <div className="account-panel-header">
          <div>
            <h2 id="conversation-heading" className="account-panel-title">Conversation</h2>
            <p>Messages exchanged with the support team.</p>
          </div>
        </div>

        <div className="support-conversation" role="log" aria-label="Ticket conversation">
          {ticket.messages && ticket.messages.length > 0 ? (
            ticket.messages.map((message, index) => (
              <div key={message._id || index} className={`support-message ${message.senderType === 'customer' ? 'support-message--outgoing' : 'support-message--incoming'}`}>
                <div className="support-message-header">
                  <span className="support-message-sender">
                    {message.senderType === 'customer' ? 'You' : message.senderName || 'Support team'}
                    {message.senderType === 'admin' && message.isInternal ? ' (internal note)' : ''}
                  </span>
                  <time className="support-message-time">
                    {message.createdAt ? new Date(message.createdAt).toLocaleString() : '—'}
                  </time>
                </div>
                <p className="support-message-text">{message.message}</p>
              </div>
            ))
          ) : (
            <div className="support-conversation-empty">
              <p>No messages yet. Start the conversation below.</p>
            </div>
          )}
        </div>

        {replyError && (
          <p className="account-form-error" role="alert">
            <AlertCircle size={16} aria-hidden="true" />
            {replyError}
          </p>
        )}
        {replySuccess && (
          <p className="account-form-success" role="status">
            <CheckCircle2 size={16} aria-hidden="true" />
            {replySuccess}
          </p>
        )}

        {!isClosed ? (
          <form className="support-reply-form" onSubmit={handleReply}>
            <div className="support-form-field">
              <label htmlFor="ticket-reply-message">Your reply</label>
              <textarea
                id="ticket-reply-message"
                className="support-form-input"
                value={replyMessage}
                onChange={(e) => setReplyMessage(e.target.value)}
                rows="4"
                required
                maxLength="5000"
                placeholder="Type your reply…"
                disabled={replying}
              />
            </div>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={replying || !replyMessage.trim()}
            >
              {replying ? (<><Save size={16} aria-hidden="true" /> Sending…</>) : (
                <>
                  <Mail size={16} aria-hidden="true" />
                  Send reply
                </>
              )}
            </button>
          </form>
        ) : (
          <p className="support-ticket-closed-notice">
            This ticket is <strong>{STATUS_LABELS[ticket.status]}</strong>. Replies are not accepted on closed tickets.
          </p>
        )}
      </section>
    </div>
  )
}
