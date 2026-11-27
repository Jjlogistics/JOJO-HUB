import { requireString, optionalString, requireNumber, withTimestamps } from './common.js'

export const COLLECTION = 'supportTickets'

export const TICKET_STATUSES = Object.freeze(['open', 'pending', 'resolved', 'closed'])

export const TICKET_CATEGORIES = Object.freeze([
  'general',
  'billing',
  'technical',
  'order',
  'account',
  'other',
])

export const TICKET_PRIORITIES = Object.freeze(['low', 'medium', 'high', 'urgent'])

const MAX_SUBJECT_LENGTH = 200
const MAX_DESCRIPTION_LENGTH = 5000
const MAX_MESSAGE_LENGTH = 5000

function isValidObjectId(value) {
  return typeof value === 'string' && value.length === 24
}

export function validateTicket(data = {}) {
  const errors = []
  requireString(data.customerId, 'customerId', errors)
  requireString(data.customerEmail, 'customerEmail', errors)
  requireString(data.category, 'category', errors)
  if (!TICKET_CATEGORIES.includes(data.category)) errors.push('category is invalid')
  requireString(data.subject, 'subject', errors)
  if (typeof data.subject === 'string' && data.subject.length > MAX_SUBJECT_LENGTH) {
    errors.push(`subject must not exceed ${MAX_SUBJECT_LENGTH} characters`)
  }
  requireString(data.description, 'description', errors)
  if (typeof data.description === 'string' && data.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.push(`description must not exceed ${MAX_DESCRIPTION_LENGTH} characters`)
  }
  if (data.priority !== undefined && data.priority !== null && !TICKET_PRIORITIES.includes(data.priority)) {
    errors.push('priority is invalid')
  }
  if (errors.length) return { valid: false, errors }
  return {
    valid: true,
    value: withTimestamps({
      ...data,
      status: data.status || 'open',
      priority: data.priority || 'medium',
      assignedTo: data.assignedTo || null,
      assignedAdminName: data.assignedAdminName || null,
      messages: Array.isArray(data.messages) ? data.messages : [],
      resolvedAt: null,
      closedAt: null,
    }),
  }
}

export function validateTicketUpdate(data = {}) {
  const errors = []
  if (data.status !== undefined && !TICKET_STATUSES.includes(data.status)) errors.push('status is invalid')
  if (data.priority !== undefined && data.priority !== null && !TICKET_PRIORITIES.includes(data.priority)) {
    errors.push('priority is invalid')
  }
  optionalString(data.assignedAdminName, 'assignedAdminName', errors)
  if (errors.length) return { valid: false, errors }
  return { valid: true, value: data }
}

export function validateMessage(data = {}) {
  const errors = []
  requireString(data.senderType, 'senderType', errors)
  if (!['customer', 'admin'].includes(data.senderType)) errors.push('senderType is invalid')
  requireString(data.senderId, 'senderId', errors)
  requireString(data.senderName, 'senderName', errors)
  requireString(data.message, 'message', errors)
  if (typeof data.message === 'string' && data.message.length > MAX_MESSAGE_LENGTH) {
    errors.push(`message must not exceed ${MAX_MESSAGE_LENGTH} characters`)
  }
  if (errors.length) return { valid: false, errors }
  return {
    valid: true,
    value: {
      ...data,
      createdAt: data.createdAt || new Date(),
      isInternal: data.senderType === 'admin' && !!data.isInternal,
    },
  }
}

export function sanitize(ticket) {
  if (!ticket) return null
  return {
    ...ticket,
    id: String(ticket._id || ticket.id || ''),
    ticketNumber: ticket.ticketNumber || String(ticket._id || '').slice(-8).toUpperCase(),
  }
}

export const indexes = [
  { key: { customerId: 1, createdAt: -1 } },
  { key: { status: 1, createdAt: -1 } },
  { key: { ticketNumber: 1 }, unique: true },
]
