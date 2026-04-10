-- Watch Zones table
-- Run this in your Supabase SQL Editor

CREATE TABLE IF NOT EXISTS watch_zones (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  latitude        DOUBLE PRECISION NOT NULL,
  longitude       DOUBLE PRECISION NOT NULL,
  radius_meters   DOUBLE PRECISION NOT NULL DEFAULT 500,
  notes           TEXT,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for fast per-reporter queries
CREATE INDEX IF NOT EXISTS idx_watch_zones_reporter ON watch_zones (reporter_id);

-- Row Level Security
ALTER TABLE watch_zones ENABLE ROW LEVEL SECURITY;

-- Reporters can only read/write their own zones
CREATE POLICY "reporters_own_zones" ON watch_zones
  USING (reporter_id = auth.uid())
  WITH CHECK (reporter_id = auth.uid());
