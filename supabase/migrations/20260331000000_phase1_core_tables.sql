-- =============================================================
-- WasteVision AI — Phase 1: Core Database Tables
-- Run via: python backend/apply_migration.py
-- =============================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =============================================================
-- SECURITY DEFINER HELPERS
-- Must be created BEFORE RLS policies to avoid infinite recursion.
-- These run as the function owner (postgres) so they bypass RLS.
-- =============================================================

CREATE OR REPLACE FUNCTION get_my_role()
RETURNS TEXT
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.users WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- =============================================================
-- 1. USERS TABLE
-- =============================================================
CREATE TABLE IF NOT EXISTS users (
  id               UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  email            VARCHAR(255)  UNIQUE NOT NULL,
  full_name        VARCHAR(255),
  display_name     VARCHAR(100),
  avatar_url       VARCHAR(512),
  role             VARCHAR(20)   NOT NULL DEFAULT 'user'
                                 CHECK (role IN ('admin', 'reporter', 'user')),
  is_suspended     BOOLEAN       NOT NULL DEFAULT FALSE,
  default_lat      DOUBLE PRECISION,
  default_lng      DOUBLE PRECISION,
  notify_hotspots  BOOLEAN       NOT NULL DEFAULT TRUE,
  created_at       TIMESTAMPTZ   NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ   NOT NULL DEFAULT now(),
  last_seen_at     TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- =============================================================
-- 2. REPORTS TABLE
-- =============================================================
CREATE TABLE IF NOT EXISTS reports (
  id                  UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id         UUID          NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  -- Media
  media_type          VARCHAR(10)   NOT NULL CHECK (media_type IN ('image', 'video')),
  media_url           VARCHAR(512)  NOT NULL,
  thumbnail_url       VARCHAR(512),
  original_filename   VARCHAR(255),
  file_size_bytes     BIGINT,

  -- Geolocation
  latitude            DOUBLE PRECISION NOT NULL,
  longitude           DOUBLE PRECISION NOT NULL,
  address             VARCHAR(512),
  location            GEOGRAPHY(POINT, 4326),

  -- Report Metadata
  description         TEXT,
  severity            VARCHAR(20)   NOT NULL DEFAULT 'medium'
                                    CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  tags                TEXT[],

  -- AI Detection Summary
  total_objects       INTEGER       NOT NULL DEFAULT 0,
  primary_class       VARCHAR(100),
  avg_confidence      FLOAT,

  -- Workflow Status
  status              VARCHAR(20)   NOT NULL DEFAULT 'pending'
                                    CHECK (status IN ('pending', 'approved', 'rejected', 'flagged')),
  reviewed_by         UUID          REFERENCES users(id),
  review_note         TEXT,
  reviewed_at         TIMESTAMPTZ,

  created_at          TIMESTAMPTZ   NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reports_status       ON reports(status);
CREATE INDEX IF NOT EXISTS idx_reports_reporter_id  ON reports(reporter_id);
CREATE INDEX IF NOT EXISTS idx_reports_location     ON reports USING GIST(location);
CREATE INDEX IF NOT EXISTS idx_reports_created_at   ON reports(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_severity     ON reports(severity);

-- =============================================================
-- 3. DETECTIONS TABLE
-- =============================================================
CREATE TABLE IF NOT EXISTS detections (
  id            UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id     UUID          NOT NULL REFERENCES reports(id) ON DELETE CASCADE,

  class_name    VARCHAR(100)  NOT NULL,
  confidence    FLOAT         NOT NULL CHECK (confidence >= 0.0 AND confidence <= 1.0),

  -- Bounding box (normalized 0–1)
  bbox_x        FLOAT,
  bbox_y        FLOAT,
  bbox_w        FLOAT,
  bbox_h        FLOAT,

  -- Video-specific
  frame_number  INTEGER,
  timestamp_ms  INTEGER,

  created_at    TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_detections_report_id  ON detections(report_id);
CREATE INDEX IF NOT EXISTS idx_detections_class_name ON detections(class_name);

-- =============================================================
-- 4. MAP_PINS TABLE
-- =============================================================
CREATE TABLE IF NOT EXISTS map_pins (
  id            UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id     UUID          NOT NULL UNIQUE REFERENCES reports(id) ON DELETE CASCADE,

  latitude      DOUBLE PRECISION NOT NULL,
  longitude     DOUBLE PRECISION NOT NULL,
  location      GEOGRAPHY(POINT, 4326),

  -- Denormalized for fast map rendering
  severity      VARCHAR(20)   NOT NULL,
  primary_class VARCHAR(100),
  total_objects INTEGER       NOT NULL DEFAULT 0,
  thumbnail_url VARCHAR(512),
  address       VARCHAR(512),

  created_at    TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_map_pins_location ON map_pins USING GIST(location);
CREATE INDEX IF NOT EXISTS idx_map_pins_severity ON map_pins(severity);

-- =============================================================
-- 5. ANALYTICS TABLE
-- =============================================================
CREATE TABLE IF NOT EXISTS analytics (
  id                    UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               UUID          UNIQUE REFERENCES users(id) ON DELETE CASCADE,

  total_reports         INTEGER       NOT NULL DEFAULT 0,
  approved_reports      INTEGER       NOT NULL DEFAULT 0,
  rejected_reports      INTEGER       NOT NULL DEFAULT 0,
  total_objects_found   INTEGER       NOT NULL DEFAULT 0,
  cleanups_completed    INTEGER       NOT NULL DEFAULT 0,
  avg_confidence        FLOAT,
  most_common_class     VARCHAR(100),

  updated_at            TIMESTAMPTZ   NOT NULL DEFAULT now()
);

-- =============================================================
-- 6. TRIGGERS & FUNCTIONS
-- =============================================================

-- updated_at auto-updater
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_users_updated_at ON users;
CREATE TRIGGER set_users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS set_reports_updated_at ON reports;
CREATE TRIGGER set_reports_updated_at
BEFORE UPDATE ON reports
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Auto-sync from Supabase auth.users → public.users on signup
-- Supabase Auth writes to auth.users; this trigger mirrors it to public.users.
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.users (id, email, full_name, display_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)),
    -- Prevent self-signup as admin; only DB-level seeding can set admin role
    CASE
      WHEN COALESCE(NEW.raw_user_meta_data->>'role', 'user') = 'admin' THEN 'user'
      ELSE COALESCE(NEW.raw_user_meta_data->>'role', 'user')
    END
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- Auto-create analytics row when user is inserted
CREATE OR REPLACE FUNCTION create_user_analytics()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO analytics(user_id) VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS after_user_insert ON users;
CREATE TRIGGER after_user_insert
AFTER INSERT ON users
FOR EACH ROW EXECUTE FUNCTION create_user_analytics();

-- Auto-create map pin when report is approved
CREATE OR REPLACE FUNCTION create_map_pin_on_approve()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'approved' AND (OLD.status IS NULL OR OLD.status != 'approved') THEN
    INSERT INTO map_pins (
      report_id, latitude, longitude, location,
      severity, primary_class, total_objects, thumbnail_url, address
    ) VALUES (
      NEW.id, NEW.latitude, NEW.longitude,
      ST_SetSRID(ST_MakePoint(NEW.longitude, NEW.latitude), 4326)::geography,
      NEW.severity, NEW.primary_class, NEW.total_objects,
      NEW.thumbnail_url, NEW.address
    )
    ON CONFLICT (report_id) DO UPDATE SET
      severity      = EXCLUDED.severity,
      primary_class = EXCLUDED.primary_class,
      total_objects = EXCLUDED.total_objects,
      thumbnail_url = EXCLUDED.thumbnail_url,
      address       = EXCLUDED.address;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS after_report_approve ON reports;
CREATE TRIGGER after_report_approve
AFTER UPDATE OF status ON reports
FOR EACH ROW EXECUTE FUNCTION create_map_pin_on_approve();

-- Auto-update reporter analytics on report status change
CREATE OR REPLACE FUNCTION update_reporter_analytics()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'approved' AND (OLD.status IS NULL OR OLD.status != 'approved') THEN
    UPDATE analytics SET
      total_reports       = total_reports + 1,
      approved_reports    = approved_reports + 1,
      total_objects_found = total_objects_found + NEW.total_objects,
      updated_at          = now()
    WHERE user_id = NEW.reporter_id;
  ELSIF NEW.status = 'rejected' AND (OLD.status IS NULL OR OLD.status != 'rejected') THEN
    UPDATE analytics SET
      total_reports    = total_reports + 1,
      rejected_reports = rejected_reports + 1,
      updated_at       = now()
    WHERE user_id = NEW.reporter_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS after_report_review ON reports;
CREATE TRIGGER after_report_review
AFTER UPDATE OF status ON reports
FOR EACH ROW EXECUTE FUNCTION update_reporter_analytics();

-- =============================================================
-- 7. ROW LEVEL SECURITY
-- All policies use get_my_role() / is_admin() to prevent
-- the infinite recursion that occurs when RLS policies query
-- the same table they're protecting.
-- =============================================================

-- USERS
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users_own_row" ON users;
CREATE POLICY "users_own_row" ON users
  FOR ALL USING (auth.uid() = id);

DROP POLICY IF EXISTS "admins_all_users" ON users;
CREATE POLICY "admins_all_users" ON users
  FOR ALL USING (get_my_role() = 'admin');

-- REPORTS
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_approved_reports" ON reports;
CREATE POLICY "public_approved_reports" ON reports
  FOR SELECT USING (status = 'approved');

DROP POLICY IF EXISTS "reporters_own_reports" ON reports;
CREATE POLICY "reporters_own_reports" ON reports
  FOR ALL USING (reporter_id = auth.uid());

DROP POLICY IF EXISTS "admins_all_reports" ON reports;
CREATE POLICY "admins_all_reports" ON reports
  FOR ALL USING (get_my_role() = 'admin');

-- DETECTIONS (readable if parent report is readable — approved or own)
ALTER TABLE detections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_approved_detections" ON detections;
CREATE POLICY "public_approved_detections" ON detections
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM reports r
      WHERE r.id = detections.report_id AND r.status = 'approved'
    )
  );

DROP POLICY IF EXISTS "reporters_own_detections" ON detections;
CREATE POLICY "reporters_own_detections" ON detections
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM reports r
      WHERE r.id = detections.report_id AND r.reporter_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "admins_all_detections" ON detections;
CREATE POLICY "admins_all_detections" ON detections
  FOR ALL USING (get_my_role() = 'admin');

-- MAP PINS (public read, admin write)
ALTER TABLE map_pins ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_map_pins" ON map_pins;
CREATE POLICY "public_map_pins" ON map_pins
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "admins_manage_map_pins" ON map_pins;
CREATE POLICY "admins_manage_map_pins" ON map_pins
  FOR ALL USING (get_my_role() = 'admin');

-- ANALYTICS
ALTER TABLE analytics ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users_own_analytics" ON analytics;
CREATE POLICY "users_own_analytics" ON analytics
  FOR SELECT USING (user_id = auth.uid());

DROP POLICY IF EXISTS "admins_all_analytics" ON analytics;
CREATE POLICY "admins_all_analytics" ON analytics
  FOR ALL USING (get_my_role() = 'admin');

-- =============================================================
-- 8. STORAGE BUCKETS
-- =============================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'waste-media',
  'waste-media',
  FALSE,
  104857600,  -- 100 MB
  ARRAY['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm']
) ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES (
  'model-weights',
  'model-weights',
  FALSE,
  1073741824  -- 1 GB
) ON CONFLICT (id) DO NOTHING;

-- Storage RLS: waste-media
DROP POLICY IF EXISTS "reporters_upload_media" ON storage.objects;
CREATE POLICY "reporters_upload_media" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'waste-media' AND auth.uid() IS NOT NULL
  );

DROP POLICY IF EXISTS "authenticated_read_media" ON storage.objects;
CREATE POLICY "authenticated_read_media" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'waste-media' AND auth.uid() IS NOT NULL
  );

DROP POLICY IF EXISTS "owners_delete_media" ON storage.objects;
CREATE POLICY "owners_delete_media" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'waste-media' AND auth.uid()::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "admins_manage_media" ON storage.objects;
CREATE POLICY "admins_manage_media" ON storage.objects
  FOR ALL USING (
    bucket_id = 'waste-media' AND get_my_role() = 'admin'
  );

-- Storage RLS: model-weights (admin only)
DROP POLICY IF EXISTS "admins_only_model_weights" ON storage.objects;
CREATE POLICY "admins_only_model_weights" ON storage.objects
  FOR ALL USING (
    bucket_id = 'model-weights' AND get_my_role() = 'admin'
  );
