-- =============================================================
-- Feedback table for detection/report quality review
-- =============================================================

CREATE TABLE IF NOT EXISTS feedback (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id        UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  detection_id     UUID REFERENCES detections(id) ON DELETE SET NULL,
  user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  is_correct       BOOLEAN NOT NULL,
  corrected_label  TEXT,
  comment          TEXT,
  admin_reviewed   BOOLEAN NOT NULL DEFAULT FALSE,
  mark_for_retrain BOOLEAN NOT NULL DEFAULT FALSE,
  reviewed_by      UUID REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at      TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Backfill / compatibility for environments that already have a partial table
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS report_id UUID REFERENCES reports(id) ON DELETE CASCADE;
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS detection_id UUID REFERENCES detections(id) ON DELETE SET NULL;
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS is_correct BOOLEAN;
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS corrected_label TEXT;
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS comment TEXT;
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS admin_reviewed BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS mark_for_retrain BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE feedback ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE feedback SET is_correct = FALSE WHERE is_correct IS NULL;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM feedback WHERE is_correct IS NULL) THEN
    ALTER TABLE feedback ALTER COLUMN is_correct SET NOT NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM feedback WHERE report_id IS NULL) THEN
    ALTER TABLE feedback ALTER COLUMN report_id SET NOT NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM feedback WHERE user_id IS NULL) THEN
    ALTER TABLE feedback ALTER COLUMN user_id SET NOT NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'feedback_incorrect_requires_label'
  ) THEN
    ALTER TABLE feedback
    ADD CONSTRAINT feedback_incorrect_requires_label
    CHECK (is_correct OR corrected_label IS NOT NULL);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_feedback_report_id ON feedback(report_id);
CREATE INDEX IF NOT EXISTS idx_feedback_detection_id ON feedback(detection_id);
CREATE INDEX IF NOT EXISTS idx_feedback_user_id ON feedback(user_id);
CREATE INDEX IF NOT EXISTS idx_feedback_admin_reviewed ON feedback(admin_reviewed);
CREATE INDEX IF NOT EXISTS idx_feedback_created_at ON feedback(created_at DESC);

-- One feedback per user per detection; and one report-level feedback when detection_id is NULL
CREATE UNIQUE INDEX IF NOT EXISTS uq_feedback_user_detection
  ON feedback(user_id, detection_id)
  WHERE detection_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_feedback_user_report_level
  ON feedback(user_id, report_id)
  WHERE detection_id IS NULL;

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_feedback_updated_at ON feedback;
CREATE TRIGGER set_feedback_updated_at
BEFORE UPDATE ON feedback
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
