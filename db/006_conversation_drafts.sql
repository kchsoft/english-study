ALTER TABLE public.conversation_cards
  DROP CONSTRAINT conversation_cards_phrases_check,
  ADD CONSTRAINT conversation_cards_phrases_check
  CHECK (jsonb_typeof(phrases) = 'array' AND jsonb_array_length(phrases) BETWEEN 0 AND 5);
