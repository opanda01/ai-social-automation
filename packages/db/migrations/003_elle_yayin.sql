-- Yol haritası Faz 3: elle yayın akışı ve kill switch'te bekletme.
-- publication.status yeni değerler:
--   manual_pending : video Telegram'a "yüklemeye hazır" paketi olarak gönderildi, kullanıcı yükleyecek
--   held           : GLOBAL_PUBLISH_KILL_SWITCH açıkken bekletildi (anahtar kapanınca worker yeniden kuyruğa alır)
ALTER TABLE publication ADD COLUMN manual_sent_at timestamptz;   -- paketin gönderildiği an (eşleştirme bundan sonrasına bakar)
ALTER TABLE publication ADD COLUMN manual_mode boolean NOT NULL DEFAULT false;
CREATE INDEX publication_status_idx ON publication (status);
