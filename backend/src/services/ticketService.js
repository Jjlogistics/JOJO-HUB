import { ObjectId } from 'mongodb'
import { TicketRepository } from '../repositories/ticketRepository.js'
import * as model from '../models/ticketModel.js'
import { ActivityLogService } from './activityLogService.js'

const MAX_LIMIT = 50

function parsePagination(query) {
  const page = /^[1-9]\d*$/.test(String(query.page || '1')) ? Number(query.page || '1') : 1
  const rawLimit = /^[1-9]\d*$/.test(String(query.limit || '20')) ? Number(query.limit || '20') : 20
  const limit = Math.min(rawLimit, MAX_LIMIT)
  return { page, limit }
}

function escapeRegex(term) {
  return String(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export class TicketService {
  constructor({ ticketRepository, activityLogService } = {}) {
    this.repository = ticketRepository || new TicketRepository(undefined)
    this.activityLogService = activityLogService
  }

  async createTicket({ customerId, customerEmail, customerName, category, subject, description, priority }) {
    const validation = model.validateTicket({
      customerId,
      customerEmail,
      customerName,
      category,
      subject,
      description,
      priority,
    })
    if (!validation.valid) {
      const error = new Error('Validation failed')
      error.code = 'VALIDATION_ERROR'
      error.errors = validation.errors
      throw error
    }

    const ticketNumber = await this.repository.generateTicketNumber()
    const now = new Date()
    const doc = {
      ...validation.value,
      ticketNumber,
      customerName: customerName || null,
      messages: [
        {
          _id: new ObjectId(),
          senderType: 'customer',
          senderId: customerId,
          senderName: customerName || customerEmail,
          senderEmail: customerEmail,
          message: description,
          createdAt: now,
          isInternal: false,
        },
      ],
    }

    const created = await this.repository.create(doc)
    return model.sanitize(created)
  }

  async listCustomerTickets(customerId, { page = 1, limit = 20, status, search } = {}) {
    const { page: p, limit: l } = parsePagination({ page: String(page), limit: String(limit) })
    const skip = (p - 1) * l
    const filter = { customerId }
    if (status) filter.status = status
    if (search) {
      const term = escapeRegex(search).slice(0, 100)
      filter.$or = [
        { ticketNumber: { $regex: term, $options: 'i' } },
        { subject: { $regex: term, $options: 'i' } },
        { status: { $regex: term, $options: 'i' } },
      ]
    }
    const [items, total] = await Promise.all([
      this.repository.collection
        .find(filter)
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(l)
        .toArray(),
      this.repository.collection.countDocuments(filter),
    ])
    return {
      data: items.map(model.sanitize),
      pagination: { page: p, limit: l, total, totalPages: Math.max(1, Math.ceil(total / l)) },
    }
  }

  async getCustomerTicket(ticketId, customerId) {
    if (!ObjectId.isValid(ticketId)) return null
    const ticket = await this.repository.collection.findOne({
      _id: new ObjectId(ticketId),
      customerId,
    })
    return ticket ? model.sanitize(ticket) : null
  }

  async addCustomerMessage(ticketId, customerId, { senderId, senderName, message }) {
    if (!ObjectId.isValid(ticketId)) return null
    const validation = model.validateMessage({
      senderType: 'customer',
      senderId,
      senderName,
      message,
    })
    if (!validation.valid) {
      const error = new Error('Validation failed')
      error.code = 'VALIDATION_ERROR'
      error.errors = validation.errors
      throw error
    }

    const ticket = await this.repository.collection.findOne({
      _id: new ObjectId(ticketId),
      customerId,
    })
    if (!ticket) return null

    const messageDoc = { ...validation.value, _id: new ObjectId() }
    const result = await this.repository.collection.updateOne(
      { _id: new ObjectId(ticketId) },
      { $push: { messages: messageDoc }, $set: { updatedAt: new Date() } },
    )
    if (result.matchedCount === 0) return null
    return messageDoc
  }

  async listAllTickets({ page = 1, limit = 20, status, category, priority, assignedTo, search, sort } = {}) {
    const { page: p, limit: l } = parsePagination({ page: String(page), limit: String(limit) })
    const skip = (p - 1) * l
    const filter = {}
    if (status) filter.status = status
    if (category) filter.category = category
    if (priority) filter.priority = priority
    if (assignedTo) filter.assignedTo = assignedTo
    if (search) {
      const term = escapeRegex(search).slice(0, 100)
      filter.$or = [
        { ticketNumber: { $regex: term, $options: 'i' } },
        { subject: { $regex: term, $options: 'i' } },
        { customerEmail: { $regex: term, $options: 'i' } },
        { customerId: { $regex: term, $options: 'i' } },
      ]
    }

    const sortOption = {}
    if (sort === 'status') sortOption.status = 1
    else if (sort === 'priority') sortOption.priority = 1
    else sortOption.updatedAt = -1

    const [items, total] = await Promise.all([
      this.repository.collection
        .find(filter)
        .sort(sortOption)
        .skip(skip)
        .limit(l)
        .toArray(),
      this.repository.collection.countDocuments(filter),
    ])
    return {
      data: items.map(model.sanitize),
      pagination: { page: p, limit: l, total, totalPages: Math.max(1, Math.ceil(total / l)) },
    }
  }

  async getTicketById(ticketId) {
    if (!ObjectId.isValid(ticketId)) return null
    const ticket = await this.repository.collection.findOne({ _id: new ObjectId(ticketId) })
    return ticket ? model.sanitize(ticket) : null
  }

  async addAdminMessage(ticketId, { senderId, senderName, senderEmail, message, isInternal }) {
    if (!ObjectId.isValid(ticketId)) return null
    const validation = model.validateMessage({
      senderType: 'admin',
      senderId,
      senderName,
      message,
      isInternal,
    })
    if (!validation.valid) {
      const error = new Error('Validation failed')
      error.code = 'VALIDATION_ERROR'
      error.errors = validation.errors
      throw error
    }

    const ticket = await this.repository.collection.findOne({ _id: new ObjectId(ticketId) })
    if (!ticket) return null

    const messageDoc = { ...validation.value, _id: new ObjectId(), senderEmail: senderEmail || null }
    const result = await this.repository.collection.updateOne(
      { _id: new ObjectId(ticketId) },
      { $push: { messages: messageDoc }, $set: { updatedAt: new Date() } },
    )
    if (result.matchedCount === 0) return null
    return messageDoc
  }

  async updateTicketStatus(ticketId, status, adminId, adminEmail) {
    if (!ObjectId.isValid(ticketId)) return null
    if (!model.TICKET_STATUSES.includes(status)) return null

    const ticket = await this.repository.collection.findOne({ _id: new ObjectId(ticketId) })
    if (!ticket) return null

    const changes = { status, updatedAt: new Date() }
    if (status === 'resolved' && !ticket.resolvedAt) changes.resolvedAt = new Date()
    if (status === 'closed' && !ticket.closedAt) changes.closedAt = new Date()

    const result = await this.repository.collection.updateOne(
      { _id: new ObjectId(ticketId) },
      { $set: changes },
    )
    if (result.matchedCount === 0) return null

    try {
      await this.activityLogService?.log?.({
        adminId,
        adminEmail,
        action: 'ticket.status.change',
        resourceType: 'ticket',
        resourceId: ticketId,
        details: { from: ticket.status, to: status, ticketNumber: ticket.ticketNumber },
        ipAddress: null,
        userAgent: null,
      }).catch(() => {})
    } catch {}

    return this.getTicketById(ticketId)
  }

  async assignTicket(ticketId, adminId, adminName, assigningAdminId) {
    if (!ObjectId.isValid(ticketId)) return null
    const ticket = await this.repository.collection.findOne({ _id: new ObjectId(ticketId) })
    if (!ticket) return null

    const changes = {
      assignedTo: adminId,
      assignedAdminName: adminName || null,
      updatedAt: new Date(),
    }
    if (ticket.status === 'open') changes.status = 'pending'

    const result = await this.repository.collection.updateOne(
      { _id: new ObjectId(ticketId) },
      { $set: changes },
    )
    if (result.matchedCount === 0) return null

    try {
      await this.activityLogService?.log?.({
        adminId: assigningAdminId,
        adminEmail: null,
        action: 'ticket.assign',
        resourceType: 'ticket',
        resourceId: ticketId,
        details: { toAdminId: adminId, toAdminName: adminName, ticketNumber: ticket.ticketNumber },
        ipAddress: null,
        userAgent: null,
      }).catch(() => {})
    } catch {}

    return this.getTicketById(ticketId)
  }
}
