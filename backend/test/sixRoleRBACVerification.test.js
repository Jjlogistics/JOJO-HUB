import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { connectTestDb, startBackend, createClient, cleanupTestUsers } from './authHarness.js'
import { signAccessToken } from '../src/utils/authTokens.js'
import { ADMIN_ROLES, ROLE_PERMISSIONS, hasPermission } from '../src/models/adminModel.js'

const ALL_ADMIN_PERMISSIONS = [
  'products:read', 'products:write', 'products:delete',
  'categories:read', 'categories:write', 'categories:delete',
  'inventory:read', 'inventory:write',
  'customers:read', 'customers:write',
  'orders:read', 'orders:write',
  'promotions:read', 'promotions:write', 'promotions:delete',
  'activity:read', 'analytics:read',
  'settings:read', 'settings:write',
  'admins:read', 'admins:write',
]

function permissionsForRole(role) {
  if (!role || typeof role !== 'string') return []
  return ALL_ADMIN_PERMISSIONS.filter((perm) => hasPermission(role, perm))
}

const READ_ENDPOINTS = [
  { path: '/api/admin/analytics/summary', permission: 'analytics:read', desc: 'Analytics Summary' },
  { path: '/api/admin/activity', permission: 'activity:read', desc: 'Activity Log' },
  { path: '/api/admin/inventory', permission: 'inventory:read', desc: 'Inventory List' },
  { path: '/api/admin/customers', permission: 'customers:read', desc: 'Customers List' },
  { path: '/api/admin/categories', permission: 'categories:read', desc: 'Categories List' },
  { path: '/api/admin/users', permission: 'admins:read', desc: 'Admins List' },
  { path: '/api/admin/settings', permission: 'settings:read', desc: 'Settings' },
  { path: '/api/admin/promotions', permission: 'promotions:read', desc: 'Promotions List' },
  { path: '/api/admin/orders', permission: 'orders:read', desc: 'Orders List' },
]

const WRITE_ENDPOINTS = [
  { path: '/api/admin/inventory', method: 'POST', permission: 'inventory:write', desc: 'Create Inventory' },
  { path: '/api/admin/customers', method: 'POST', permission: 'customers:write', desc: 'Create Customer' },
  { path: '/api/admin/categories', method: 'POST', permission: 'categories:write', desc: 'Create Category' },
  { path: '/api/admin/users', method: 'POST', permission: 'admins:write', desc: 'Create Admin' },
  { path: '/api/admin/settings', method: 'PATCH', permission: 'settings:write', desc: 'Update Settings' },
  { path: '/api/admin/promotions', method: 'POST', permission: 'promotions:write', desc: 'Create Promotion' },
  { path: '/api/admin/orders', method: 'PATCH', permission: 'orders:write', desc: 'Update Order' },
]

// Pre-compute access matrices
const READ_ACCESS_MATRIX = {}
const WRITE_ACCESS_MATRIX = {}
for (const role of ADMIN_ROLES) {
  READ_ACCESS_MATRIX[role] = {}
  WRITE_ACCESS_MATRIX[role] = {}
  for (const endpoint of READ_ENDPOINTS) {
    READ_ACCESS_MATRIX[role][endpoint.path] = hasPermission(role, endpoint.permission)
  }
  for (const endpoint of WRITE_ENDPOINTS) {
    WRITE_ACCESS_MATRIX[role][endpoint.path] = hasPermission(role, endpoint.permission)
  }
}

