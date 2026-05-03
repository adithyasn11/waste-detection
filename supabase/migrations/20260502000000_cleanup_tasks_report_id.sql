-- =============================================================
-- Migration: Add report_id to cleanup_tasks
-- Links a cleanup task back to the originating report so that
-- confirming proof automatically resolves the source report.
-- =============================================================

ALTER TABLE cleanup_tasks
  ADD COLUMN IF NOT EXISTS report_id UUID REFERENCES reports(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS cleanup_tasks_report_id_idx ON cleanup_tasks (report_id);
