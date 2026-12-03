import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, RefreshCw, Save, Ticket, Clock, CheckCircle2, AlertCircle } from 'lucide-react'
import SEO from '../components/seo/SEO'
import { useAuth } from '../hooks/useAuth'
import {
  createCustomerTicket,
  listCustomerTickets,
  TICKET_CATEGORIES,
  TICKET_STATUSES,
} from '../services/ticketApi'
import { getPageMetadata } from '../config/site'

const STATUS_LABELS = Object.fromEntries(TICKET_STATUSES.map((s) => [s.value, s.label]))

function statusClass(status) {
  return `support-badge support-badge-${status}`
}

export default function Support() {
  const { user, isAuthenticated } = useAuth()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tickets, setTickets] = useState([])
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [submitSuccess, setSubmitSuccess] = useState('')
  const cancelled = useRef(false)

  const metadata = getPageMetadata('support')

  const loadTickets = useCallback(async () => {
    if (!isAuthenticated || !user?.uid) {
      setTickets([])
      setLoading(false)
      return
    }
    setError('')
    await Promise.resolve()
    setLoading(true)
    try {
      const response = await listCustomerTickets({ page: 1, limit: 50 })
      if (!cancelled.current) {
        setTickets(Array.isArray(response?.data) ? response.data : [])
      }
    } catch (err) {
      if (!cancelled.current) {
        setError(err.message || 'Your support tickets could not be loaded.')
      }
    } finally {
      if (!cancelled.current) setLoading(false)
    }
  }, [isAuthenticated, user?.uid])

  useEffect(() => {
    cancelled.current = false
    queueMicrotask(() => loadTickets())
    return () => { cancelled.current = true }
  }, [loadTickets])

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitting(true)
    setSubmitError('')
    setSubmitSuccess('')
    const form = event.currentTarget
    const category = form.elements.category.value
    const subject = form.elements.subject.value
    const description = form.elements.description.value
    const priority = form.elements.priority.value
    const customerName = form.elements.customerName.value.trim() || null

    try {
      await createCustomerTicket({ category, subject, description, priority, customerName })
      setSubmitSuccess('Your support ticket has been submitted.')
      form.reset()
    } catch (err) {
      setSubmitError(err.message || 'Your ticket could not be submitted. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleRetry = () => {
    loadTickets()
  }

  if (!isAuthenticated) {
    return (
      <div className="account-page">
        <SEO title={metadata?.title || 'Support'} />
        <div className="account-page-header">
          <h1 className="account-page-title">Support</h1>
        </div>
        <section className="account-empty-panel" aria-labelledby="support-signin-heading">
          <span className="account-missing-icon" aria-hidden="true">
            <Ticket size={28} />
          </span>
          <h2 id="support-signin-heading" className="account-status-title">Sign in to access support</h2>
          <p className="account-status-description">
            Please sign in to submit and view your support tickets.
          </p>
        </section>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="account-page">
        <SEO title={metadata?.title || 'Support'} />
        <div className="account-page-header">
          <h1 className="account-page-title">Support</h1>
        </div>
        <div className="account-status-panel" role="status">
          <span className="auth-spinner" aria-hidden="true" />
          <span>Loading your support tickets…</span>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="account-page">
        <SEO title={metadata?.title || 'Support'} />
        <div className="account-page-header">
          <h1 className="account-page-title">Support</h1>
        </div>
        <section className="account-status-panel" aria-labelledby="support-error-heading" role="alert">
          <h2 id="support-error-heading" className="account-status-title">
            <AlertCircle size={18} aria-hidden="true" />
            Unable to load tickets
          </h2>
          <p>{error}</p>
          <div className="account-status-actions">
            <button type="button" className="btn btn-primary" onClick={handleRetry}>
              <RefreshCw size={16} aria-hidden="true" />
              Try again
            </button>
          </div>
        </section>
      </div>
    )
  }

  const openTickets = tickets.filter((t) => t.status === 'open' || t.status === 'pending')
  const resolvedTickets = tickets.filter((t) => t.status === 'resolved' || t.status === 'closed')

  return (
    <div className="account-page">
      <SEO title={metadata?.title || 'Support | JOJO HUB'} />
      <div className="account-page-header">
        <div>
          <h1 className="account-page-title">Support</h1>
          <p className="account-page-description">
            Get help from the JOJO HUB support team. Submit a new ticket or continue an existing conversation.
          </p>
        </div>
      </div>

      {submitSuccess && (
        <p className="account-form-success" role="status">
          <CheckCircle2 size={16} aria-hidden="true" />
          {submitSuccess}
        </p>
      )}
      {submitError && (
        <p className="account-form-error" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          {submitError}
        </p>
      )}

      <section className="account-panel" aria-labelledby="new-ticket-heading">
        <div className="account-panel-header">
          <h2 id="new-ticket-heading" className="account-panel-title">New support ticket</h2>
        </div>
        <form className="support-form" onSubmit={handleSubmit}>
          <div className="support-form-grid">
            <div className="support-form-field">
              <label htmlFor="ticket-category">Category</label>
              <select id="ticket-category" name="category" className="support-form-input" required>
                <option value="">Select a category</option>
                {TICKET_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
            <div className="support-form-field">
              <label htmlFor="ticket-priority">Priority</label>
              <select id="ticket-priority" name="priority" className="support-form-input" defaultValue="medium">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div className="support-form-field support-form-field-full">
              <label htmlFor="ticket-subject">Subject</label>
              <input
                id="ticket-subject"
                name="subject"
                className="support-form-input"
                type="text"
                maxLength="200"
                required
                placeholder="Briefly summarise your issue"
              />
            </div>
            <div className="support-form-field support-form-field-full">
              <label htmlFor="ticket-customer-name">Your name (optional)</label>
              <input
                id="ticket-customer-name"
                name="customerName"
                className="support-form-input"
                type="text"
                maxLength="100"
                placeholder="How should we address you?"
              />
            </div>
            <div className="support-form-field support-form-field-full">
              <label htmlFor="ticket-description">Description</label>
              <textarea
                id="ticket-description"
                name="description"
                className="support-form-input"
                rows="6"
                required
                maxLength="5000"
                placeholder="Please describe your issue in as much detail as possible."
              />
            </div>
          </div>
          <div className="support-form-actions">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting ? (<><Save size={16} aria-hidden="true" /> Submitting…</>) : (
                <>
                  <Ticket size={16} aria-hidden="true" />
                  Submit ticket
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      <section className="account-panel" aria-labelledby="your-tickets-heading">
        <div className="account-panel-header">
          <div>
            <h2 id="your-tickets-heading" className="account-panel-title">Your support tickets</h2>
            <p>Track the status of your tickets and read replies from our team.</p>
          </div>
          <div className="account-panel-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleRetry}
              disabled={loading}
            >
              <RefreshCw size={16} aria-hidden="true" />
              Refresh
            </button>
          </div>
        </div>

        {tickets.length === 0 ? (
          <section className="account-empty-panel" aria-labelledby="no-tickets-heading">
            <span className="account-missing-icon" aria-hidden="true">
              <Ticket size={28} />
            </span>
            <h3 id="no-tickets-heading" className="account-status-title">No support tickets yet.</h3>
            <p className="account-status-description">
              Use the form above to submit your first support ticket.
            </p>
          </section>
        ) : (
          <>
            {openTickets.length > 0 && (
              <div className="support-ticket-group">
                <h3 className="support-group-title">Open &amp; pending</h3>
                <ul className="support-ticket-list" role="list" aria-label="Open and pending tickets">
                  {openTickets.map((ticket) => (
                    <li key={ticket.id} className="support-ticket-card">
                      <article className="support-ticket-main">
                        <div className="support-ticket-meta">
                          <div className="support-ticket-number">
                            <span className="support-ticket-label">Ticket</span>
                            <strong>{ticket.ticketNumber || ticket.id}</strong>
                          </div>
                          <time dateTime={ticket.updatedAt}>
                            <Clock size={14} aria-hidden="true" />
                            {ticket.updatedAt ? new Date(ticket.updatedAt).toLocaleDateString() : '—'}
                          </time>
                        </div>
                        <div className="support-ticket-status-group">
                          <span className={`${statusClass(ticket.status)} support-ticket-badge`}>
                            {STATUS_LABELS[ticket.status] || ticket.status}
                          </span>
                          <span className="support-ticket-priority">
                            {ticket.priority ? ticket.priority.charAt(0).toUpperCase() + ticket.priority.slice(1) : '—'}
                          </span>
                        </div>
                      </article>
                      <div className="support-ticket-summary">
                        <strong>{ticket.subject}</strong>
                        <p className="support-ticket-excerpt">
                          {(ticket.messages && ticket.messages.length > 0 ? ticket.messages[ticket.messages.length - 1].message : ticket.description) || ''}
                        </p>
                      </div>
                      <footer className="support-ticket-actions">
                        <Link
                          to={`/account/support/tickets/${ticket.id}`}
                          className="btn btn-secondary btn-sm support-view-btn"
                        >
                          View <ArrowRight size={14} aria-hidden="true" />
                        </Link>
                      </footer>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {resolvedTickets.length > 0 && (
              <div className="support-ticket-group">
                <h3 className="support-group-title">Resolved &amp; closed</h3>
                <ul className="support-ticket-list" role="list" aria-label="Resolved and closed tickets">
                  {resolvedTickets.map((ticket) => (
                    <li key={ticket.id} className="support-ticket-card">
                      <article className="support-ticket-main">
                        <div className="support-ticket-meta">
                          <div className="support-ticket-number">
                            <span className="support-ticket-label">Ticket</span>
                            <strong>{ticket.ticketNumber || ticket.id}</strong>
                          </div>
                          <time dateTime={ticket.updatedAt}>
                            <Clock size={14} aria-hidden="true" />
                            {ticket.updatedAt ? new Date(ticket.updatedAt).toLocaleDateString() : '—'}
                          </time>
                        </div>
                        <div className="support-ticket-status-group">
                          <span className={`${statusClass(ticket.status)} support-ticket-badge`}>
                            {STATUS_LABELS[ticket.status] || ticket.status}
                          </span>
                          <span className="support-ticket-priority">
                            {ticket.priority ? ticket.priority.charAt(0).toUpperCase() + ticket.priority.slice(1) : '—'}
                          </span>
                        </div>
                      </article>
                      <div className="support-ticket-summary">
                        <strong>{ticket.subject}</strong>
                        <p className="support-ticket-excerpt">
                          {(ticket.messages && ticket.messages.length > 0 ? ticket.messages[ticket.messages.length - 1].message : ticket.description) || ''}
                        </p>
                      </div>
                      <footer className="support-ticket-actions">
                        <Link
                          to={`/account/support/tickets/${ticket.id}`}
                          className="btn btn-secondary btn-sm support-view-btn"
                        >
                          View <ArrowRight size={14} aria-hidden="true" />
                        </Link>
                      </footer>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  )
}
