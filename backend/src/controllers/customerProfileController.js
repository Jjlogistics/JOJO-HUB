import {
  CustomerIdentityConflictError,
  CustomerProfileService,
  CustomerProfileUnavailableError,
} from '../services/customerProfileService.js'

function errorResponse(res, status, code, message) {
  return res.status(status).json({ error: { code, message } })
}

export function createCustomerProfileController(service = new CustomerProfileService()) {
  return {
    async me(req, res) {
      if (!req.firebaseIdentity?.uid) {
        return errorResponse(res, 401, 'AUTHENTICATION_REQUIRED', 'Authentication is required.')
      }
      try {
        const result = await service.getOrProvision(req.firebaseIdentity, req.firebaseUserRecord)
        return res.status(result.created ? 201 : 200).json({
          data: result.profile,
          meta: { created: result.created },
        })
      } catch (error) {
        if (error instanceof CustomerIdentityConflictError) {
          return errorResponse(res, 409, 'CUSTOMER_IDENTITY_CONFLICT',
            'This account cannot be linked automatically. Please contact support.')
        }
        if (error instanceof CustomerProfileUnavailableError) {
          return errorResponse(res, 503, 'CUSTOMER_PROFILE_UNAVAILABLE',
            'Customer profile is temporarily unavailable.')
        }
        return errorResponse(res, 503, 'CUSTOMER_PROFILE_UNAVAILABLE',
          'Customer profile is temporarily unavailable.')
      }
    },
  }
}