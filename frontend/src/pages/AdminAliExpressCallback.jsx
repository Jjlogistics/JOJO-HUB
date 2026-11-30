import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, LockKeyhole, XCircle } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { handleOAuthCallback, setIdTokenGetter } from '../services/aliExpressService'
import SEO from '../components/seo/SEO'
import './AdminAliExpress.css'

const OAUTH_STATE_STORAGE_KEY = 'jojo_aliexpress_oauth_state'

export default function AdminAliExpressCallback() {
  const { isAuthenticated, loading: authLoading, getFirebaseIdToken } = useAuth()
  const [searchParams] = useSearchParams()
  const [state, setState] = useState('idle')
  const [message, setMessage] = useState('')
  const startedRef = useRef(false)

  useEffect(() => {
    if (getFirebaseIdToken) {
      setIdTokenGetter(() => getFirebaseIdToken())
    }
  }, [getFirebaseIdToken])

  useEffect(() => {
    if (authLoading || !isAuthenticated || startedRef.current) return
    startedRef.current = true

    Promise.resolve().then(() => {
      const code = searchParams.get('code')
      const returnedState = searchParams.get('state')
      let expectedState
      try {
        expectedState = sessionStorage.getItem(OAUTH_STATE_STORAGE_KEY)
      } catch {
        expectedState = null
      }

      if (!code) {
        setState('error')
        setMessage('AliExpress did not return an authorization code.')
        return
      }
      if (!returnedState) {
        setState('error')
        setMessage('AliExpress did not return an OAuth state parameter.')
        return
      }
      if (!expectedState || expectedState !== returnedState) {
        setState('error')
        setMessage('The OAuth state could not be verified. Restart the connection from the AliExpress dashboard.')
        return
      }

      setState('working')
      setMessage('Completing the secure AliExpress connection…')
      handleOAuthCallback({ code, state: returnedState })
        .then(() => {
          try {
            sessionStorage.removeItem(OAUTH_STATE_STORAGE_KEY)
          } catch {
            // Ignore storage cleanup failures.
          }
          setState('success')
          setMessage('The central AliExpress account is now connected.')
        })
        .catch((cause) => {
          setState('error')
          setMessage(cause?.message || 'The AliExpress connection could not be completed.')
        })
    })
  }, [authLoading, isAuthenticated, searchParams])

  if (authLoading) {
    return <main className="admin-ali-express page-shell"><p role="status">Checking administrator access…</p></main>
  }

  if (!isAuthenticated) {
    return (
      <main className="admin-ali-express page-shell">
        <SEO title="AliExpress Connection | JOJO HUB" robots="noindex,nofollow" />
        <section className="admin-state-card" aria-labelledby="admin-ali-callback-denied">
          <LockKeyhole size={28} aria-hidden="true" />
          <h1 id="admin-ali-callback-denied">Sign in required</h1>
          <p>Sign in with the administrator account that started the connection, then reopen this page.</p>
          <Link className="btn btn-primary" to="/admin/aliexpress">Go to AliExpress dashboard</Link>
        </section>
      </main>
    )
  }

  return (
    <main className="admin-ali-express page-shell">
      <SEO title="AliExpress Connection | JOJO HUB" robots="noindex,nofollow" />
      <section className="admin-state-card" role="status" aria-live="polite">
        {state === 'success' && <CheckCircle2 size={28} aria-hidden="true" />}
        {state === 'error' && <XCircle size={28} aria-hidden="true" />}
        {state === 'working' && <LockKeyhole size={28} aria-hidden="true" />}
        <h1>{state === 'success' ? 'Connected' : state === 'error' ? 'Connection failed' : 'Connecting…'}</h1>
        <p>{message}</p>
        <Link className="btn btn-primary" to="/admin/aliexpress">Go to AliExpress dashboard</Link>
      </section>
    </main>
  )
}