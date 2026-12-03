import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { ObjectId } from 'mongodb'
import { createAddressRoutes } from '../src/routes/addressRoutes.js'
import { AddressService } from '../src/services/addressService.js'

function authFor(id = 'user-1') {
  return (req, res, next) => {
    const header = req.headers.authorization || ''
    if (!header.startsWith('Bearer ')) {
      return res.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Authentication required.' } })
    }
    req.user = { id, role: 'customer', email: `${id}@example.com` }
    next()
  }
}

function makeRepo() {
  const docs = []
  const oid = () => new ObjectId()
  return {
    docs,
    collection: {
      async updateMany(filter, update) {
        const keep = filter._id && filter._id.$ne
        docs.forEach((d) => {
          if (keep && String(d._id) === String(keep)) return
          if (d.userId === filter.userId) Object.assign(d, update.$set)
        })
        return { modifiedCount: 0 }
      },
    },
    async findByUserId(userId) {
      return docs.filter((d) => d.userId === userId).map((d) => ({ ...d }))
    },
    async findById(id) {
      const found = docs.find((d) => String(d._id) === String(id))
      return found ? { ...found } : null
    },
    async createValidated(doc) {
      const created = { ...doc, _id: oid(), createdAt: new Date(), updatedAt: new Date() }
      docs.push(created)
      return { ...created }
    },
    async updateByIdValidated(id, changes) {
      const idx = docs.findIndex((d) => String(d._id) === String(id))
      if (idx < 0) return null
      docs[idx] = { ...docs[idx], ...changes, updatedAt: new Date() }
      return { ...docs[idx] }
    },
    async deleteById(id) {
      const idx = docs.findIndex((d) => String(d._id) === String(id))
      if (idx >= 0) docs.splice(idx, 1)
      return { deletedCount: idx >= 0 ? 1 : 0 }
    },
  }
}

async function withServer(app, run) {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })
  try { await run(`http://127.0.0.1:${server.address().port}`) }
  finally { await new Promise((r, j) => server.close((e) => e ? j(e) : r())) }
}

function buildApp() {
  const repo = makeRepo()
  const service = new AddressService(null, { repository: repo })
  const app = express()
  app.use(express.json())
  app.use('/api/customer/addresses', createAddressRoutes(null, { authenticate: authFor('user-1'), service }))
  return { app, repo }
}

const validAddress = {
  label: 'Home',
  firstName: 'Ada',
  lastName: 'Lovelace',
  phone: '+2348012345678',
  country: 'NG',
  countryCode: '+234',
  street: '1 Analytical Way',
  city: 'Lagos',
  stateRegion: 'Lagos',
  postalCode: '100001',
}

const auth = { authorization: 'Bearer valid', 'content-type': 'application/json' }

test('address routes require authentication', async () => {
  const { app } = buildApp()
  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/customer/addresses`)
    assert.equal(res.status, 401)
  })
})

test('first address is created and marked default', async () => {
  const { app } = buildApp()
  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/customer/addresses`, { method: 'POST', headers: auth, body: JSON.stringify(validAddress) })
    assert.equal(res.status, 201)
    const body = await res.json()
    assert.equal(body.data.isDefault, true)
    assert.equal(body.data.firstName, 'Ada')
  })
})

test('second address does not steal default unless requested', async () => {
  const { app } = buildApp()
  await withServer(app, async (base) => {
    await fetch(`${base}/api/customer/addresses`, { method: 'POST', headers: auth, body: JSON.stringify(validAddress) })
    const res = await fetch(`${base}/api/customer/addresses`, { method: 'POST', headers: auth, body: JSON.stringify({ ...validAddress, label: 'Work' }) })
    const body = await res.json()
    assert.equal(body.data.isDefault, false)
  })
})

test('update, set default and delete work for the owner', async () => {
  const { app } = buildApp()
  await withServer(app, async (base) => {
    const first = await (await fetch(`${base}/api/customer/addresses`, { method: 'POST', headers: auth, body: JSON.stringify(validAddress) })).json()
    const second = await (await fetch(`${base}/api/customer/addresses`, { method: 'POST', headers: auth, body: JSON.stringify({ ...validAddress, label: 'Work' }) })).json()
    const id = first.data.id

    const patched = await fetch(`${base}/api/customer/addresses/${id}`, { method: 'PATCH', headers: auth, body: JSON.stringify({ city: 'Abuja' }) })
    assert.equal(patched.status, 200)
    assert.equal((await patched.json()).data.city, 'Abuja')

    const def = await fetch(`${base}/api/customer/addresses/${second.data.id}/default`, { method: 'POST', headers: auth })
    assert.equal(def.status, 200)
    assert.equal((await def.json()).data.isDefault, true)

    const removed = await fetch(`${base}/api/customer/addresses/${id}`, { method: 'DELETE', headers: auth })
    assert.equal(removed.status, 200)
  })
})

test('a customer cannot mutate another customer\'s address', async () => {
  const repo = makeRepo()
  const service = new AddressService(null, { repository: repo })
  const app = express()
  app.use(express.json())
  app.use('/api/customer/addresses', createAddressRoutes(null, { authenticate: authFor('attacker'), service }))
  // Seed an address owned by user-1.
  await service.add({ id: 'user-1' }, validAddress)
  await withServer(app, async (base) => {
    const list = await (await fetch(`${base}/api/customer/addresses`, { headers: { authorization: 'Bearer x' } })).json()
    assert.deepEqual(list.data, [])
    const id = repo.docs[0]._id
    const res = await fetch(`${base}/api/customer/addresses/${id}`, { method: 'DELETE', headers: { authorization: 'Bearer x' } })
    assert.equal(res.status, 404)
  })
})