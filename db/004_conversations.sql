CREATE TABLE public.conversation_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  korean text NOT NULL,
  english text NOT NULL,
  phrases jsonb NOT NULL CHECK (jsonb_typeof(phrases) = 'array' AND jsonb_array_length(phrases) BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.conversation_cards ENABLE ROW LEVEL SECURITY;
