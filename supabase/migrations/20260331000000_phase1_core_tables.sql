-- Enable PostGIS extension for spatial data calculations
CREATE EXTENSION IF NOT EXISTS postgis;

-- ==============================================
-- 1. USERS TABLE
-- ==============================================
CREATE TABLE IF NOT EXISTS users (
  id               UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  email            VARCHAR(255)  UNIQUE NOT NULL,
  full_name        VARCHAR(255),
  display_name     VARCHAR(100),
  avatar_url       VARCHAR(512),
  role             VARCHAR(20)   NOT NULL DEFAULT 'user'
                                 CHECK (role IN ('admin', 'reporter', 'user')),
  is_suspended     BOOLEAN       NOT NULL DEFAULT FALSE,
  default_lat      DOUBLE PRECISION,            -- for User map center preference
  default_lng      DOUBLE PRECISION,
  notify_hotspots  BOOLEAN       NOT NULL DEFAULT TRUE,  -- opt-in hotspot alerts
  created_at       TIMESTAMPTZ   NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ   NOT NULL DEFAULT now(),
  last_seen_at     TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- ==============================================
-- 2. REPORTS TABLE
-- ==============================================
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

-- ==============================================
-- 3. DETECTIONS TABLE
-- ==============================================
CREATE TABLE IF NOT EXISTS detections (
  id            UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id     UUID          NOT NULL REFERENCES reports(id) ON DELETE CASCADE,

  class_name    VARCHAR(100)  NOT NULL,  -- 'general_waste', 'plastic_bag', 'plastic_bottle'
  confidence    FLOAT         NOT NULL,  -- 0.0 – 1.0

  -- Bounding box (normalized 0-1)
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


-- ==============================================
-- 4. MAP_PINS TABLE
-- ==============================================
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

-- ==============================================
-- 5. ANALYTICS TABLE
-- ==============================================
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

-- ==============================================
-- 6. TRIGGERS & FUNCTIONS
-- ==============================================

-- Trigger 1: Auto-create analytics row on user registration
CREATE OR REPLACE FUNCTION create_user_analytics()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO analytics(user_id) VALUES (NEW.id);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS after_user_insert ON users;
CREATE TRIGGER after_user_insert
AFTER INSERT ON users
FOR EACH ROW EXECUTE FUNCTION create_user_analytics();

-- Trigger 2: Auto-create map pin when report is approved
CREATE OR REPLACE FUNCTION create_map_pin_on_approve()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'approved' AND OLD.status != 'approved' THEN
    INSERT INTO map_pins (
      report_id, latitude, longitude, location,
      severity, primary_class, total_objects, thumbnail_url, address
    ) VALUES (
      NEW.id, NEW.latitude, NEW.longitude,
      ST_SetSRID(ST_MakePoint(NEW.longitude, NEW.latitude), 4326),
      NEW.severity, NEW.primary_class, NEW.total_objects,
      NEW.thumbnail_url, NEW.address
    )
    ON CONFLICT (report_id) DO UPDATE SET severity = EXCLUDED.severity;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS after_report_approve ON reports;
CREATE TRIGGER after_report_approve
AFTER UPDATE OF status ON reports
FOR EACH ROW EXECUTE FUNCTION create_map_pin_on_approve();

-- Trigger 3: Auto-update reporter analytics on report status change
CREATE OR REPLACE FUNCTION update_reporter_analytics()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'approved' AND OLD.status != 'approved' THEN
    UPDATE analytics SET
      total_reports = total_reports + 1,
      approved_reports = approved_reports + 1,
      total_objects_found = total_objects_found + NEW.total_objects,
      updated_at = now()
    WHERE user_id = NEW.reporter_id;
  ELSIF NEW.status = 'rejected' AND OLD.status != 'rejected' THEN
    UPDATE analytics SET
      total_reports = total_reports + 1,
      rejected_reports = rejected_reports + 1,
      updated_at = now()
    WHERE user_id = NEW.reporter_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS after_report_review ON reports;
CREATE TRIGGER after_report_review
AFTER UPDATE OF status ON reports
FOR EACH ROW EXECUTE FUNCTION update_reporter_analytics();


-- ==============================================
-- 7. ROW LEVEL SECURITY (RLS)
-- ==============================================

-- USERS
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users_own_row" ON users;
CREATE POLICY "users_own_row" ON users
  FOR ALL USING (auth.uid() = id);

DROP POLICY IF EXISTS "admins_all_users" ON users;
CREATE POLICY "admins_all_users" ON users
  FOR ALL USING (
    (SELECT role FROM users WHERE id = auth.uid()) = 'admin'
  );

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
  FOR ALL USING (
    (SELECT role FROM users WHERE id = auth.uid()) = 'admin'
  );

-- MAP PINS
ALTER TABLE map_pins ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_map_pins" ON map_pins;
CREATE POLICY "public_map_pins" ON map_pins
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "admins_manage_map_pins" ON map_pins;
CREATE POLICY "admins_manage_map_pins" ON map_pins
  FOR ALL USING (
    (SELECT role FROM users WHERE id = auth.uid()) = 'admin'
  );

-- ANALYTICS
ALTER TABLE analytics ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users_own_analytics" ON analytics;
CREATE POLICY "users_own_analytics" ON analytics
  FOR SELECT USING (user_id = auth.uid());

DROP POLICY IF EXISTS "admins_all_analytics" ON analytics;
CREATE POLICY "admins_all_analytics" ON analytics
  FOR ALL USING (
    (SELECT role FROM users WHERE id = auth.uid()) = 'admin'
  );

-- ==============================================
-- 8. INITIAL SEED / SETUP (STORAGE BUCKETS)
-- ==============================================
-- Note: Supabase storage buckets are often managed in the dashboard or via seed data.
-- Adding typical SQL approach for reference:
-- INSERT INTO storage.buckets (id, name, public) VALUES ('waste-media', 'waste-media', FALSE) ON CONFLICT (id) DO NOTHING;
-- INSERT INTO storage.buckets (id, name, public) VALUES ('model-weights', 'model-weights', FALSE) ON CONFLICT (id) DO NOTHING;
