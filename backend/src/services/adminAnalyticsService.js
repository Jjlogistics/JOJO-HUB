import { ObjectId } from 'mongodb'
import { ORDER_STATUSES } from '../models/orderModel.js'

const DEFAULT_LIMIT = 50

function parseDate(value) {
  if (!value || typeof value !== 'string') return null
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return null
  return date
}

function dateRangeFilter(from, to) {
  const filter = {}
  const fromDate = parseDate(from)
  const toDate = parseDate(to)
  if (fromDate || toDate) {
    filter.createdAt = {}
    if (fromDate) filter.createdAt.$gte = fromDate
    if (toDate) {
      const end = new Date(toDate)
      end.setHours(23, 59, 59, 999)
      filter.createdAt.$lte = end
    }
  }
  return filter
}

export class AdminAnalyticsService {
  constructor(db) {
    this.products = db.collection('products')
    this.users = db.collection('users')
    this.orders = db.collection('orders')
    this.suppliers = db.collection('suppliers')
  }

  async supplierStats() {
    const stats = await this.suppliers.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
          inactive: { $sum: { $cond: [{ $eq: ['$status', 'inactive'] }, 1, 0] } },
          suspended: { $sum: { $cond: [{ $eq: ['$status', 'suspended'] }, 1, 0] } },
          pending: { $sum: { $cond: [{ $eq: ['$verificationStatus', 'pending'] }, 1, 0] } },
          approved: { $sum: { $cond: [{ $eq: ['$verificationStatus', 'approved'] }, 1, 0] } },
          rejected: { $sum: { $cond: [{ $eq: ['$verificationStatus', 'rejected'] }, 1, 0] } },
        },
      },
    ]).toArray()

    const s = stats[0] || {}
    return {
      total: s.total || 0,
      active: s.active || 0,
      inactive: s.inactive || 0,
      suspended: s.suspended || 0,
      pendingVerification: s.pending || 0,
      approved: s.approved || 0,
      rejected: s.rejected || 0,
    }
  }

  async summary({ from, to } = {}) {
    const dateFilter = dateRangeFilter(from, to)

    const [
      productStats,
      customerStats,
      orderStats,
    ] = await Promise.all([
      this.products.aggregate([
        { $group: { _id: null, total: { $sum: 1 }, published: { $sum: { $cond: [{ $eq: ['$status', 'published'] }, 1, 0] } }, archived: { $sum: { $cond: [{ $eq: ['$status', 'archived'] }, 1, 0] } }, draft: { $sum: { $cond: [{ $eq: ['$status', 'draft'] }, 1, 0] } } } },
      ]).toArray(),
      this.users.aggregate([
        { $group: { _id: null, total: { $sum: 1 } } },
      ]).toArray(),
      this.orders.aggregate([
        ...(Object.keys(dateFilter).length ? [{ $match: dateFilter }] : []),
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            revenueKobo: {
              $sum: {
                $cond: [{ $eq: ['$paymentStatus', 'paid'] }, { $ifNull: ['$totalAmount', 0] }, 0],
              },
            },
            byStatus: {
              $push: { status: '$status', paymentStatus: '$paymentStatus', totalAmount: { $ifNull: ['$totalAmount', 0] } },
            },
          },
        },
      ]).toArray(),
    ])

    const products = productStats[0] || { total: 0, published: 0, archived: 0, draft: 0 }
    const customers = customerStats[0] || { total: 0 }
    const ordersRaw = orderStats[0] || { total: 0, revenueKobo: 0, byStatus: [] }

    const byStatus = {}
    for (const status of ORDER_STATUSES) byStatus[status] = 0
    for (const entry of ordersRaw.byStatus || []) {
      byStatus[entry.status] = (byStatus[entry.status] || 0) + 1
    }

    return {
      products: {
        total: products.total || 0,
        active: products.published || 0,
        draft: products.draft || 0,
        archived: products.archived || 0,
      },
      customers: { total: customers.total || 0 },
      orders: {
        total: ordersRaw.total || 0,
        revenueKobo: ordersRaw.revenueKobo || 0,
        revenueCurrency: 'NGN',
        byStatus,
      },
      period: { from, to },
    }
  }

  async ordersOverTime({ from, to, interval = 'day' } = {}) {
    const dateFilter = dateRangeFilter(from, to)
    const unit = interval === 'week' ? '%Y-%U' : interval === 'month' ? '%Y-%m' : '%Y-%m-%d'
    return this.orders.aggregate([
      ...(Object.keys(dateFilter).length ? [{ $match: dateFilter }] : []),
      {
        $group: {
          _id: { $dateToString: { format: unit, date: '$createdAt' } },
          count: { $sum: 1 },
          revenueKobo: {
            $sum: {
              $cond: [{ $eq: ['$paymentStatus', 'paid'] }, { $ifNull: ['$totalAmount', 0] }, 0],
            },
          },
        },
      },
      { $sort: { _id: 1 } },
    ]).toArray()
  }

  async categoryDistribution() {
    return this.products.aggregate([
      {
        $group: {
          _id: { $ifNull: ['$category', 'uncategorized'] },
          count: { $sum: 1 },
          published: { $sum: { $cond: [{ $eq: ['$status', 'published'] }, 1, 0] } },
        },
      },
      { $sort: { count: -1 } },
      { $limit: DEFAULT_LIMIT },
    ]).toArray()
  }

  async topSellingProducts({ from, to, limit = 10 } = {}) {
    const dateFilter = dateRangeFilter(from, to)
    return this.orders.aggregate([
      ...(Object.keys(dateFilter).length ? [{ $match: dateFilter }] : []),
      { $match: { paymentStatus: 'paid' } },
      { $unwind: { path: '$items', preserveNullAndEmptyArrays: false } },
      {
        $group: {
          _id: '$items.productId',
          name: { $first: '$items.name' },
          quantity: { $sum: '$items.quantity' },
          revenueKobo: { $sum: { $multiply: ['$items.unitPriceKobo', '$items.quantity'] } },
          orders: { $sum: 1 },
        },
      },
      { $sort: { quantity: -1 } },
      { $limit: limit },
    ]).toArray()
  }

  async customerRegistrationsOverTime({ from, to } = {}) {
    const dateFilter = dateRangeFilter(from, to)
    return this.users.aggregate([
      ...(Object.keys(dateFilter).length ? [{ $match: dateFilter }] : []),
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]).toArray()
  }

  async lowStockProducts({ threshold } = {}) {
    const match = {
      'inventory.trackingMode': 'tracked',
    }
    if (threshold !== undefined) {
      match.$expr = { $lte: ['$inventory.quantity', Number(threshold)] }
    } else {
      match.$expr = { $lte: ['$inventory.quantity', 0] }
    }
    return this.products.find(match).sort({ 'inventory.quantity': 1 }).limit(DEFAULT_LIMIT).toArray()
  }
}
