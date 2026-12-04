-- Plan "Veri modeli" bölümünün birebir karşılığı.
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE content_state AS ENUM (
  'draft','rendered','checked','approved','scheduled','published','measured','rejected','failed'
);

CREATE TABLE niche (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug         text UNIQUE NOT NULL,          -- niches/<slug>.yaml
  name         text NOT NULL,
  language     text NOT NULL CHECK (language IN ('tr','en')),
  voice        jsonb NOT NULL DEFAULT '{}',
  brand_rules  jsonb NOT NULL DEFAULT '{}',
  status       text NOT NULL DEFAULT 'candidate',
  monthly_budget_usd numeric(10,2),
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE account (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  niche_id         uuid NOT NULL REFERENCES niche(id),
  platform         text NOT NULL DEFAULT 'instagram',
  platform_user_id text NOT NULL,
  handle           text NOT NULL,
  token_enc        bytea NOT NULL,             -- AES-256-GCM, anahtar: TOKEN_ENC_KEY
  token_expires_at timestamptz NOT NULL,
  timezone         text NOT NULL DEFAULT 'Europe/Istanbul',
  publish_paused   boolean NOT NULL DEFAULT false,   -- hesap bazında durdurma anahtarı
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (platform, platform_user_id),
  UNIQUE (niche_id, platform)                  -- her nişte platform başına 1 hesap
);

CREATE TABLE idea (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  niche_id   uuid NOT NULL REFERENCES niche(id),
  title      text NOT NULL,
  source     text,                             -- 'llm' | 'comment' | 'manual' | 'derivative'
  embedding  vector(1024),
  status     text NOT NULL DEFAULT 'new',      -- new | rejected_similar | selected | used
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idea_embedding_idx ON idea USING hnsw (embedding vector_cosine_ops);

CREATE TABLE content (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idea_id           uuid NOT NULL REFERENCES idea(id),
  parent_content_id uuid REFERENCES content(id),     -- türev içerik bağı
  generation        int  NOT NULL DEFAULT 0,          -- kuşak
  format_id         text NOT NULL,                    -- niche yaml formats[].id
  hook_type         text,
  prompt_version    text NOT NULL,
  script            jsonb NOT NULL,                   -- sahneler + kaynaklar
  state             content_state NOT NULL DEFAULT 'draft',
  cost_usd          numeric(10,4) NOT NULL DEFAULT 0,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE variant (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id    uuid NOT NULL REFERENCES content(id),
  platform      text NOT NULL DEFAULT 'instagram',
  video_key     text NOT NULL,                  -- S3 nesne anahtarı
  caption       text NOT NULL,
  duration_sec  numeric(6,2) NOT NULL,
  width         int NOT NULL,
  height        int NOT NULL,
  cost_usd      numeric(10,4) NOT NULL DEFAULT 0,
  ai_label      boolean NOT NULL DEFAULT false,
  checks        jsonb NOT NULL DEFAULT '{}',    -- otomatik kontrol sonuçları
  approved_by   text,
  approved_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE publication (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id       uuid NOT NULL REFERENCES variant(id),
  account_id       uuid NOT NULL REFERENCES account(id),
  scheduled_at     timestamptz NOT NULL,
  published_at     timestamptz,
  container_id     text,
  platform_post_id text,
  is_trial         boolean NOT NULL DEFAULT false,
  status           text NOT NULL DEFAULT 'scheduled', -- scheduled|processing|published|failed|expired
  error            text,
  idempotency_key  text NOT NULL UNIQUE,              -- aynı anahtarla ikinci yayın yok
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE metric_snapshot (
  id             bigserial PRIMARY KEY,
  publication_id uuid NOT NULL REFERENCES publication(id),
  measured_at    timestamptz NOT NULL DEFAULT now(),
  metric         text NOT NULL,
  value          numeric,                   -- NULL = veri yok (sıfır DEĞİL)
  raw            jsonb NOT NULL
);
CREATE INDEX metric_snapshot_pub_idx ON metric_snapshot (publication_id, metric, measured_at);

CREATE TABLE account_snapshot (
  id                 bigserial PRIMARY KEY,
  account_id         uuid NOT NULL REFERENCES account(id),
  day                date NOT NULL,
  reach              numeric,
  reach_followers    numeric,
  reach_non_followers numeric,
  follows            numeric,
  unfollows          numeric,
  online_followers   jsonb,                 -- saat → kişi
  raw                jsonb NOT NULL,
  UNIQUE (account_id, day)
);

CREATE TABLE repost_decision (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id     uuid NOT NULL REFERENCES content(id),
  rule           text NOT NULL,
  decision       text NOT NULL,             -- proposed | accepted | rejected
  new_content_id uuid REFERENCES content(id),
  decided_at     timestamptz NOT NULL DEFAULT now()
);

-- Maliyet takibi (niş başına bütçe sınırı)
CREATE TABLE cost_event (
  id         bigserial PRIMARY KEY,
  niche_id   uuid NOT NULL REFERENCES niche(id),
  content_id uuid REFERENCES content(id),
  kind       text NOT NULL,                 -- llm | tts | ai_video | render | storage
  usd        numeric(10,4) NOT NULL,
  meta       jsonb NOT NULL DEFAULT '{}',
  at         timestamptz NOT NULL DEFAULT now()
);
