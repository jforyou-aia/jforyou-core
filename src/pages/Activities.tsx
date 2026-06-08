import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { CalendarView } from '@/components/CalendarView'
import { ActivityForm } from '@/components/ActivityForm'
import { TimesheetPanel } from '@/components/TimesheetPanel'
import { FullPageSpinner } from '@/components/FullPageSpinner'
import {
  listActivities,
  createActivity,
  updateActivity,
  deleteActivity,
  listTimesheetEntries,
  createTimesheetEntry,
  deleteTimesheetEntry,
  stopTimesheetEntry,
} from '@/lib/activities'
import type { Activity, ActivityInsert } from '@/types/database'

type ViewMode = 'list' | 'calendar'

const TYPE_COLORS: Record<string, string> = {
  task: 'border-l-slate-500',
  meeting: 'border-l-purple-500',
  appointment: 'border-l-green-500',
  reminder: 'border-l-amber-500',
}

const TYPE_LABELS: Record<string, string> = {
  task: 'Task',
  meeting: 'Meeting',
  appointment: 'Appointment',
  reminder: 'Reminder',
}

function formatTime(time: string | null): string {
  if (!time) return ''
  return time.slice(0, 5)
}

export function Activities() {
  const { user } = useAuth()
  const [activities, setActivities] = useState<Activity[]>([])
  const [timesheetEntries, setTimesheetEntries] = useState<
    Awaited<ReturnType<typeof listTimesheetEntries>>
  >([])
  const [loading, setLoading] = useState(true)
  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const [currentMonth, setCurrentMonth] = useState(new Date())
  const [showForm, setShowForm] = useState(false)
  const [editingActivity, setEditingActivity] = useState<Activity | undefined>()
  const [selectedDate, setSelectedDate] = useState<string>(
    new Date().toISOString().slice(0, 10),
  )

  const today = new Date().toISOString().slice(0, 10)

  const monthRange = useMemo(() => {
    const year = currentMonth.getFullYear()
    const month = currentMonth.getMonth()
    const start = `${year}-${String(month + 1).padStart(2, '0')}-01`
    const end = new Date(year, month + 1, 0).toISOString().slice(0, 10)
    return { start, end }
  }, [currentMonth])

  const loadData = useCallback(async () => {
    if (!user) return
    try {
      const [acts, entries] = await Promise.all([
        listActivities(monthRange.start, monthRange.end),
        listTimesheetEntries(monthRange.start, monthRange.end),
      ])
      setActivities(acts)
      setTimesheetEntries(entries)
    } catch (err) {
      console.error('Failed to load activities:', err)
    } finally {
      setLoading(false)
    }
  }, [user, monthRange])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleCreate = async (data: ActivityInsert) => {
    await createActivity(data)
    setShowForm(false)
    await loadData()
  }

  const handleUpdate = async (data: ActivityInsert) => {
    if (!editingActivity) return
    await updateActivity({ id: editingActivity.id, ...data })
    setEditingActivity(undefined)
    await loadData()
  }

  const handleDelete = async (id: string) => {
    await deleteActivity(id)
    await loadData()
  }

  const handleStartTimer = async (description: string) => {
    await createTimesheetEntry({
      description,
      entry_date: today,
    })
    await loadData()
  }

  const handleStopTimer = async (id: string) => {
    await stopTimesheetEntry(id)
    await loadData()
  }

  const handleDeleteTimesheet = async (id: string) => {
    await deleteTimesheetEntry(id)
    await loadData()
  }

  const handleDayClick = (date: string) => {
    setSelectedDate(date)
    setViewMode('list')
  }

  if (loading) {
    return <FullPageSpinner label="Loading activities" />
  }

  const selectedActivities = activities.filter(
    (a) => a.activity_date === selectedDate,
  )

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-100">Activities</h1>
        <button
          onClick={() => setShowForm(true)}
          className="rounded bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-500"
        >
          + New Activity
        </button>
      </div>

      <div className="mb-4 flex gap-2">
        <button
          onClick={() => setViewMode('list')}
          className={`rounded px-3 py-1.5 text-sm font-medium ${
            viewMode === 'list'
              ? 'bg-cyan-600 text-white'
              : 'bg-slate-700 text-slate-400 hover:text-slate-200'
          }`}
        >
          List
        </button>
        <button
          onClick={() => setViewMode('calendar')}
          className={`rounded px-3 py-1.5 text-sm font-medium ${
            viewMode === 'calendar'
              ? 'bg-cyan-600 text-white'
              : 'bg-slate-700 text-slate-400 hover:text-slate-200'
          }`}
        >
          Calendar
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {viewMode === 'calendar' ? (
            <CalendarView
              currentMonth={currentMonth}
              activities={activities}
              onPrevMonth={() =>
                setCurrentMonth(
                  (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1),
                )
              }
              onNextMonth={() =>
                setCurrentMonth(
                  (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1),
                )
              }
              onDayClick={handleDayClick}
            />
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-medium text-slate-400">
                  {selectedDate === today
                    ? "Today's Activities"
                    : new Date(selectedDate + 'T12:00:00').toLocaleDateString(
                        'en-US',
                        {
                          weekday: 'long',
                          month: 'long',
                          day: 'numeric',
                          year: 'numeric',
                        },
                      )}
                </h2>
                <button
                  onClick={() => {
                    setSelectedDate(today)
                  }}
                  className="text-xs text-cyan-500 hover:text-cyan-400"
                >
                  Today
                </button>
              </div>

              {selectedActivities.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-700 p-8 text-center">
                  <p className="text-sm text-slate-500">No activities for this day</p>
                  <button
                    onClick={() => setShowForm(true)}
                    className="mt-2 text-sm text-cyan-500 hover:text-cyan-400"
                  >
                    Add one
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {selectedActivities.map((activity) => (
                    <div
                      key={activity.id}
                      className={`rounded-r-lg border-l-4 bg-slate-800/50 px-4 py-3 ${
                        TYPE_COLORS[activity.type_slug] ?? 'border-l-slate-500'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <h3
                              className={`truncate font-medium ${
                                activity.status_slug === 'completed'
                                  ? 'text-slate-500 line-through'
                                  : 'text-slate-200'
                              }`}
                            >
                              {activity.title}
                            </h3>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider ${
                                activity.status_slug === 'completed'
                                  ? 'bg-green-900/50 text-green-400'
                                  : activity.status_slug === 'cancelled'
                                    ? 'bg-red-900/50 text-red-400'
                                    : 'bg-slate-700 text-slate-400'
                              }`}
                            >
                              {activity.status_slug}
                            </span>
                          </div>
                          {activity.description && (
                            <p className="mt-0.5 text-sm text-slate-400">
                              {activity.description}
                            </p>
                          )}
                          <div className="mt-1 flex items-center gap-3 text-xs text-slate-500">
                            <span>{TYPE_LABELS[activity.type_slug] ?? activity.type_slug}</span>
                            {activity.start_time && (
                              <span>
                                {formatTime(activity.start_time)}
                                {activity.end_time && ` - ${formatTime(activity.end_time)}`}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="ml-3 flex items-center gap-1">
                          <button
                            onClick={() => setEditingActivity(activity)}
                            className="rounded p-1 text-slate-500 hover:text-cyan-400"
                          >
                            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                            </svg>
                          </button>
                          <button
                            onClick={() => handleDelete(activity.id)}
                            className="rounded p-1 text-slate-500 hover:text-red-400"
                          >
                            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div>
          <TimesheetPanel
            entries={timesheetEntries}
            today={today}
            onStart={handleStartTimer}
            onStop={handleStopTimer}
            onDelete={handleDeleteTimesheet}
          />
        </div>
      </div>

      {showForm && (
        <ActivityForm
          defaultDate={selectedDate}
          onSubmit={handleCreate}
          onCancel={() => setShowForm(false)}
        />
      )}

      {editingActivity && (
        <ActivityForm
          activity={editingActivity}
          onSubmit={handleUpdate}
          onCancel={() => setEditingActivity(undefined)}
        />
      )}
    </div>
  )
}
