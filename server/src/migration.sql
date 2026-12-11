ALTER TABLE assets ADD COLUMN IF NOT EXISTS qr_identifier VARCHAR(64);
UPDATE assets SET qr_identifier = md5(random()::text || clock_timestamp()::text || id::text)
WHERE qr_identifier IS NULL;
ALTER TABLE assets ALTER COLUMN qr_identifier SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'assets_qr_identifier_key' AND conrelid = 'assets'::regclass
  ) THEN
    ALTER TABLE assets ADD CONSTRAINT assets_qr_identifier_key UNIQUE (qr_identifier);
  END IF;
END $$;

ALTER TABLE asset_transfers ADD COLUMN IF NOT EXISTS from_user_id INT REFERENCES users(id);
ALTER TABLE asset_transfers ADD COLUMN IF NOT EXISTS to_user_id INT REFERENCES users(id);
ALTER TABLE asset_transfers ADD COLUMN IF NOT EXISTS action VARCHAR(20);
UPDATE asset_transfers SET action = 'transferred' WHERE action IS NULL;
ALTER TABLE asset_transfers ALTER COLUMN action SET NOT NULL;
ALTER TABLE asset_transfers ALTER COLUMN action SET DEFAULT 'transferred';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'asset_transfers_action_check' AND conrelid = 'asset_transfers'::regclass
  ) THEN
    ALTER TABLE asset_transfers ADD CONSTRAINT asset_transfers_action_check
      CHECK (action IN ('allotted', 'transferred', 'returned'));
  END IF;
END $$;

CREATE SEQUENCE IF NOT EXISTS asset_code_seq;
SELECT setval('asset_code_seq', GREATEST((SELECT COALESCE(max(id), 0) FROM assets), 1), true);
CREATE INDEX IF NOT EXISTS idx_assets_search ON assets USING gin (
  to_tsvector('simple', asset_code || ' ' || name || ' ' || category || ' ' || room)
);
CREATE INDEX IF NOT EXISTS idx_transfers_asset ON asset_transfers(asset_id, created_at DESC);

CREATE OR REPLACE FUNCTION prevent_transfer_history_changes()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Asset transfer history is immutable';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS asset_transfers_immutable ON asset_transfers;
CREATE TRIGGER asset_transfers_immutable
BEFORE UPDATE OR DELETE ON asset_transfers
FOR EACH ROW EXECUTE FUNCTION prevent_transfer_history_changes();
