-- =============================================================
-- WasteVision AI — Pro Schema Migration (FIXED)
-- Additive-only: all statements use IF NOT EXISTS / ADD COLUMN IF NOT EXISTS
-- Safe to run on live database with existing phase 1 + phase 1.1 data
-- =============================================================

-- =============================================================
-- 1. USERS — new columns
-- NOTE: avatar_url already exists (VARCHAR 512) — skipped
-- =============================================================
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS last_login_at          TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reporter_verified       BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS verification_requested  BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_deleted              BOOLEAN NOT NULL DEFAULT false;

-- =============================================================
-- 2. REPORTS — new columns
-- NOTE: media_type, address already mentioned but may not exist
-- Adding location column first before trying to update it
-- =============================================================

-- Add location column if it doesn't exist
ALTER TABLE reports
  ADD COLUMN IF NOT EXISTS location GEOGRAPHY(Point, 4326);

-- Add other columns
ALTER TABLE reports
  ADD COLUMN IF NOT EXISTS source_type        TEXT,
  ADD COLUMN IF NOT EXISTS city               TEXT,
  ADD COLUMN IF NOT EXISTS state              TEXT,
  ADD COLUMN IF NOT EXISTS country            TEXT,
  ADD COLUMN IF NOT EXISTS is_flagged         BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS flag_reason        TEXT,
  ADD COLUMN IF NOT EXISTS verified_by        UUID REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS verified_at        TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS estimated_waste_kg FLOAT,
  ADD COLUMN IF NOT EXISTS area_covered       FLOAT,
  ADD COLUMN IF NOT EXISTS is_deleted         BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS media_type         TEXT,
  ADD COLUMN IF NOT EXISTS address            TEXT,
  ADD COLUMN IF NOT EXISTS reporter_id        UUID REFERENCES users(id);

-- Backfill location for any rows where it might be NULL (safe no-op if all set)
UPDATE reports
SET location = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)
WHERE location IS NULL AND latitude IS NOT NULL AND longitude IS NOT NULL;

-- =============================================================
-- 3. DETECTIONS — new columns
-- =============================================================
ALTER TABLE detections
  ADD COLUMN IF NOT EXISTS model_version  TEXT,
  ADD COLUMN IF NOT EXISTS inference_time FLOAT,
  ADD COLUMN IF NOT EXISTS is_verified    BOOLEAN NOT NULL DEFAULT false;

-- =============================================================
-- 4. MAP PINS — new columns
-- =============================================================
ALTER TABLE map_pins
  ADD COLUMN IF NOT EXISTS cluster_id  UUID,
  ADD COLUMN IF NOT EXISTS is_hotspot  BOOLEAN NOT NULL DEFAULT false;

-- =============================================================
-- 5. ANALYTICS — new columns
-- =============================================================
ALTER TABLE analytics
  ADD COLUMN IF NOT EXISTS total_waste_kg   FLOAT,
  ADD COLUMN IF NOT EXISTS hotspot_reports  INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_report_at   TIMESTAMPTZ;

