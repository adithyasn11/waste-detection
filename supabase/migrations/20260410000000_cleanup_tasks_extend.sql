-- =============================================================
-- Migration: Extend cleanup_tasks with priority, notes, due_at
-- and add 'pending' + 'cancelled' to the status check constraint
-- =============================================================

-- 1. Drop the old status check constraint
ALTER TABLE cleanup_tasks
  DROP CONSTRAINT IF EXISTS cleanup_tasks_status_check;

-- 2. Add new columns (idempotent with IF NOT EXISTS)
ALTER TABLE cleanup_tasks
  ADD COLUMN IF NOT EXISTS priority   TEXT NOT NULL DEFAULT 'medium',
  ADD COLUMN IF NOT EXISTS notes      TEXT,
  ADD COLUMN IF NOT EXISTS due_at     TIMESTAMPTZ;

-- 3. Add check constraints for new column
ALTER TABLE cleanup_tasks
  ADD CONSTRAINT cleanup_tasks_priority_check
    CHECK (priority IN ('low', 'medium', 'high', 'critical'));

-- 4. Re-add status check with full set of valid values
ALTER TABLE cleanup_tasks
  ADD CONSTRAINT cleanup_tasks_status_check
    CHECK (status IN ('pending', 'assigned', 'in_progress', 'completed', 'cancelled'));

-- 5. Update RLS policies to include the new statuses
-- (existing policies reference status values — refresh them)

-- Allow public / reporters to see non-completed, non-cancelled tasks
DROP POLICY IF EXISTS cleanup_tasks_select ON cleanup_tasks;
CREATE POLICY cleanup_tasks_select ON cleanup_tasks
  FOR SELECT USING (
    get_my_role() = 'admin'
    OR assigned_to = auth.uid()
    OR status NOT IN ('completed', 'cancelled')
  );

-- Reporters can update tasks assigned to them
DROP POLICY IF EXISTS cleanup_tasks_update_assigned ON cleanup_tasks;
CREATE POLICY cleanup_tasks_update_assigned ON cleanup_tasks
  FOR UPDATE USING (
    get_my_role() = 'admin'
    OR assigned_to = auth.uid()
  );

-- Only admins can insert
DROP POLICY IF EXISTS cleanup_tasks_insert_admin ON cleanup_tasks;
CREATE POLICY cleanup_tasks_insert_admin ON cleanup_tasks
  FOR INSERT WITH CHECK (get_my_role() = 'admin');
