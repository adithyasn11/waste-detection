-- =============================================================
-- Duplicate report pairs table
-- Stores admin-reviewable near-duplicate report candidates.
-- =============================================================

CREATE TABLE IF NOT EXISTS duplicate_pairs (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_a_id      UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  report_b_id      UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  similarity_score DOUBLE PRECISION NOT NULL CHECK (similarity_score >= 0 AND similarity_score <= 1),
  distance_meters  DOUBLE PRECISION,
  status           TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'dismissed')),
  reviewed_by      UUID REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at      TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT duplicate_pairs_not_self CHECK (report_a_id <> report_b_id)
);

-- Prevent storing A/B and B/A as two separate records
CREATE UNIQUE INDEX IF NOT EXISTS uq_duplicate_pairs_report_pair_ordered
  ON duplicate_pairs (LEAST(report_a_id, report_b_id), GREATEST(report_a_id, report_b_id));

CREATE INDEX IF NOT EXISTS idx_duplicate_pairs_status ON duplicate_pairs(status);
CREATE INDEX IF NOT EXISTS idx_duplicate_pairs_similarity ON duplicate_pairs(similarity_score DESC);
CREATE INDEX IF NOT EXISTS idx_duplicate_pairs_created_at ON duplicate_pairs(created_at DESC);

CREATE OR REPLACE FUNCTION update_duplicate_pairs_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_duplicate_pairs_updated_at ON duplicate_pairs;
CREATE TRIGGER set_duplicate_pairs_updated_at
BEFORE UPDATE ON duplicate_pairs
FOR EACH ROW EXECUTE FUNCTION update_duplicate_pairs_updated_at();
