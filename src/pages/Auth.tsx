import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { FullPageSpinner } from '@/components/FullPageSpinner'

export function AuthPage() {
  const { authReady, isAuthenticated, signInWithAzureAd } = useAuth()
  const location = useLocation()
  const from = (location.state as { from?: { pathname: string } } | null)?.from?.pathname ?? '/'

  if (!authReady) {
    return <FullPageSpinner label="Initializing" />
  }

  if (isAuthenticated) {
    return <Navigate to={from} replace />
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-950 via-cyan-950 to-slate-950">
      <div className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900/60 p-8 backdrop-blur-sm">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold tracking-tight text-white">
            CyberCommand
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Microsoft 365 Security Monitoring
          </p>
        </div>
        <button
          type="button"
          onClick={signInWithAzureAd}
          className="flex w-full items-center justify-center gap-3 rounded-lg bg-cyan-600 px-6 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-cyan-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
        >
          <svg
            aria-hidden="true"
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <path d="M21.78 4.44L14.36 0v9l7.42 4.47V4.44zM13.11 10.1V0L5.67 4.44v8.67l7.44-4.98zM21.78 12.44L14.36 17V8.9l7.42-4.46v8.01zM13.11 18V9.38L5.67 14.35v8L13.11 18z" />
          </svg>
          Sign in with Microsoft 365
        </button>
      </div>
    </main>
  )
}
