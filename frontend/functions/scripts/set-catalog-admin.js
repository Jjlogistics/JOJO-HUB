import { applicationDefault, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { updateCatalogAdminClaim } from '../src/claimsDomain.js'

const [uid, action, confirmation] = globalThis.process.argv.slice(2)

function usage() {
  console.error('Usage: npm run provision:catalog-admin -- <firebase-auth-uid> <grant|revoke> --confirm')
  globalThis.process.exitCode = 2
}

if (!uid || uid.length > 128 || /\s/.test(uid) || !['grant', 'revoke'].includes(action) || confirmation !== '--confirm') {
  usage()
} else {
  try {
    initializeApp({ credential: applicationDefault() })
    const auth = getAuth()
    const user = await auth.getUser(uid)
    const claims = updateCatalogAdminClaim(user.customClaims, action === 'grant')
    await auth.setCustomUserClaims(uid, claims)
    console.log(`catalogAdmin ${action === 'grant' ? 'granted to' : 'revoked for'} UID ${uid}.`)
  } catch (error) {
    const code = typeof error?.code === 'string' ? error.code : 'unknown'
    if (code === 'auth/user-not-found') {
      console.error('No Firebase Authentication user exists for that UID.')
    } else {
      console.error(`Administrator claim update failed (${code}). Check ADC and Firebase Authentication IAM permissions.`)
    }
    globalThis.process.exitCode = 1
  }
}