-- =============================================================
-- 6. MEDIA TABLE
-- =============================================================
CREATE TABLE IF NOT EXISTS media (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id       UUID        REFERENCES reports(id) ON DELETE CASCADE,
  media_url       TEXT        NOT NULL,
  media_type      TEXT,
  frame_timestamp FLOAT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================
-- 7. REPORT ACTIONS TABLE
-- =============================================================
CREATE TABLE IF NOT EXISTS report_actions (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id    UUID        REFERENCES reports(id) ON DELETE CASCADE,
  action_type  TEXT,
  performed_by UUID        REFERENCES users(id),
  notes        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT report_actions_action_type_check
    CHECK (action_type IN ('approved', 'rejected', 'cleaned', 'flagged'))
);

-- =============================================================
-- 8. CLEANUP TASKS TABLE
-- =============================================================
CREATE TABLE IF NOT EXISTS cleanup_tasks (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id    UUID        REFERENCES reports(id) ON DELETE CASCADE,
  assigned_to  UUID        REFERENCES users(id),
  status       TEXT        NOT NULL DEFAULT 'assigned',
  completed_at TIMESTAMPTZ,
  proof_image  TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT cleanup_tasks_status_check
    CHECK (status IN ('assigned', 'in_progress', 'completed'))
);

-- =============================================================
-- 9. NOTIFICATIONS TABLE
-- =============================================================
CREATE TABLE IF NOT EXISTS notifications (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      TEXT,
  message    TEXT,
  is_read    BOOLEAN     NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================
-- 10. ADMIN LOGS TABLE
-- =============================================================
CREATE TABLE IF NOT EXISTS admin_logs (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id   UUID        REFERENCES users(id),
  action     TEXT,
  target_id  UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================
-- 11. INDEXES
-- NOTE: idx_reports_status and idx_reports_location already exist — skipped
-- =============================================================
CREATE INDEX IF NOT EXISTS idx_reports_status     ON reports(status);
CREATE INDEX IF NOT EXISTS idx_reports_location   ON reports USING GIST(location);
CREATE INDEX IF NOT EXISTS idx_media_report       ON media(report_id);
CREATE INDEX IF NOT EXISTS idx_cleanup_status     ON cleanup_tasks(status);
CREATE INDEX IF NOT EXISTS idx_cleanup_assigned   ON cleanup_tasks(assigned_to);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_report_actions_report ON report_actions(report_id);
CREATE INDEX IF NOT EXISTS idx_admin_logs_admin   ON admin_logs(admin_id);

-- =============================================================
-- 12. HELPER FUNCTIONS FOR RLS
-- Create functions if they don't exist
-- =============================================================

-- Function to get current user's role
CREATE OR REPLACE FUNCTION get_my_role()
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT role FROM users WHERE id = auth.uid();
$$;

-- Function to check if current user is admin
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- =============================================================
-- 13. ROW LEVEL SECURITY
-- All policies use existing get_my_role() / is_admin() helpers
-- to avoid RLS recursion on the users table.
-- =============================================================

-- ── MEDIA ──────────────────────────────────────────────────────
ALTER TABLE media ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "media_select_public" ON media;
CREATE POLICY "media_select_public" ON media
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM reports r
      WHERE r.id = media.report_id AND r.status = 'approved'
    )
  );

DROP POLICY IF EXISTS "media_insert_reporter_verified" ON media;
CREATE POLICY "media_insert_reporter_verified" ON media
  FOR INSERT WITH CHECK (
    get_my_role() IN ('reporter', 'admin')
    AND EXISTS (
      SELECT 1 FROM users u
      WHERE u.id = auth.uid() AND (u.reporter_verified = true OR u.role = 'admin')
    )
  );

DROP POLICY IF EXISTS "media_all_admin" ON media;
CREATE POLICY "media_all_admin" ON media
  FOR ALL USING (is_admin());

-- ── REPORT ACTIONS ─────────────────────────────────────────────
ALTER TABLE report_actions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "report_actions_select_own" ON report_actions;
CREATE POLICY "report_actions_select_own" ON report_actions
  FOR SELECT USING (
    is_admin()
    OR EXISTS (
      SELECT 1 FROM reports r
      WHERE r.id = report_actions.report_id AND r.reporter_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "report_actions_all_admin" ON report_actions;
CREATE POLICY "report_actions_all_admin" ON report_actions
  FOR ALL USING (is_admin());

-- ── CLEANUP TASKS ──────────────────────────────────────────────
ALTER TABLE cleanup_tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cleanup_tasks_select" ON cleanup_tasks;
CREATE POLICY "cleanup_tasks_select" ON cleanup_tasks
  FOR SELECT USING (
    is_admin()
    OR assigned_to = auth.uid()
    OR status != 'completed'
  );

DROP POLICY IF EXISTS "cleanup_tasks_update_assigned" ON cleanup_tasks;
CREATE POLICY "cleanup_tasks_update_assigned" ON cleanup_tasks
  FOR UPDATE USING (
    is_admin()
    OR assigned_to = auth.uid()
  );

DROP POLICY IF EXISTS "cleanup_tasks_insert_admin" ON cleanup_tasks;
CREATE POLICY "cleanup_tasks_insert_admin" ON cleanup_tasks
  FOR INSERT WITH CHECK (is_admin());

-- ── NOTIFICATIONS ──────────────────────────────────────────────
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notifications_own" ON notifications;
CREATE POLICY "notifications_own" ON notifications
  FOR SELECT USING (user_id = auth.uid() OR is_admin());

DROP POLICY IF EXISTS "notifications_update_own" ON notifications;
CREATE POLICY "notifications_update_own" ON notifications
  FOR UPDATE USING (user_id = auth.uid() OR is_admin());

DROP POLICY IF EXISTS "notifications_insert_admin" ON notifications;
CREATE POLICY "notifications_insert_admin" ON notifications
  FOR INSERT WITH CHECK (is_admin());

-- ── ADMIN LOGS ─────────────────────────────────────────────────
ALTER TABLE admin_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admin_logs_select_admin" ON admin_logs;
CREATE POLICY "admin_logs_select_admin" ON admin_logs
  FOR SELECT USING (is_admin());

DROP POLICY IF EXISTS "admin_logs_insert_admin" ON admin_logs;
CREATE POLICY "admin_logs_insert_admin" ON admin_logs
  FOR INSERT WITH CHECK (is_admin());
