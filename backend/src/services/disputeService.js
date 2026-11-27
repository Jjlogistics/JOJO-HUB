import { ObjectId } from 'mongodb'
import { DisputeRepository } from '../repositories/disputeRepository.js'
import * as model from '../models/disputeModel.js'

const MAX_LIMIT = 50
function parsePagination(q){const page=/^[1-9]\d*$/.test(String(q.page||'1'))?Number(q.page||'1'):1;const raw=/^[1-9]\d*$/.test(String(q.limit||'20'))?Number(q.limit||'20'):20;return{page,limit:Math.min(raw,MAX_LIMIT)}}

export class DisputeService {
  constructor({ disputeRepository }={}) {
    this.repository = disputeRepository || new DisputeRepository(undefined)
  }
  async create(data) {
    const v = model.validateDispute(data)
    if (!v.valid) { const e=new Error('Validation failed'); e.code='VALIDATION_ERROR'; e.errors=v.errors; throw e }
    const created = await this.repository.create(v.value)
    return model.sanitize(created)
  }
  async listForCustomer(customerId,{page=1,limit=20}={}) {
    const {page:p,limit:l}=parsePagination({page:String(page),limit:String(limit)})
    const all = await this.repository.findByCustomer(customerId)
    const skip=(p-1)*l
    return { items: all.slice(skip,skip+l).map(model.sanitize), total: all.length, page:p, limit:l }
  }
  async listAll({page=1,limit=20,status,search}={}) {
    const {page:p,limit:l}=parsePagination({page:String(page),limit:String(limit)})
    const filter={}
    if (status) filter.status=status
    let all = await this.repository.collection.find(filter).sort({createdAt:-1}).toArray()
    const term = search ? String(search).trim().toLowerCase() : ''
    if (term) {
      all = all.filter(d => [d.customerId, d.orderId, d.category, d.status, d.id, d._id]
        .some(v => String(v ?? '').toLowerCase().includes(term)))
    }
    const skip=(p-1)*l
    return { items: all.slice(skip,skip+l).map(model.sanitize), total: all.length, page:p, limit:l }
  }
  async get(id) { return model.sanitize(await this.repository.findById(id)) }
  async stats() {
    const col = this.repository.collection
    const [total, open, resolved] = await Promise.all([
      col.countDocuments({}),
      col.countDocuments({ status: { $in: ['open', 'under_investigation', 'awaiting_customer'] } }),
      col.countDocuments({ status: { $in: ['resolved', 'closed'] } }),
    ])
    return { total, open, resolved }
  }
  async update(id, data, adminId) {
    const v = model.validateDisputeUpdate(data)
    if (!v.valid) { const e=new Error('Validation failed'); e.code='VALIDATION_ERROR'; e.errors=v.errors; throw e }
    const existing = await this.repository.findById(id)
    if (!existing) { const e=new Error('Not found'); e.code='NOT_FOUND'; throw e }
    const set = {}
    if (v.value.status) set.status = v.value.status
    if (v.value.resolution) set.resolution = v.value.resolution
    if (v.value.status==='resolved'||v.value.status==='closed') { set.resolvedBy=adminId; set.resolvedAt=new Date() }
    const messages = [...(existing.messages||[])]
    if (v.value.message) messages.push({ from:'admin', text:v.value.message, at:new Date() })
    const history = [...(existing.history||[])]
    if (v.value.status) history.push({ status:v.value.status, at:new Date(), by:adminId })
    const updated = await this.repository.updateById(id, { $set: { ...set, messages, history } })
    return model.sanitize(updated)
  }
  async addCustomerMessage(id, customerId, text) {
    const existing = await this.repository.findById(id)
    if (!existing || existing.customerId !== customerId) { const e=new Error('Not found'); e.code='NOT_FOUND'; throw e }
    const messages = [...(existing.messages||[]), { from:'customer', text, at:new Date() }]
    const updated = await this.repository.updateById(id, { $set: { messages } })
    return model.sanitize(updated)
  }
}
