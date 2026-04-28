-- Add unique constraint on map_pins.report_id required for upsert ON CONFLICT
ALTER TABLE map_pins ADD CONSTRAINT map_pins_report_id_key UNIQUE (report_id);