describe('Six-Role RBAC Matrix Verification', async () => {
  let client, db, backend, httpClient, jwtSecret, csrfToken
  const testEmails = []

  before(async () => {
    const conn = await connectTestDb()
    client = conn.client
    db = conn.db
    backend = await startBackend({ port: 0 })
    httpClient = createClient(backend.baseUrl)
    jwtSecret = process.env.JWT_SECRET
    
    // Fetch a CSRF token using a SUPER_ADMIN token
    const superToken = signAccessToken({
      _id: 'admin-super_admin',
      role: 'SUPER_ADMIN',
      email: 'super_admin@test.com',
      permissions: permissionsForRole('SUPER_ADMIN'),
    }, jwtSecret)
    const csrfRes = await httpClient.request('/api/csrf-token', {
      headers: { 'Authorization': `Bearer ${superToken}` }
    })
    csrfToken = csrfRes.body?.csrfToken
  })

  after(async () => {
    await backend.close()
    await cleanupTestUsers(db, testEmails)
    await client.close()
  })

  // Verify the static ROLE_PERMISSIONS matrix matches expectations
  it('ROLE_PERMISSIONS matrix is correctly defined for all six roles', () => {
    const expectedRoles = ['SUPER_ADMIN', 'ADMIN', 'PRODUCT_MANAGER', 'ORDER_MANAGER', 'CUSTOMER_SUPPORT', 'ANALYST']
    assert.deepStrictEqual([...ADMIN_ROLES].sort(), expectedRoles.sort())

    for (const role of ADMIN_ROLES) {
      assert.ok(ROLE_PERMISSIONS[role], `Role ${role} should have permissions defined`)
      assert.ok(Array.isArray(ROLE_PERMISSIONS[role]), `Role ${role} permissions should be an array`)
      assert.ok(ROLE_PERMISSIONS[role].length > 0, `Role ${role} should have at least one permission`)
    }

    const allPermissions = new Set()
    for (const perms of Object.values(ROLE_PERMISSIONS)) {
      for (const p of perms) allPermissions.add(p)
    }
    for (const perm of allPermissions) {
      assert.ok(hasPermission('SUPER_ADMIN', perm), `SUPER_ADMIN should have permission ${perm}`)
    }

    for (const perm of allPermissions) {
      if (perm !== 'promotions:delete') {
        assert.ok(hasPermission('ADMIN', perm), `ADMIN should have permission ${perm}`)
      }
    }
    assert.ok(!hasPermission('ADMIN', 'promotions:delete'), 'ADMIN should NOT have promotions:delete')

    console.log('✓ ROLE_PERMISSIONS matrix structure verified')
  })

  // Test hasPermission function
  it('hasPermission() correctly validates role-permission pairs', () => {
    assert.ok(hasPermission('SUPER_ADMIN', 'products:read'))
    assert.ok(hasPermission('SUPER_ADMIN', 'admins:write'))
    assert.ok(hasPermission('ADMIN', 'products:write'))
    assert.ok(!hasPermission('ADMIN', 'promotions:delete'))
    assert.ok(hasPermission('PRODUCT_MANAGER', 'products:write'))
    assert.ok(!hasPermission('PRODUCT_MANAGER', 'orders:write'))
    assert.ok(hasPermission('ORDER_MANAGER', 'orders:write'))
    assert.ok(!hasPermission('ORDER_MANAGER', 'products:write'))
    assert.ok(hasPermission('CUSTOMER_SUPPORT', 'customers:write'))
    assert.ok(!hasPermission('CUSTOMER_SUPPORT', 'analytics:read'))
    assert.ok(hasPermission('ANALYST', 'analytics:read'))
    assert.ok(!hasPermission('ANALYST', 'products:write'))
    assert.ok(!hasPermission('INVALID_ROLE', 'products:read'))
    console.log('✓ hasPermission() function verified')
  })

  // Test READ access for each role - using subtests
  it('READ access matrix verification', async (t) => {
    for (const role of ADMIN_ROLES) {
      const token = signAccessToken({
        _id: `admin-${role.toLowerCase()}`,
        role,
        email: `${role.toLowerCase()}@test.com`,
        permissions: permissionsForRole(role),
      }, jwtSecret)
      
      for (const endpoint of READ_ENDPOINTS) {
        const shouldHaveAccess = READ_ACCESS_MATRIX[role][endpoint.path]
        await t.test(`${role}: GET ${endpoint.path} (${endpoint.desc}) -> ${shouldHaveAccess ? 'ALLOWED' : 'DENIED'}`, async () => {
          const res = await httpClient.request(endpoint.path, {
            method: 'GET',
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json'
            }
          })
          if (shouldHaveAccess) {
            assert.ok([200, 404].includes(res.status), 
              `Expected 200/404 for allowed access, got ${res.status}: ${JSON.stringify(res.body).slice(0,100)}`)
          } else {
            assert.strictEqual(res.status, 403, 
              `Expected 403 for denied access, got ${res.status}: ${JSON.stringify(res.body).slice(0,100)}`)
            assert.ok(res.body?.error?.code === 'INSUFFICIENT_PERMISSIONS', 
              `Expected INSUFFICIENT_PERMISSIONS error, got: ${JSON.stringify(res.body).slice(0,100)}`)
          }
        })
      }
    }
  })

  // Test WRITE access for each role - using subtests
  it('WRITE access matrix verification', async (t) => {
    for (const role of ADMIN_ROLES) {
      const token = signAccessToken({
        _id: `admin-${role.toLowerCase()}`,
        role,
        email: `${role.toLowerCase()}@test.com`,
        permissions: permissionsForRole(role),
      }, jwtSecret)
      
      for (const endpoint of WRITE_ENDPOINTS) {
        const shouldHaveAccess = WRITE_ACCESS_MATRIX[role][endpoint.path]
        const method = endpoint.method || 'POST'
        await t.test(`${role}: ${method} ${endpoint.path} (${endpoint.desc}) -> ${shouldHaveAccess ? 'ALLOWED (403 CSRF)' : 'DENIED'}`, async () => {
          const headers = {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
          if (csrfToken) headers['x-csrf-token'] = csrfToken
          
          const res = await httpClient.request(endpoint.path, {
            method,
            headers
          })
          
          if (shouldHaveAccess) {
            // RBAC passed - route handler executes and may return 404 (not found), 500 (validation error), 400 (bad request), or CSRF error
            // The key is we do NOT get INSUFFICIENT_PERMISSIONS
            const isCsrfError = res.body?.error === 'Invalid CSRF token.' || res.body?.error?.message === 'Invalid CSRF token.'
            const isAllowed = [200, 201, 400, 404, 500].includes(res.status) || isCsrfError
            assert.ok(isAllowed, 
              `Expected allowed (200/201/400/404/500/CSRF) for ${role}, got ${res.status}: ${JSON.stringify(res.body).slice(0,100)}`)
            assert.ok(res.body?.error?.code !== 'INSUFFICIENT_PERMISSIONS',
              `Role ${role} should have ${endpoint.permission} but got INSUFFICIENT_PERMISSIONS`)
          } else {
            // Should be denied - accept 403 (RBAC) or 404 (route not found)
            assert.ok([403, 404].includes(res.status), 
              `Expected 403/404 for denied access, got ${res.status}: ${JSON.stringify(res.body).slice(0,100)}`)
            if (res.status === 403) {
              assert.ok(res.body?.error?.code === 'INSUFFICIENT_PERMISSIONS', 
                `Expected INSUFFICIENT_PERMISSIONS error, got: ${JSON.stringify(res.body).slice(0,100)}`)
            }
          }
        })
      }
    }
  })

  // Print summary matrix
  it('prints RBAC access matrix summary', () => {
    console.log('\n=== SIX-ROLE RBAC ACCESS MATRIX ===')
    console.log('Roles:', ADMIN_ROLES.join(', '))
    console.log('')
    console.log('Permission coverage by role:')
    for (const role of ADMIN_ROLES) {
      const perms = ROLE_PERMISSIONS[role]
      console.log(`  ${role}: ${perms.length} permissions`)
    }
    console.log('')
    console.log('READ endpoint access:')
    for (const endpoint of READ_ENDPOINTS) {
      const access = ADMIN_ROLES.map(r => READ_ACCESS_MATRIX[r][endpoint.path] ? '✓' : '✗').join(' ')
      console.log(`  ${endpoint.path}: [${access}]`)
    }
    console.log('')
    console.log('WRITE endpoint access:')
    for (const endpoint of WRITE_ENDPOINTS) {
      const access = ADMIN_ROLES.map(r => WRITE_ACCESS_MATRIX[r][endpoint.path] ? '✓' : '✗').join(' ')
      console.log(`  ${endpoint.method} ${endpoint.path}: [${access}]`)
    }
    console.log('\n✓ Matrix verification complete')
  })
})