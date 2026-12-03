# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: auth.spec.ts >> login shows verification panel when email is not verified
- Location: e2e\auth.spec.ts:53:1

# Error details

```
TimeoutError: apiRequestContext.post: Timeout 10000ms exceeded.
Call log:
  - → POST http://localhost:5000/api/auth/register
    - user-agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.8078.4 Safari/537.36
    - accept: */*
    - accept-encoding: gzip,deflate,br
    - Origin: http://localhost:5173
    - Referer: http://localhost:5173/signup
    - content-type: application/json
    - content-length: 97

```

# Test source

```ts
  1   | import { test, expect } from '@playwright/test'
  2   | 
  3   | const BACKEND_URL = 'http://localhost:5000'
  4   | const TEST_PASSWORD = 'TestPass123!A'
  5   | const uniqueEmail = () => `e2e-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`
  6   | const createdEmails: string[] = []
  7   | 
  8   | test.afterEach(async () => {
  9   |   if (createdEmails.length > 0) {
  10  |     const { connectTestDb, cleanupTestUsers } = await import('../../backend/test/authHarness.js')
  11  |     const { client, db } = await connectTestDb()
  12  |     try {
  13  |       await cleanupTestUsers(db, createdEmails)
  14  |     } finally {
  15  |       await client.close()
  16  |     }
  17  |   }
  18  |   createdEmails.length = 0
  19  | })
  20  | 
  21  | test('unauthenticated access to /account shows sign-in required', async ({ page }) => {
  22  |   await page.goto('/account')
  23  |   await expect(page.getByRole('heading', { name: 'Sign in required' })).toBeVisible()
  24  | })
  25  | 
  26  | test('registration creates account and shows verification panel', async ({ page }) => {
  27  |   const email = uniqueEmail()
  28  |   createdEmails.push(email)
  29  |   await page.goto('/signup')
  30  | 
  31  |   await page.locator('#signup-firstName').fill('E2e')
  32  |   await page.locator('#signup-lastName').fill('Test')
  33  |   await page.locator('#signup-email').fill(email)
  34  |   await page.locator('#signup-password').fill(TEST_PASSWORD)
  35  |   await page.locator('#signup-confirm-password').fill(TEST_PASSWORD)
  36  | 
  37  |   await page.locator('#signup-country').click()
  38  |   // The currency switcher also renders an "NGN" option, so target the country
  39  |   // listbox option specifically.
  40  |   await page.getByRole('option', { name: /^Nigeria/ }).click()
  41  | 
  42  |   await page.locator('#signup-phone').fill('8012345678')
  43  | 
  44  |   await page.locator('#signup-terms').check()
  45  | 
  46  |   await page.getByRole('button', { name: 'Create Account' }).click()
  47  | 
  48  |   // Should show the verification panel (account created via Express backend)
  49  |   await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible()
  50  |   await expect(page.locator('text=' + email)).toBeVisible()
  51  | })
  52  | 
  53  | test('login shows verification panel when email is not verified', async ({ page }) => {
  54  |   const email = uniqueEmail()
  55  |   createdEmails.push(email)
  56  | 
  57  |   // Pre-create the user via the Express backend API
> 58  |   await page.request.post(`${BACKEND_URL}/api/auth/register`, {
      |                      ^ TimeoutError: apiRequestContext.post: Timeout 10000ms exceeded.
  59  |     data: { email, password: TEST_PASSWORD, name: 'E2e Test' },
  60  |     headers: { Origin: 'http://localhost:5173', Referer: 'http://localhost:5173/signup' },
  61  |   })
  62  | 
  63  |   await page.goto('/login')
  64  |   await page.locator('#login-email').fill(email)
  65  |   await page.locator('#login-password').fill(TEST_PASSWORD)
  66  |   await page.getByRole('button', { name: 'Sign In' }).click()
  67  | 
  68  |   // New auth: emailVerified is false by default, so verification panel shows
  69  |   await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible()
  70  | })
  71  | 
  72  | test('logout clears the session and protects /account', async ({ page }) => {
  73  |   const email = uniqueEmail()
  74  |   createdEmails.push(email)
  75  | 
  76  |   // Pre-create user via API
  77  |   await page.request.post(`${BACKEND_URL}/api/auth/register`, {
  78  |     data: { email, password: TEST_PASSWORD, name: 'E2e Test' },
  79  |     headers: { Origin: 'http://localhost:5173', Referer: 'http://localhost:5173/signup' },
  80  |   })
  81  | 
  82  |   // Log in via API to set auth cookies
  83  |   const loginRes = await page.request.post(`${BACKEND_URL}/api/auth/login`, {
  84  |     data: { email, password: TEST_PASSWORD },
  85  |     headers: { Origin: 'http://localhost:5173', Referer: 'http://localhost:5173/login' },
  86  |   })
  87  |   expect(loginRes.ok()).toBe(true)
  88  | 
  89  |   // Access /account — authenticated, so the account page loads
  90  |   await page.goto('/account')
  91  |   await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  92  | 
  93  |   // Sign out from the account sidebar
  94  |   await page.getByRole('button', { name: 'Sign out' }).click()
  95  | 
  96  |   // Redirected away from /account
  97  |   await expect(page).not.toHaveURL(/\/account/)
  98  | 
  99  |   // /account is protected again
  100 |   await page.goto('/account')
  101 |   await expect(page.getByRole('heading', { name: 'Sign in required' })).toBeVisible()
  102 | })
  103 | 
```