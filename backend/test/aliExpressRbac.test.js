import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hasPermission, ROLE_PERMISSIONS } from '../src/models/adminModel.js'

test('SUPER_ADMIN has all four AliExpress permissions', () => {
  for (const perm of ['aliexpress:read', 'aliexpress:write', 'aliexpress:authorize', 'aliexpress:manage']) {
    assert.equal(hasPermission('SUPER_ADMIN', perm), true)
  }
})

test('ADMIN has all four AliExpress permissions', () => {
  for (const perm of ['aliexpress:read', 'aliexpress:write', 'aliexpress:authorize', 'aliexpress:manage']) {
    assert.equal(hasPermission('ADMIN', perm), true)
  }
})

test('PRODUCT_MANAGER has aliexpress:read and aliexpress:write only', () => {
  assert.equal(hasPermission('PRODUCT_MANAGER', 'aliexpress:read'), true)
  assert.equal(hasPermission('PRODUCT_MANAGER', 'aliexpress:write'), true)
  assert.equal(hasPermission('PRODUCT_MANAGER', 'aliexpress:authorize'), false)
  assert.equal(hasPermission('PRODUCT_MANAGER', 'aliexpress:manage'), false)
})

test('CUSTOMER_SUPPORT has aliexpress:read only', () => {
  assert.equal(hasPermission('CUSTOMER_SUPPORT', 'aliexpress:read'), true)
  assert.equal(hasPermission('CUSTOMER_SUPPORT', 'aliexpress:write'), false)
  assert.equal(hasPermission('CUSTOMER_SUPPORT', 'aliexpress:authorize'), false)
  assert.equal(hasPermission('CUSTOMER_SUPPORT', 'aliexpress:manage'), false)
})

test('ANALYST has aliexpress:read only', () => {
  assert.equal(hasPermission('ANALYST', 'aliexpress:read'), true)
  assert.equal(hasPermission('ANALYST', 'aliexpress:write'), false)
  assert.equal(hasPermission('ANALYST', 'aliexpress:authorize'), false)
  assert.equal(hasPermission('ANALYST', 'aliexpress:manage'), false)
})

test('ORDER_MANAGER has no AliExpress permissions', () => {
  assert.equal(hasPermission('ORDER_MANAGER', 'aliexpress:read'), false)
  assert.equal(hasPermission('ORDER_MANAGER', 'aliexpress:write'), false)
  assert.equal(hasPermission('ORDER_MANAGER', 'aliexpress:authorize'), false)
  assert.equal(hasPermission('ORDER_MANAGER', 'aliexpress:manage'), false)
})
