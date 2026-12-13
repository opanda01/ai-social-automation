-- Çalışma zamanı ayarları (ör. kill switch). .env'e dokunmadan, worker yeniden başlamadan değişebilir.
CREATE TABLE IF NOT EXISTS app_setting (
  key        text PRIMARY KEY,
  value      text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
