-- Yol haritası Faz 5: senaryo havuzu (LLM_MODU=havuz).
-- Havuzdaki senaryo, konusuyla birlikte idea satırında durur: script doluysa günlük iş LLM çağırmadan bunu kullanır.
ALTER TABLE idea ADD COLUMN script jsonb;          -- ScriptSchema uyumlu, doğrulanmış senaryo
ALTER TABLE idea ADD COLUMN script_note jsonb;     -- yazım sırasındaki kırmızı çizgi kontrolü notu ("kontrol")
ALTER TABLE idea ADD COLUMN script_file text;      -- niches/senaryolar/<niş>/<dosya>.json
CREATE INDEX idea_pool_idx ON idea (niche_id) WHERE status = 'new' AND script IS NOT NULL;
