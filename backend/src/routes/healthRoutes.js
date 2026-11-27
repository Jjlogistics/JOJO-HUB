import { Router } from 'express'
import { healthCheck, livenessCheck } from '../controllers/healthController.js'

const router = Router()
// Liveness: process up, no downstream dependency.
router.get('/health/live', livenessCheck)
// Readiness: actively verifies database connectivity.
router.get('/health', healthCheck)
export default router