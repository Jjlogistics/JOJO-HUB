import { ObjectId } from 'mongodb'
import { RefundRepository } from '../repositories/refundRepository.js'
import * as model from '../models/refundModel.js'
import { ActivityLogService } from './activityLogService.js'

const MAX_LIMIT = 50
function parsePagination(q){const page=/^[1-9]\d*$/.test(String(q.page||'1'))?Number(q.page||'1'):1;const raw=/^[1-9]\d*$/.test(String(q.limit||'20'))?Number(q.limit||'20'):20;return{page,limit:Math.min(raw,MAX_LIMIT)}}

export class RefundService {
  constructor({ refundRepository, activityLogService }={}) {
    this.repository = refundRepository || new RefundRepository(undefined)
    this.activityLogService = activityLogService
  }
  async createRefundRequest(data) {
    const existing = await this.repository.findByOrder(data.orderId)
    if (existing && existing.some(r=>r.customerId===data.customerId && r.status!=='rejected' && r.status!=='completed')) {
      const e=new Error('Duplicate refund request'); e.code='DUPLICATE_REFUND'; throw e
    }
    const v = model.validateRefundRequest(data)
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
      all = all.filter(r => [r.customerId, r.orderId, r.reason, r.status, r.id, r._id]
        .some(v => String(v ?? '').toLowerCase().includes(term)))
    }
    const skip=(p-1)*l
    return { items: all.slice(skip,skip+l).map(model.sanitize), total: all.length, page:p, limit:l }
  }
  async get(id) {
    const doc = await this.repository.findById(id)
    return model.sanitize(doc)
  }
  async stats() {
    const col = this.repository.collection
    const [total, pending, approved, rejected, completed] = await Promise.all([
      col.countDocuments({}),
      col.countDocuments({ status: { $in: ['requested', 'under_review', 'additional_info_required'] } }),
      col.countDocuments({ status: 'approved' }),
      col.countDocuments({ status: 'rejected' }),
      col.countDocuments({ status: 'completed' }),
    ])
    return { total, pending, approved, rejected, completed }
  }
  async updateStatus(id, data, adminId) {
    const v = model.validateRefundDecision(data)
    if (!v.valid) { const e=new Error('Validation failed'); e.code='VALIDATION_ERROR'; e.errors=v.errors; throw e }
    const existing = await this.repository.findById(id)
    if (!existing) { const e=new Error('Not found'); e.code='NOT_FOUND'; throw e }
    const update = { status: v.value.status, adminNotes: v.value.adminNotes ?? existing.adminNotes, decisionBy: adminId, decisionAt: new Date() }
    const history = [...(existing.history||[]), { status: v.value.status, at: new Date(), by: adminId }]
    const updated = await this.repository.updateById(id, { ...update, history })
    return model.sanitize(updated)
  }
}
