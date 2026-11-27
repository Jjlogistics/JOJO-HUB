import { ObjectId } from 'mongodb'
import { TicketService } from '../services/ticketService.js'

function apiError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } })
}

export function createTicketController({ ticketService } = {}) {
  const service = ticketService || new TicketService()

  return {
    async create(req, res) {
      try {
        const customerId = req.firebaseIdentity?.uid
        const customerEmail = req.firebaseIdentity?.email
        if (!customerId || !customerEmail) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Authentication is required.')
        }

        const {
          category,
          subject,
          description,
          priority,
          customerName,
        } = req.body || {}

        const ticket = await service.createTicket({
          customerId,
          customerEmail,
          customerName,
          category,
          subject,
          description,
          priority,
        })
        return res.status(201).json({ data: ticket })
      } catch (error) {
        if (error.code === 'VALIDATION_ERROR') {
          return apiError(res, 400, 'VALIDATION_ERROR', error.message || 'Invalid ticket data.', error.errors)
        }
        return apiError(res, 500, 'TICKET_CREATE_FAILED', 'Ticket could not be created.')
      }
    },

    async list(req, res) {
      try {
        const customerId = req.firebaseIdentity?.uid
        if (!customerId) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Authentication is required.')
        }
        const result = await service.listCustomerTickets(customerId, {
          page: req.query.page,
          limit: req.query.limit,
          status: req.query.status,
          search: req.query.search,
        })
        return res.json(result)
      } catch {
        return apiError(res, 500, 'TICKET_LIST_FAILED', 'Tickets could not be listed.')
      }
    },

    async get(req, res) {
      try {
        const customerId = req.firebaseIdentity?.uid
        if (!customerId) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Authentication is required.')
        }
        if (!ObjectId.isValid(req.params.ticketId)) {
          return apiError(res, 400, 'INVALID_TICKET_ID', 'Ticket ID is invalid.')
        }
        const ticket = await service.getCustomerTicket(req.params.ticketId, customerId)
        if (!ticket) {
          return apiError(res, 404, 'TICKET_NOT_FOUND', 'Ticket not found.')
        }
        return res.json({ data: ticket })
      } catch {
        return apiError(res, 500, 'TICKET_GET_FAILED', 'Ticket could not be retrieved.')
      }
    },

    async reply(req, res) {
      try {
        const customerId = req.firebaseIdentity?.uid
        const customerEmail = req.firebaseIdentity?.email
        if (!customerId) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Authentication is required.')
        }
        if (!ObjectId.isValid(req.params.ticketId)) {
          return apiError(res, 400, 'INVALID_TICKET_ID', 'Ticket ID is invalid.')
        }

        const { message } = req.body || {}
        const ticket = await service.getCustomerTicket(req.params.ticketId, customerId)
        if (!ticket) {
          return apiError(res, 404, 'TICKET_NOT_FOUND', 'Ticket not found.')
        }

        const closedStatuses = ['resolved', 'closed']
        if (closedStatuses.includes(ticket.status)) {
          return apiError(res, 400, 'TICKET_CLOSED', 'Replies are not accepted on a closed ticket.')
        }

        const created = await service.addCustomerMessage(req.params.ticketId, customerId, {
          senderId: customerId,
          senderName: customerEmail,
          message,
        })
        if (!created) {
          return apiError(res, 404, 'TICKET_NOT_FOUND', 'Ticket not found.')
        }
        return res.status(201).json({ data: created })
      } catch (error) {
        if (error.code === 'VALIDATION_ERROR') {
          return apiError(res, 400, 'VALIDATION_ERROR', error.message || 'Invalid message.', error.errors)
        }
        return apiError(res, 500, 'TICKET_REPLY_FAILED', 'Reply could not be sent.')
      }
    },
  }
}
