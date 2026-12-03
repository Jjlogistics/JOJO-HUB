import { test, expect } from '@playwright/test'

const BACKEND_URL = 'http://localhost:5000'
const TEST_PASSWORD = 'TestPass123!A'
const uniqueEmail = () => `e2e-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`
const createdEmails: string[] = []

test.afterEach(async () => {
  if (createdEmails.length > 0) {
    const { connectTestDb, cleanupTestUsers } = await import('../../backend/test/authHarness.js')
    const { client, db } = await connectTestDb()
    try {
      await cleanupTestUsers(db, createdEmails)
    } finally {
      await client.close()
    }
  }
  createdEmails.length = 0
})

test('unauthenticated access to /account shows sign-in required', async ({ page }) => {
  await page.goto('/account')
  await expect(page.getByRole('heading', { name: 'Sign in required' })).toBeVisible()
})

test('registration creates account and shows verification panel', async ({ page }) => {
  const email = uniqueEmail()
  createdEmails.push(email)
  await page.goto('/signup')

  await page.locator('#signup-firstName').fill('E2e')
  await page.locator('#signup-lastName').fill('Test')
  await page.locator('#signup-email').fill(email)
  await page.locator('#signup-password').fill(TEST_PASSWORD)
  await page.locator('#signup-confirm-password').fill(TEST_PASSWORD)

  await page.locator('#signup-country').click()
  // The currency switcher also renders an "NGN" option, so target the country
  // listbox option specifically.
  await page.getByRole('option', { name: /^Nigeria/ }).click()

  await page.locator('#signup-phone').fill('8012345678')

  await page.locator('#signup-terms').check()

  await page.getByRole('button', { name: 'Create Account' }).click()

  // Should show the verification panel (account created via Express backend)
  await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible()
  await expect(page.locator('text=' + email)).toBeVisible()
})

test('login shows verification panel when email is not verified', async ({ page }) => {
  const email = uniqueEmail()
  createdEmails.push(email)

  // Pre-create the user via the Express backend API
  await page.request.post(`${BACKEND_URL}/api/auth/register`, {
    data: { email, password: TEST_PASSWORD, name: 'E2e Test' },
    headers: { Origin: 'http://localhost:5173', Referer: 'http://localhost:5173/signup' },
  })

  await page.goto('/login')
  await page.locator('#login-email').fill(email)
  await page.locator('#login-password').fill(TEST_PASSWORD)
  await page.getByRole('button', { name: 'Sign In' }).click()

  // New auth: emailVerified is false by default, so verification panel shows
  await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible()
})

test('logout clears the session and protects /account', async ({ page }) => {
  const email = uniqueEmail()
  createdEmails.push(email)

  // Pre-create user via API
  await page.request.post(`${BACKEND_URL}/api/auth/register`, {
    data: { email, password: TEST_PASSWORD, name: 'E2e Test' },
    headers: { Origin: 'http://localhost:5173', Referer: 'http://localhost:5173/signup' },
  })

  // Log in via API to set auth cookies
  const loginRes = await page.request.post(`${BACKEND_URL}/api/auth/login`, {
    data: { email, password: TEST_PASSWORD },
    headers: { Origin: 'http://localhost:5173', Referer: 'http://localhost:5173/login' },
  })
  expect(loginRes.ok()).toBe(true)

  // Access /account — authenticated, so the account page loads
  await page.goto('/account')
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()

  // Sign out from the account sidebar
  await page.getByRole('button', { name: 'Sign out' }).click()

  // Redirected away from /account
  await expect(page).not.toHaveURL(/\/account/)

  // /account is protected again
  await page.goto('/account')
  await expect(page.getByRole('heading', { name: 'Sign in required' })).toBeVisible()
})
