import { supabase } from '@/lib/supabase'
import type {
  Activity,
  ActivityInsert,
  ActivityUpdate,
  TimesheetEntry,
  TimesheetInsert,
  TimesheetUpdate,
} from '@/types/database'

export async function listActivities(
  startDate: string,
  endDate: string,
): Promise<Activity[]> {
  const { data, error } = await supabase
    .from('activities')
    .select('*')
    .gte('activity_date', startDate)
    .lte('activity_date', endDate)
    .order('activity_date', { ascending: true })
    .order('start_time', { ascending: true })

  if (error) throw error
  return data ?? []
}

export async function createActivity(input: ActivityInsert): Promise<Activity> {
  const { data, error } = await supabase
    .from('activities')
    .insert(input)
    .select()
    .single()

  if (error) throw error
  return data
}

export async function updateActivity(input: ActivityUpdate): Promise<Activity> {
  const { id, ...rest } = input
  const { data, error } = await supabase
    .from('activities')
    .update(rest)
    .eq('id', id)
    .select()
    .single()

  if (error) throw error
  return data
}

export async function deleteActivity(id: string): Promise<void> {
  const { error } = await supabase
    .from('activities')
    .delete()
    .eq('id', id)

  if (error) throw error
}

export async function listTimesheetEntries(
  startDate: string,
  endDate: string,
): Promise<TimesheetEntry[]> {
  const { data, error } = await supabase
    .from('timesheet_entries')
    .select('*')
    .gte('entry_date', startDate)
    .lte('entry_date', endDate)
    .order('entry_date', { ascending: true })
    .order('start_time', { ascending: true })

  if (error) throw error
  return data ?? []
}

export async function createTimesheetEntry(
  input: TimesheetInsert,
): Promise<TimesheetEntry> {
  const { data, error } = await supabase
    .from('timesheet_entries')
    .insert(input)
    .select()
    .single()

  if (error) throw error
  return data
}

export async function updateTimesheetEntry(
  input: TimesheetUpdate,
): Promise<TimesheetEntry> {
  const { id, ...rest } = input
  const { data, error } = await supabase
    .from('timesheet_entries')
    .update(rest)
    .eq('id', id)
    .select()
    .single()

  if (error) throw error
  return data
}

export async function deleteTimesheetEntry(id: string): Promise<void> {
  const { error } = await supabase
    .from('timesheet_entries')
    .delete()
    .eq('id', id)

  if (error) throw error
}

export async function stopTimesheetEntry(id: string): Promise<TimesheetEntry> {
  const { data, error } = await supabase
    .from('timesheet_entries')
    .update({ end_time: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()

  if (error) throw error
  return data
}
