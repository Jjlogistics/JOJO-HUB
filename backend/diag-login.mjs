import dotenv from 'dotenv'
import { MongoClient } from 'mongodb'
import { resolveMongoTestConfig } from './src/config/mongoTestConfig.js'

dotenv.config({ path: './.env' })

const testConfig = resolveMongoTestConfig(process.env)
process.env.MONGODB_URI = testConfig.uri
process.env.MONGODB_DATABASE = testConfig.databaseName

const client = new MongoClient(testConfig.uri)
let server
let email
try {
  await client.connect()
  const db = client.db(testConfig.databaseName)
  email = `diag-${Date.now()}@example.com`
  const password = 'DiagPass123!A'
  const name = 'Diag User'
  const { start } = await import('./src/index.js')
  server = await start(0)
  const base = `http://localhost:${server.address().port}`

  let response = await fetch(`${base}/api/csrf-token`)
  const csrf = (await response.json()).csrfToken
  response = await fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-csrf-token': csrf },
    body: JSON.stringify({ email, password, name }),
  })
  console.log('register status', response.status)

  response = await fetch(`${base}/api/csrf-token`)
  const csrf2 = (await response.json()).csrfToken
  const loginResponse = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-csrf-token': csrf2 },
    body: JSON.stringify({ email, password }),
  })
  console.log('login status', loginResponse.status)
  console.log('set-cookie names:', (loginResponse.headers.getSetCookie?.() ?? [])
    .map((cookie) => cookie.split('=')[0]))
  console.log('body keys:', Object.keys(await loginResponse.json()))
} finally {
  if (server) {
    await new Promise((resolve) => server.close(resolve))
  }
  if (email) {
    await client.db(testConfig.databaseName).collection('users').deleteOne({ email })
  }
  await client.close()
}
