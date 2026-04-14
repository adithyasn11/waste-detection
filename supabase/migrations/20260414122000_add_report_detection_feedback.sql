-- =============================================================
-- Simple report-level detection feedback (1-5 stars + text)
-- =============================================================

ALTER TABLE reports
  ADD COLUMN IF NOT EXISTS detection_rating SMALLINT;

ALTER TABLE reports
  ADD COLUMN IF NOT EXISTS detection_feedback TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reports_detection_rating_range'
  ) THEN
    ALTER TABLE reports
    ADD CONSTRAINT reports_detection_rating_range
    CHECK (detection_rating IS NULL OR detection_rating BETWEEN 1 AND 5);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_reports_detection_rating
  ON reports(detection_rating);
