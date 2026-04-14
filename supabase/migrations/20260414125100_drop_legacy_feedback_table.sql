-- =============================================================
-- Remove legacy detection-level feedback system
-- Replaced by report-level detection_rating/detection_feedback on reports.
-- =============================================================

DROP TABLE IF EXISTS feedback CASCADE;
