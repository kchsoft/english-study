ALTER TABLE expressions ADD COLUMN created_at timestamptz;
-- The original creation time was not stored. Use the last edit time for old rows.
UPDATE expressions SET created_at = updated_at;
ALTER TABLE expressions ALTER COLUMN created_at SET DEFAULT now();
ALTER TABLE expressions ALTER COLUMN created_at SET NOT NULL;
CREATE INDEX expressions_created_at_idx ON expressions (created_at DESC);
