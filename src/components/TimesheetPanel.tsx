import { useState } from 'react'
import type { TimesheetEntry } from '@/types/database'

interface TimesheetPanelProps {
  entries: TimesheetEntry[]
  today: string
  onStart: (description: string) => Promise<void>
  onStop: (id: string) => Promise<void>
  onDelete: (id: string) => Promise<void>
}

function formatDuration(minutes: number | null): string {
  if (minutes === null) return '--'
  const h = Math.floor(minutes / 60)
  const m = Math.round(minutes % 60)
  if (h === 0) return `${m}m`
  return `${h}h ${m}m`
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export function TimesheetPanel({
  entries,
  today,
  onStart,
  onStop,
  onDelete,
}: TimesheetPanelProps) {
  const [description, setDescription] = useState('')
  const [starting, setStarting] = useState(false)
  const todayEntries = entries.filter((e) => e.entry_date === today)
  const activeEntry = todayEntries.find((e) => !e.end_time)

  const totalMinutes = todayEntries.reduce((sum, e) => sum + (e.duration_minutes ?? 0), 0)

  const handleStart = async () => {
    if (!description.trim()) return
    setStarting(true)
    try {
      await onStart(description.trim())
      setDescription('')
    } finally {
      setStarting(false)
    }
  }

  return (
    <div className="rounded-lg border border-slate-700 bg-slate-800/50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-medium text-slate-200">Timesheet</h3>
        <span className="text-sm text-slate-400">
          Today: <span className="font-mono text-cyan-400">{formatDuration(totalMinutes)}</span>
        </span>
      </div>

      {activeEntry ? (
        <div className="mb-4 rounded bg-slate-700/50 p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-200">{activeEntry.description}</p>
              <p className="text-xs text-slate-400">
                Started {formatTime(activeEntry.start_time)}
              </p>
            </div>
            <button
              onClick={() => onStop(activeEntry.id)}
              className="rounded bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-500"
            >
              Stop
            </button>
          </div>
        </div>
      ) : (
        <div className="mb-4 flex gap-2">
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What are you working on?"
            className="flex-1 rounded border border-slate-600 bg-slate-700 px-3 py-2 text-sm text-slate-200 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleStart()
            }}
          />
          <button
            onClick={handleStart}
            disabled={starting || !description.trim()}
            className="rounded bg-cyan-600 px-3 py-2 text-sm font-medium text-white hover:bg-cyan-500 disabled:opacity-50"
          >
            {starting ? '...' : 'Start'}
          </button>
        </div>
      )}

      <div className="space-y-1">
        {todayEntries
          .filter((e) => e.end_time)
          .sort((a, b) => b.start_time.localeCompare(a.start_time))
          .map((entry) => (
            <div
              key={entry.id}
              className="flex items-center justify-between rounded px-2 py-1.5 hover:bg-slate-700/30"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-slate-300">{entry.description}</p>
                <p className="text-xs text-slate-500">
                  {formatTime(entry.start_time)} - {formatTime(entry.end_time!)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-slate-400">
                  {formatDuration(entry.duration_minutes)}
                </span>
                <button
                  onClick={() => onDelete(entry.id)}
                  className="text-slate-500 hover:text-red-400"
                >
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>
              </div>
            </div>
          ))}
        {todayEntries.filter((e) => e.end_time).length === 0 && (
          <p className="py-2 text-center text-xs text-slate-500">No entries yet today</p>
        )}
      </div>
    </div>
  )
}
