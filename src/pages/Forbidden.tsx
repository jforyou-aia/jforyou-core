import { Link } from 'react-router-dom'

export function ForbiddenPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-950 text-slate-200">
      <h1 className="text-6xl font-bold text-red-400">403</h1>
      <p className="text-lg text-slate-400">Access forbidden</p>
      <p className="text-sm text-slate-600">
        You do not have the required permissions for this page.
      </p>
      <Link
        to="/"
        className="mt-4 rounded-lg bg-slate-800 px-6 py-2 text-sm font-medium transition hover:bg-slate-700"
      >
        Go to Dashboard
      </Link>
    </main>
  )
}
