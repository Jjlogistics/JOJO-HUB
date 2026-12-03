# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: auth.spec.ts >> registration creates account and shows verification panel
- Location: e2e\auth.spec.ts:26:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('heading', { name: 'Verify your email address' })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('heading', { name: 'Verify your email address' }) with timeout 5000ms
  - waiting for getByRole('heading', { name: 'Verify your email address' })

```

```yaml
- banner:
  - link "JOJO HUB - Home":
    - /url: /
  - search "Site search":
    - text: Search products, gifts and more
    - searchbox "Search products, gifts and more"
  - text: Choose language
  - combobox "Choose language":
    - option "English" [selected]
    - option "Français"
  - text: Choose currency
  - combobox "Choose currency":
    - option "NGN — Nigerian naira"
    - option "USD — US dollar" [selected]
    - option "EUR — euro"
  - link "Wishlist":
    - /url: /wishlist
  - link "Sign in to your account":
    - /url: /login
  - link "Shopping cart":
    - /url: /cart
    - text: "0"
  - navigation "Main navigation":
    - list:
      - listitem:
        - link "Home":
          - /url: /
      - listitem:
        - link "Shop":
          - /url: /shop
      - listitem:
        - link "About":
          - /url: /about
      - listitem:
        - link "How It Works":
          - /url: /how-it-works
      - listitem:
        - link "Contact":
          - /url: /contact
      - listitem:
        - navigation "Product categories":
          - button "Categories"
- main:
  - note: "Development catalog: product listings and prices are sample data. No supplier availability is confirmed, and checkout cannot place an order or take payment."
  - text: Create your account
  - heading "Create account" [level=1]
  - paragraph: Join JOJO HUB to save your details and track your orders.
  - alert: Sign-in isn't configured yet. Add all VITE_FIREBASE_* values to the frontend .env file, then restart the app.
  - text: First Name
  - textbox "First Name": E2e
  - text: Last Name
  - textbox "Last Name": Test
  - text: Country
  - button "Country Nigeria +234": Nigeria +234
  - text: Phone Number
  - textbox "Phone Number": "8012345678"
  - paragraph: Enter your national number. The dialing code is added automatically from your country.
  - text: Email Address
  - textbox "Email Address": e2e-1795307867201-rommb57xwx@example.com
  - text: Password
  - textbox "Password": TestPass123!A
  - button "Show password"
  - paragraph: At least 8 characters with uppercase, lowercase, a number, and a special character.
  - text: Strength
  - 'progressbar "Password strength: Strong"'
  - text: Strong
  - list "Password requirements":
    - listitem: At least 8 characters Requirement met.
    - listitem: An uppercase letter (A–Z) Requirement met.
    - listitem: A lowercase letter (a–z) Requirement met.
    - listitem: A number (0–9) Requirement met.
    - listitem: "A special character (e.g. !, @, #, $, %, &) Requirement met."
  - text: Confirm Password
  - textbox "Confirm Password": TestPass123!A
  - button "Show confirm password"
  - checkbox "I accept the Terms & Conditions" [checked]
  - text: I accept the
  - link "Terms & Conditions":
    - /url: /terms
  - button "Create Account"
  - button "Continue with Google"
  - paragraph:
    - text: Already have an account?
    - link "Sign in":
      - /url: /login?redirect=%2Faccount
- contentinfo:
  - region "JOJO HUB":
    - link "JOJO HUB":
      - /url: /
      - heading "JOJO HUB" [level=2]
    - paragraph: Find something special.
    - paragraph: A modern marketplace for thoughtful gifts, personalized products, fashion, accessories and more.
  - navigation "Footer navigation":
    - heading "CUSTOMER SUPPORT" [level=3]
    - list:
      - listitem:
        - link "Contact Us":
          - /url: /contact
      - listitem:
        - link "How It Works":
          - /url: /how-it-works
      - listitem:
        - link "Special Delivery":
          - /url: /special-delivery
    - heading "INFORMATION" [level=3]
    - list:
      - listitem:
        - link "About JOJO HUB":
          - /url: /about
      - listitem:
        - link "Terms & Conditions":
          - /url: /terms
    - heading "SHOP" [level=3]
    - list:
      - listitem:
        - link "All Products":
          - /url: /shop
      - listitem:
        - link "Categories":
          - /url: /categories
      - listitem:
        - link "teddy-bear":
          - /url: /shop?category=teddy-bear
      - listitem:
        - link "Accessories":
          - /url: /shop?category=accessories
      - listitem:
        - link "hand-bags":
          - /url: /shop?category=hand-bags
      - listitem:
        - link "Mugs":
          - /url: /shop?category=mug
      - listitem:
        - link "letter":
          - /url: /shop?category=letter
      - listitem:
        - link "cloth":
          - /url: /shop?category=cloth
    - heading "ACCOUNT" [level=3]
    - list:
      - listitem:
        - link "My Account":
          - /url: /account
      - listitem:
        - link "Orders":
          - /url: /account/orders
      - listitem:
        - link "Wishlist":
          - /url: /wishlist
      - listitem:
        - link "Sign In":
          - /url: /login
  - text: Purchases and payment processing are not available yet. Shipping availability and delivery estimates vary by product, seller and destination.
  - paragraph: © 2026 JOJO HUB. All rights reserved.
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
> 49  |   await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible()
      |                                                                                  ^ Error: expect(locator).toBeVisible() failed
  50  |   await expect(page.locator('text=' + email)).toBeVisible()
  51  | })
  52  | 
  53  | test('login shows verification panel when email is not verified', async ({ page }) => {
  54  |   const email = uniqueEmail()
  55  |   createdEmails.push(email)
  56  | 
  57  |   // Pre-create the user via the Express backend API
  58  |   await page.request.post(`${BACKEND_URL}/api/auth/register`, {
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