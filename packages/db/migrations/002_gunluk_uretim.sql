-- Günlük üretim (docs/video-tasarim-plani.md §10.2) için eklemeler.

-- Aynı niş + gün için tek içerik: iş yeniden çalışırsa yeni video üretmez, var olanı kullanır.
ALTER TABLE content ADD COLUMN run_key text UNIQUE;          -- ör. "psikoloji:2026-11-30"
ALTER TABLE content ADD COLUMN error text;                   -- failed durumunda son hata

-- Onay akışı (Telegram ya da komut satırı)
ALTER TABLE variant ADD COLUMN rejected_at timestamptz;
ALTER TABLE variant ADD COLUMN review_note text;
ALTER TABLE variant ADD COLUMN review_message_id bigint;     -- Telegram mesajı (butonları kaldırmak için)
ALTER TABLE variant ADD COLUMN local_path text;              -- yerel video dosyası (depolama bağlanana kadar)

ALTER TABLE idea ADD COLUMN used_at timestamptz;
CREATE UNIQUE INDEX idea_niche_title_uq ON idea (niche_id, lower(title));

-- Küçük durum bilgileri (ör. Telegram getUpdates offset'i)
CREATE TABLE kv (
  key        text PRIMARY KEY,
  value      jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
