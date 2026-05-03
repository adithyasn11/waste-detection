-- =============================================================
-- Migration: Extend reports.status check constraint
-- =============================================================

-- Drop any existing check constraint on reports.status (by name or auto-generated)
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'reports'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%status%'
  LOOP
    EXECUTE 'ALTER TABLE reports DROP CONSTRAINT IF EXISTS ' || quote_ident(r.conname);
  END LOOP;
END $$;

ALTER TABLE reports
  ADD CONSTRAINT reports_status_check
    CHECK (status IN ('pending', 'approved', 'rejected', 'flagged', 'accepted', 'in_progress', 'resolved'));

-- Add report_id to cleanup_tasks if not already there
ALTER TABLE cleanup_tasks
  ADD COLUMN IF NOT EXISTS report_id UUID REFERENCES reports(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS cleanup_tasks_report_id_idx ON cleanup_tasks (report_id);
