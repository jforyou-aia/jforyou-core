import type { Activity } from '@/types/database'

interface CalendarViewProps {
  currentMonth: Date
  activities: Activity[]
  onPrevMonth: () => void
  onNextMonth: () => void
  onDayClick: (date: string) => void
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

function getActivitiesForDay(activities: Activity[], date: string): Activity[] {
  return activities.filter((a) => a.activity_date === date)
}

const TYPE_DOT_COLORS: Record<string, string> = {
  task: 'bg-slate-500',
  meeting: 'bg-purple-500',
  appointment: 'bg-green-500',
  reminder: 'bg-amber-500',
}

export function CalendarView({
  currentMonth,
  activities,
  onPrevMonth,
  onNextMonth,
  onDayClick,
}: CalendarViewProps) {
  const year = currentMonth.getFullYear()
  const month = currentMonth.getMonth()

  const firstDay = new Date(year, month, 1)
  const lastDay = new Date(year, month + 1, 0)
  const startPad = firstDay.getDay()
  const totalDays = lastDay.getDate()

  const today = new Date().toISOString().slice(0, 10)

  const prefix = Array.from({ length: startPad }, (_, i) => (
    <div key={`pad-${i}`} className="p-1" />
  ))

  const days = Array.from({ length: totalDays }, (_, i) => {
    const day = i + 1
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    const dayActivities = getActivitiesForDay(activities, dateStr)
    const isToday = dateStr === today

    return (
      <button
        key={dateStr}
        onClick={() => onDayClick(dateStr)}
        className={`flex flex-col items-start rounded p-1 text-left transition-colors hover:bg-slate-700/50 ${
          isToday ? 'ring-1 ring-cyan-500' : ''
        }`}
      >
        <span
          className={`text-xs ${
            isToday ? 'font-bold text-cyan-400' : 'text-slate-400'
          }`}
        >
          {day}
        </span>
        {dayActivities.length > 0 && (
          <div className="mt-0.5 flex flex-wrap gap-0.5">
            {dayActivities.slice(0, 3).map((a) => (
              <span
                key={a.id}
                className={`h-1.5 w-1.5 rounded-full ${TYPE_DOT_COLORS[a.type_slug] ?? 'bg-slate-500'}`}
              />
            ))}
            {dayActivities.length > 3 && (
              <span className="text-[10px] text-slate-500">
                +{dayActivities.length - 3}
              </span>
            )}
          </div>
        )}
      </button>
    )
  })

  return (
    <div className="rounded-lg border border-slate-700 bg-slate-800/50">
      <div className="flex items-center justify-between px-4 py-3">
        <button
          onClick={onPrevMonth}
          className="rounded p-1 text-slate-400 hover:bg-slate-700 hover:text-slate-200"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <h3 className="font-medium text-slate-200">
          {MONTH_NAMES[month]} {year}
        </h3>
        <button
          onClick={onNextMonth}
          className="rounded p-1 text-slate-400 hover:bg-slate-700 hover:text-slate-200"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>

      <div className="grid grid-cols-7 gap-px px-2 pb-2">
        {DAY_NAMES.map((name) => (
          <div key={name} className="py-1 text-center text-[11px] font-medium uppercase tracking-wider text-slate-500">
            {name}
          </div>
        ))}
        {prefix}
        {days}
      </div>
    </div>
  )
}
