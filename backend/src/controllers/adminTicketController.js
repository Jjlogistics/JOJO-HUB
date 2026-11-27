import { ObjectId } from 'mongodb'
import { TicketService } from '../services/ticketService.js'

function apiError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } })
}

export function createAdminTicketController({ ticketService } = {}) {
  const service = ticketService || new TicketService()

  return {
    async list(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        const result = await service.listAllTickets({
          page: req.query.page,
          limit: req.query.limit,
          status: req.query.status,
          category: req.query.category,
          priority: req.query.priority,
          assignedTo: req.query.assignedTo,
          search: req.query.search,
          sort: req.query.sort,
        })
        return res.json(result)
      } catch {
        return apiError(res, 500, 'TICKET_LIST_FAILED', 'Tickets could not be listed.')
      }
    },

    async get(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        if (!ObjectId.isValid(req.params.ticketId)) {
          return apiError(res, 400, 'INVALID_TICKET_ID', 'Ticket ID is invalid.')
        }
        const ticket = await service.getTicketById(req.params.ticketId)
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
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        if (!ObjectId.isValid(req.params.ticketId)) {
          return apiError(res, 400, 'INVALID_TICKET_ID', 'Ticket ID is invalid.')
        }

        const { message, isInternal } = req.body || {}
        const admin = req.admin

        const created = await service.addAdminMessage(req.params.ticketId, {
          senderId: admin.id,
          senderName: admin.email,
          senderEmail: admin.email,
          message,
          isInternal: isInternal === true,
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

    async updateStatus(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        if (!ObjectId.isValid(req.params.ticketId)) {
          return apiError(res, 400, 'INVALID_TICKET_ID', 'Ticket ID is invalid.')
        }

        const { status } = req.body || {}
        if (!status) {
          return apiError(res, 400, 'STATUS_REQUIRED', 'A status is required.')
        }

        const ticket = await service.updateTicketStatus(req.params.ticketId, status, req.admin.id, req.admin.email)
        if (!ticket) {
          return apiError(res, 404, 'TICKET_NOT_FOUND', 'Ticket not found.')
        }
        return res.json({ data: ticket })
      } catch {
        return apiError(res, 500, 'TICKET_STATUS_FAILED', 'Ticket status could not be updated.')
      }
    },

    async assign(req, res) {
      try {
        if (!req.admin) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
        }
        if (!ObjectId.isValid(req.params.ticketId)) {
          return apiError(res, 400, 'INVALID_TICKET_ID', 'Ticket ID is invalid.')
        }

        const { adminId, adminName } = req.body || {}
        if (!adminId) {
          return apiError(res, 400, 'ADMIN_ID_REQUIRED', 'An administrator ID is required.')
        }

        const ticket = await service.assignTicket(
          req.params.ticketId,
          adminId,
          adminName,
          req.admin.id,
        )
        if (!ticket) {
          return apiError(res, 404, 'TICKET_NOT_FOUND', 'Ticket not found.')
        }
        return res.json({ data: ticket })
      } catch {
        return apiError(res, 500, 'TICKET_ASSIGN_FAILED', 'Ticket could not be assigned.')
      }
    },
  }
}
