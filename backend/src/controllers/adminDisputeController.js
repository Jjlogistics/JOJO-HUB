import { ObjectId } from 'mongodb'
import { DisputeService } from '../services/disputeService.js'

function apiError(res,status,code,message,errors){const b={error:{code,message}};if(errors)b.error.errors=errors;return res.status(status).json(b)}

export function createAdminDisputeController({disputeService}={}) {
  const service = disputeService || new DisputeService()
  return {
    async stats(req,res){try{if(!req.admin)return apiError(res,401,'AUTHENTICATION_REQUIRED','Administrator authentication is required.');const r=await service.stats();return res.json(r)}catch{return apiError(res,500,'DISPUTE_STATS_FAILED','Dispute statistics could not be retrieved.')}},
    async list(req,res){try{if(!req.admin)return apiError(res,401,'AUTHENTICATION_REQUIRED','Administrator authentication is required.');const r=await service.listAll({page:req.query.page,limit:req.query.limit,status:req.query.status,search:req.query.search});return res.json(r)}catch{return apiError(res,500,'DISPUTE_LIST_FAILED','Disputes could not be listed.')}},
    async get(req,res){try{if(!req.admin)return apiError(res,401,'AUTHENTICATION_REQUIRED','Administrator authentication is required.');if(!ObjectId.isValid(req.params.id))return apiError(res,400,'INVALID_DISPUTE_ID','Dispute ID is invalid.');const r=await service.get(req.params.id);if(!r)return apiError(res,404,'DISPUTE_NOT_FOUND','Dispute not found.');return res.json(r)}catch{return apiError(res,500,'DISPUTE_GET_FAILED','Dispute could not be retrieved.')}},
    async update(req,res){try{if(!req.admin)return apiError(res,401,'AUTHENTICATION_REQUIRED','Administrator authentication is required.');if(!ObjectId.isValid(req.params.id))return apiError(res,400,'INVALID_DISPUTE_ID','Dispute ID is invalid.');const r=await service.update(req.params.id,req.body,req.admin.id||req.admin._id);return res.json(r)}catch(e){if(e.code==='VALIDATION_ERROR')return apiError(res,400,'VALIDATION_ERROR','Validation failed.',e.errors);return apiError(res,500,'DISPUTE_UPDATE_FAILED','Dispute could not be updated.')}},
  }
}
