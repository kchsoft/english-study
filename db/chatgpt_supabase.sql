-- Optional Supabase bridge. Run as postgres after npm run migrate.
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
CREATE OR REPLACE FUNCTION phrasebook_private.submit_card(card jsonb)
RETURNS bigint LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  ticket text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
BEGIN
  DELETE FROM phrasebook_private.card_tickets WHERE expires_at <= now();
  INSERT INTO phrasebook_private.card_tickets(digest,payload)
    VALUES (sha256(convert_to(ticket,'UTF8')),card);
  RETURN net.http_post(
    url := 'https://english-study3.vercel.app/api/chatgpt/conversations',
    headers := jsonb_build_object('Authorization','Bearer ' || ticket,'Content-Type','application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
END;
$$;
REVOKE ALL ON FUNCTION phrasebook_private.submit_card(jsonb) FROM PUBLIC, anon, authenticated;

-- Dedicated project. Only privileged roles should access the outbound queue.
REVOKE ALL ON SCHEMA net FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA net FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA net FROM PUBLIC, anon, authenticated;
