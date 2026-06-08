interface FullPageSpinnerProps {
  label?: string
}

export function FullPageSpinner({ label = 'Loading' }: FullPageSpinnerProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-950 text-slate-200"
    >
      <span
        aria-hidden="true"
        className="h-12 w-12 animate-spin rounded-full border-4 border-slate-700 border-t-cyan-400"
      />
      <p className="text-sm font-medium tracking-wide text-slate-400">{label}</p>
    </div>
  )
}
