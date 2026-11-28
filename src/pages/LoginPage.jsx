// LoginPage.jsx
// The page where the safety officer types their email and password.
// Left: a dark panel with the VESTA name. Right: the login form.
import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { GoogleAuthProvider, signInWithEmailAndPassword, signInWithPopup } from 'firebase/auth'
import { auth } from '../firebase'
import { useAuth } from '../context/AuthContext'
import Logo from '../components/Logo'

export default function LoginPage() {
  const { user } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Already logged in? Go straight to the dashboard.
  if (user) return <Navigate to="/" replace />

  async function handleSubmit(e) {
    e.preventDefault() // stop the browser from reloading the page
    setError('')
    setBusy(true)
    try {
      await signInWithEmailAndPassword(auth, email, password)
      // Success: AuthContext notices the login and the line above sends us to "/"
    } catch {
      setError('Wrong email or password. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  // "Continue with Google": opens Google's own sign-in window.
  // Only emails on the allowed list in firestore.rules can then read any data.
  async function handleGoogle() {
    setError('')
    setBusy(true)
    try {
      await signInWithPopup(auth, new GoogleAuthProvider())
    } catch (err) {
      if (err?.code !== 'auth/popup-closed-by-user') {
        setError('Google sign-in did not work. Please try again.')
      }
    } finally {
      setBusy(false)
    }
  }

  const inputClass =
    'mb-4 w-full rounded-lg border border-line px-3 py-2.5 text-sm focus:border-accent focus:outline-none'

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Dark brand panel (hidden on phones) */}
      <div className="hidden flex-col justify-between bg-ink p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <Logo size={40} />
          <span className="font-semibold">VESTA</span>
        </div>
        <div>
          <p className="label text-accent">● Live PPE monitoring</p>
          <h1 className="mt-3 max-w-md text-4xl leading-tight font-semibold tracking-tight">
            Every missing hard hat and vest, flagged in real time.
          </h1>
          <p className="mt-4 max-w-md text-stone-400">
            Detections from the camera raise an on-site buzzer and a Telegram alert, and every
            violation is recorded here for review.
          </p>
        </div>
        <p className="font-mono text-xs text-stone-500">
          Vision-based Equipment Safety Tracking and Alerting
        </p>
      </div>

      {/* Login form */}
      <div className="flex items-center justify-center bg-page p-4">
        <form onSubmit={handleSubmit} className="card w-full max-w-sm p-8">
          <div className="mb-5 lg:hidden">
            <Logo size={44} />
          </div>
          <h2 className="text-xl font-semibold tracking-tight">
            Sign in to VESTA<span className="text-accent">.</span>
          </h2>
          <p className="mb-6 text-sm text-muted">For authorised safety personnel only.</p>

          <button
            type="button"
            onClick={handleGoogle}
            disabled={busy}
            className="mb-5 flex w-full items-center justify-center gap-3 rounded-lg border border-line bg-white py-2.5 text-sm font-medium hover:bg-page disabled:opacity-50"
          >
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
              <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
            </svg>
            Continue with Google
          </button>

          <div className="mb-5 flex items-center gap-3 font-mono text-[11px] text-muted">
            <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
          </div>

          <label className="label mb-1 block">Email</label>
          <input
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />

          <label className="label mb-1 block">Password</label>
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />

          {error && <p className="mb-4 text-sm text-bad">{error}</p>}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-accent py-2.5 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50"
          >
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  )
}
