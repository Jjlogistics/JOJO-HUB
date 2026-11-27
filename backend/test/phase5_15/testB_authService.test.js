import { test } from 'node:test'
import assert from 'node:assert/strict'
import { connectTestDb, assertTestDatabase, generateIdentity, cleanupTestUsers } from '../authHarness.js'
import { AuthService } from '../../src/services/authService.js'
import { hashPassword, verifyPassword, signAccessToken, signRefreshToken } from '../../src/utils/authTokens.js'

const TIMEOUT_MS = 15000
const createdEmails = []

function timed(label, fn) {
  return async (...args) => {
    const start = Date.now()
    try {
      const result = await Promise.race([
        fn(...args),
        new Promise((_, reject) => setTimeout(() => reject(new Error('TIMEOUT after ' + TIMEOUT_MS + 'ms at stage: ' + label)), TIMEOUT_MS))
      ])
      const end = Date.now()
      return { status: 'ok', start, end, durationMs: end - start, lastStage: label, result }
    } catch (e) {
      const end = Date.now()
      return { status: 'fail', start, end, durationMs: end - start, lastStage: label, error: e && e.message ? e.message : String(e) }
    }
  }
}

test('TEST B - Auth Service (bypass Express)', async () => {
  const results = { stages: [] }
  let client, db
  try {
    const connRes = await timed('connectTestDb', connectTestDb)()
    results.stages.push({ op: 'connect', ...connRes })
    if (connRes.status !== 'ok') throw new Error(connRes.error)
    client = connRes.result.client
    db = connRes.result.db
    assertTestDatabase(db.databaseName)
    assert.equal(db.databaseName, 'jojohub_test')

    const svc = new AuthService(db, process.env.JWT_SECRET, process.env.JWT_REFRESH_SECRET)

    const pwRes = await timed('hashPassword', hashPassword)('TestPass123!')
    results.stages.push({ op: 'hashPassword', ...pwRes })
    if (pwRes.status !== 'ok') throw new Error(pwRes.error)
    const verifyPw = await timed('verifyPassword', verifyPassword)('TestPass123!', pwRes.result)
    if (verifyPw.status !== 'ok' || verifyPw.result !== true) { results.stages.push({ op: 'verifyPassword', status: 'fail', start: verifyPw.start, end: verifyPw.end, durationMs: verifyPw.durationMs, lastStage: 'verifyPassword', error: verifyPw.error || 'verify false' }); throw new Error('pw verify failed') }
    results.stages.push({ op: 'verifyPassword', status: 'ok', start: verifyPw.start, end: verifyPw.end, durationMs: verifyPw.durationMs, lastStage: 'verifyPassword' })

    const id = generateIdentity('svc')
    createdEmails.push(id.email)
    const regRes = await timed('authService.register', svc.register.bind(svc))({ email: id.email, password: id.password, name: id.name })
    results.stages.push({ op: 'register', ...regRes })
    if (regRes.status !== 'ok') throw new Error(regRes.error)
    assert.ok(regRes.result)
    assert.ok(!regRes.result.passwordHash)

    const dupRes = await timed('authService.register_duplicate', svc.register.bind(svc))({ email: id.email, password: id.password, name: id.name })
    if (dupRes.status === 'ok') { results.stages.push({ op: 'duplicate', status: 'fail', start: dupRes.start, end: dupRes.end, durationMs: dupRes.durationMs, lastStage: 'authService.register_duplicate', error: 'expected failure' }); throw new Error('dup') }
    results.stages.push({ op: 'duplicate', status: 'ok', start: dupRes.start, end: dupRes.end, durationMs: dupRes.durationMs, lastStage: 'authService.register_duplicate' })

    const user = await db.collection('users').findOne({ email: id.email })
    const tokRes = await timed('signTokens', async () => { const at = signAccessToken(user, process.env.JWT_SECRET); const rt = signRefreshToken(user, process.env.JWT_REFRESH_SECRET); return { at, rt } })()
    results.stages.push({ op: 'token_gen', ...tokRes })
    if (tokRes.status !== 'ok') throw new Error(tokRes.error)

    const loginRes = await timed('authService.login', svc.login.bind(svc))({ email: id.email, password: id.password })
    results.stages.push({ op: 'login_persist_refresh', ...loginRes })
    if (loginRes.status !== 'ok') throw new Error(loginRes.error)
    assert.ok(loginRes.result.refreshToken)
    const userAfter = await db.collection('users').findOne({ email: id.email })
    assert.ok(Array.isArray(userAfter.refreshTokens))
    assert.ok(userAfter.refreshTokens.length > 0)

    await cleanupTestUsers(db, [id.email])
    const after = await db.collection('users').findOne({ email: id.email })
    assert.equal(after, null)

    console.log('\n=== TEST B RESULTS ===')
    for (const s of results.stages) {
      console.log(s.op + ': ' + s.status + ' (' + s.durationMs + 'ms)' + (s.error ? ' ERR:' + s.error : ''))
    }
    console.log('DB:', db.databaseName)
    console.log('=== END TEST B ===\n')
  } finally {
    try { if (createdEmails.length) await cleanupTestUsers(db, createdEmails.splice(0)) } catch (e) {}
    try { if (client) await client.close() } catch (e) {}
  }
})
