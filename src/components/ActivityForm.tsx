import { useState } from 'react'
import type { Activity, ActivityInsert, ActivityType, ActivityStatus } from '@/types/database'

interface ActivityFormProps {
  activity?: Activity
  defaultDate?: string
  onSubmit: (data: ActivityInsert) => Promise<void>
  onCancel: () => void
}

const ACTIVITY_TYPES: { value: ActivityType; label: string }[] = [
  { value: 'task', label: 'Task' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'appointment', label: 'Appointment' },
  { value: 'reminder', label: 'Reminder' },
]

const ACTIVITY_STATUSES: { value: ActivityStatus; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
]

export function ActivityForm({ activity, defaultDate, onSubmit, onCancel }: ActivityFormProps) {
  const today = new Date().toISOString().slice(0, 10)

  const [title, setTitle] = useState(activity?.title ?? '')
  const [description, setDescription] = useState(activity?.description ?? '')
  const [activityDate, setActivityDate] = useState(
    activity?.activity_date ?? defaultDate ?? today,
  )
  const [startTime, setStartTime] = useState(activity?.start_time?.slice(0, 5) ?? '')
  const [endTime, setEndTime] = useState(activity?.end_time?.slice(0, 5) ?? '')
  const [typeSlug, setTypeSlug] = useState<ActivityType>(activity?.type_slug ?? 'task')
  const [statusSlug, setStatusSlug] = useState<ActivityStatus>(
    activity?.status_slug ?? 'pending',
  )
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      await onSubmit({
        title,
        description: description || null,
        activity_date: activityDate,
        start_time: startTime ? `${startTime}:00` : null,
        end_time: endTime ? `${endTime}:00` : null,
        type_slug: typeSlug,
        status_slug: statusSlug,
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-lg bg-slate-800 p-6 shadow-xl"
      >
        <h2 className="mb-4 text-lg font-semibold text-slate-100">
          {activity ? 'Edit Activity' : 'New Activity'}
        </h2>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-sm text-slate-400">Title *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-200 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm text-slate-400">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-200 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-sm text-slate-400">Date *</label>
              <input
                type="date"
                required
                value={activityDate}
                onChange={(e) => setActivityDate(e.target.value)}
                className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-200 focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm text-slate-400">Type</label>
              <select
                value={typeSlug}
                onChange={(e) => setTypeSlug(e.target.value as ActivityType)}
                className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-200 focus:border-cyan-500 focus:outline-none"
              >
                {ACTIVITY_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-sm text-slate-400">Start Time</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-200 focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm text-slate-400">End Time</label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-200 focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm text-slate-400">Status</label>
            <select
              value={statusSlug}
              onChange={(e) => setStatusSlug(e.target.value as ActivityStatus)}
              className="w-full rounded border border-slate-600 bg-slate-700 px-3 py-2 text-slate-200 focus:border-cyan-500 focus:outline-none"
            >
              {ACTIVITY_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded px-4 py-2 text-sm text-slate-400 hover:text-slate-200"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-500 disabled:opacity-50"
          >
            {submitting ? 'Saving...' : activity ? 'Update' : 'Create'}
          </button>
        </div>
      </form>
    </div>
  )
}
