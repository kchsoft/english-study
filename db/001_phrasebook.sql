CREATE TABLE expressions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('단어','숙어','문장')),
  term text NOT NULL CHECK (length(trim(term)) > 0),
  meaning text NOT NULL CHECK (length(trim(meaning)) > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE examples (
  expression_id uuid NOT NULL REFERENCES expressions ON DELETE CASCADE,
  position integer NOT NULL,
  english text NOT NULL CHECK (length(trim(english)) > 0),
  situation text NOT NULL DEFAULT '',
  PRIMARY KEY (expression_id, position)
);
