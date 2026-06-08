CREATE TABLE activity_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL
);

INSERT INTO activity_types (slug, label) VALUES
  ('task', 'Task'),
  ('meeting', 'Meeting'),
  ('appointment', 'Appointment'),
  ('reminder', 'Reminder');

CREATE TABLE activity_statuses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL
);

INSERT INTO activity_statuses (slug, label) VALUES
  ('pending', 'Pending'),
  ('completed', 'Completed'),
  ('cancelled', 'Cancelled');

CREATE TABLE activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  activity_date DATE NOT NULL,
  start_time TIME,
  end_time TIME,
  type_slug TEXT NOT NULL REFERENCES activity_types(slug) DEFAULT 'task',
  status_slug TEXT NOT NULL REFERENCES activity_statuses(slug) DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_activities_user_date ON activities (user_id, activity_date DESC);

CREATE TABLE timesheet_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_id UUID REFERENCES activities(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  start_time TIMESTAMPTZ NOT NULL DEFAULT now(),
  end_time TIMESTAMPTZ,
  duration_minutes INTEGER GENERATED ALWAYS AS (
    CASE WHEN end_time IS NOT NULL
      THEN EXTRACT(EPOCH FROM (end_time - start_time)) / 60
      ELSE NULL
    END
  ) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_timesheet_user_date ON timesheet_entries (user_id, entry_date DESC);

CREATE OR REPLACE FUNCTION handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_activities_updated_at
  BEFORE UPDATE ON activities
  FOR EACH ROW EXECUTE FUNCTION handle_updated_at();

CREATE TRIGGER set_timesheet_entries_updated_at
  BEFORE UPDATE ON timesheet_entries
  FOR EACH ROW EXECUTE FUNCTION handle_updated_at();

ALTER TABLE activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE timesheet_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "activities_select_own" ON activities
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "activities_insert_own" ON activities
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "activities_update_own" ON activities
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "activities_delete_own" ON activities
  FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "timesheet_select_own" ON timesheet_entries
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "timesheet_insert_own" ON timesheet_entries
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "timesheet_update_own" ON timesheet_entries
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "timesheet_delete_own" ON timesheet_entries
  FOR DELETE USING (auth.uid() = user_id);
