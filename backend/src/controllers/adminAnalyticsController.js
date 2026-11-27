import { AdminAnalyticsService } from '../services/adminAnalyticsService.js'

function apiError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } })
}

export function createAdminAnalyticsController({
  analyticsService,
} = {}) {
  const service = analyticsService

  return {
    async summary(req, res) {
      try {
        const { from, to } = req.query || {}
        const data = await service.summary({ from, to })
        return res.json({ data })
      } catch {
        return apiError(res, 500, 'ANALYTICS_SUMMARY_FAILED', 'Analytics summary could not be computed.')
      }
    },

    async ordersOverTime(req, res) {
      try {
        const { from, to, interval } = req.query || {}
        const data = await service.ordersOverTime({ from, to, interval })
        return res.json({ data })
      } catch {
        return apiError(res, 500, 'ANALYTICS_ORDERS_OVER_TIME_FAILED', 'Order volume over time could not be computed.')
      }
    },

    async categoryDistribution(req, res) {
      try {
        const data = await service.categoryDistribution()
        return res.json({ data })
      } catch {
        return apiError(res, 500, 'ANALYTICS_CATEGORY_DISTRIBUTION_FAILED', 'Category distribution could not be computed.')
      }
    },

    async topSellingProducts(req, res) {
      try {
        const { from, to, limit } = req.query || {}
        const rawLimit = /^[1-9]\d*$/.test(String(limit)) ? Number(limit) : 10
        const cappedLimit = Math.min(rawLimit, 50)
        const data = await service.topSellingProducts({ from, to, limit: cappedLimit })
        return res.json({ data })
      } catch {
        return apiError(res, 500, 'ANALYTICS_TOP_PRODUCTS_FAILED', 'Top-selling products could not be computed.')
      }
    },

    async customerRegistrations(req, res) {
      try {
        const { from, to } = req.query || {}
        const data = await service.customerRegistrationsOverTime({ from, to })
        return res.json({ data })
      } catch {
        return apiError(res, 500, 'ANALYTICS_CUSTOMER_TRENDS_FAILED', 'Customer registration trends could not be computed.')
      }
    },

    async lowStock(req, res) {
      try {
        const { threshold } = req.query || {}
        const data = await service.lowStockProducts({ threshold })
        return res.json({ data })
      } catch {
        return apiError(res, 500, 'ANALYTICS_LOW_STOCK_FAILED', 'Low stock products could not be retrieved.')
      }
    },

    async supplierStats(req, res) {
      try {
        const data = await service.supplierStats()
        return res.json({ data })
      } catch {
        return apiError(res, 500, 'ANALYTICS_SUPPLIER_STATS_FAILED', 'Supplier stats could not be computed.')
      }
    },
  }
}
