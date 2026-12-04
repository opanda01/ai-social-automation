-- Yol haritası Faz 6: kodla üretilen bulmacaların tekrarını engellemek için kimlikleri.
CREATE TABLE puzzle_seen (
  niche_id   uuid NOT NULL REFERENCES niche(id),
  hash       text NOT NULL,                 -- ör. "seq:3,7,11,15,19>23", "liar:3:yapti1|ben-degil|durust0"
  content_id uuid REFERENCES content(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (niche_id, hash)
);
