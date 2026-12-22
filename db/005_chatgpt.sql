CREATE SCHEMA phrasebook_private;
REVOKE ALL ON SCHEMA phrasebook_private FROM PUBLIC;
CREATE TABLE phrasebook_private.card_tickets (
  digest bytea PRIMARY KEY,
  payload jsonb NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '2 minutes'
);
REVOKE ALL ON phrasebook_private.card_tickets FROM PUBLIC;
