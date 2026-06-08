import { useAuth } from '@/auth/AuthContext'

export function DashboardPage() {
  const { user, signOut } = useAuth()

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">CyberCommand</h1>
          <p className="text-xs text-slate-500">Microsoft 365 Security Monitoring</p>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm text-slate-400">{user?.displayName}</span>
          <span className="rounded bg-slate-800 px-2 py-0.5 text-xs font-medium uppercase text-slate-400">
            {user?.role}
          </span>
          <button
            type="button"
            onClick={signOut}
            className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-700"
          >
            Sign out
          </button>
        </div>
      </header>
      <main className="p-6">
        <div className="grid gap-6 md:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              Identity & Access
            </h2>
            <p className="mt-2 text-3xl font-bold text-cyan-400">12</p>
            <p className="text-xs text-slate-600">MFA exceptions detected</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              Endpoints
            </h2>
            <p className="mt-2 text-3xl font-bold text-emerald-400">89%</p>
            <p className="text-xs text-slate-600">Compliance coverage</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              Incidents
            </h2>
            <p className="mt-2 text-3xl font-bold text-amber-400">7</p>
            <p className="text-xs text-slate-600">Open this week</p>
          </div>
        </div>
      </main>
    </div>
  )
}
