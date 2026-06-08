export type ActivityType = 'task' | 'meeting' | 'appointment' | 'reminder'
export type ActivityStatus = 'pending' | 'completed' | 'cancelled'

export interface Activity {
  id: string
  user_id: string
  title: string
  description: string | null
  activity_date: string
  start_time: string | null
  end_time: string | null
  type_slug: ActivityType
  status_slug: ActivityStatus
  created_at: string
  updated_at: string
}

export interface ActivityInsert {
  title: string
  description?: string | null
  activity_date: string
  start_time?: string | null
  end_time?: string | null
  type_slug?: ActivityType
  status_slug?: ActivityStatus
}

export interface ActivityUpdate extends Partial<ActivityInsert> {
  id: string
}

export interface TimesheetEntry {
  id: string
  user_id: string
  activity_id: string | null
  description: string
  entry_date: string
  start_time: string
  end_time: string | null
  duration_minutes: number | null
  created_at: string
  updated_at: string
}

export interface TimesheetInsert {
  activity_id?: string | null
  description: string
  entry_date?: string
  start_time?: string
  end_time?: string | null
}

export interface TimesheetUpdate extends Partial<Omit<TimesheetInsert, 'entry_date'>> {
  id: string
}
