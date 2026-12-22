CREATE SCHEMA IF NOT EXISTS phrasebook_private;
CREATE TABLE phrasebook_private.mcp_grants (
  code_hash text UNIQUE,
  challenge text NOT NULL,
  access_hash text UNIQUE,
  refresh_hash text UNIQUE,
  access_until timestamptz,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '5 minutes'
);
REVOKE ALL ON phrasebook_private.mcp_grants FROM PUBLIC;
