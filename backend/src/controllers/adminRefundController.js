import { ObjectId } from 'mongodb'
import { RefundService } from '../services/refundService.js'

function apiError(res,status,code,message,errors){const b={error:{code,message}};if(errors)b.error.errors=errors;return res.status(status).json(b)}

export function createAdminRefundController({refundService}={}) {
  const service = refundService || new RefundService()
  return {
    async stats(req,res){try{if(!req.admin)return apiError(res,401,'AUTHENTICATION_REQUIRED','Administrator authentication is required.');const r=await service.stats();return res.json(r)}catch{return apiError(res,500,'REFUND_STATS_FAILED','Refund statistics could not be retrieved.')}},
    async list(req,res){try{if(!req.admin)return apiError(res,401,'AUTHENTICATION_REQUIRED','Administrator authentication is required.');const r=await service.listAll({page:req.query.page,limit:req.query.limit,status:req.query.status,search:req.query.search});return res.json(r)}catch{return apiError(res,500,'REFUND_LIST_FAILED','Refunds could not be listed.')}},
    async get(req,res){try{if(!req.admin)return apiError(res,401,'AUTHENTICATION_REQUIRED','Administrator authentication is required.');if(!ObjectId.isValid(req.params.id))return apiError(res,400,'INVALID_REFUND_ID','Refund ID is invalid.');const r=await service.get(req.params.id);if(!r)return apiError(res,404,'REFUND_NOT_FOUND','Refund not found.');return res.json(r)}catch{return apiError(res,500,'REFUND_GET_FAILED','Refund could not be retrieved.')}},
    async updateStatus(req,res){try{if(!req.admin)return apiError(res,401,'AUTHENTICATION_REQUIRED','Administrator authentication is required.');if(!ObjectId.isValid(req.params.id))return apiError(res,400,'INVALID_REFUND_ID','Refund ID is invalid.');const r=await service.updateStatus(req.params.id,req.body,req.admin.id||req.admin._id);return res.json(r)}catch(e){if(e.code==='VALIDATION_ERROR')return apiError(res,400,'VALIDATION_ERROR','Validation failed.',e.errors);return apiError(res,500,'REFUND_UPDATE_FAILED','Refund could not be updated.')}},
  }
}
