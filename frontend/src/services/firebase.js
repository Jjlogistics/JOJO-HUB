import { initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { getFunctions } from 'firebase/functions'

const REQUIRED_ENV_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
]

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

// Names only — env values are never logged.
const missingEnvKeys = REQUIRED_ENV_KEYS.filter(
  (key) =>
    typeof import.meta.env[key] !== 'string' ||
    import.meta.env[key].length === 0,
)

const isConfigured = missingEnvKeys.length === 0

let auth = null
let googleProvider = null
let db = null
let functions = null

if (isConfigured) {
  const app = initializeApp(firebaseConfig)
  auth = getAuth(app)
  googleProvider = new GoogleAuthProvider()
  db = getFirestore(app)
  functions = getFunctions(app, 'us-central1')
} else {
  console.warn(
    `[Firebase] Configuration incomplete. Missing environment variables: ${missingEnvKeys.join(', ')}. Copy .env.example to .env inside the frontend/ directory, fill in every value, then restart the dev server or rebuild the app.`,
  )
}

export { auth, googleProvider, db, functions, isConfigured }
