# Reels Otomasyonu

Çok hesaplı Instagram Reels üretim ve yayın hattı.

## Yapı
```
apps/worker          pg-boss işleri: yayın, container sorgusu, metrik, token yenileme
packages/core        tipler, durum makinesi, niş YAML şeması
packages/db          Postgres şeması, migration, token şifreleme
packages/publishers  PlatformAdapter + Instagram adaptörü
packages/llm         LLMProvider + Claude (Haiku: eleme/kontrol, Sonnet: senaryo)
packages/analytics   ölçüm sıklığı, fark hesabı, deney puanı
packages/pipeline    senaryo şeması, otomatik kontroller
packages/tts         seslendirme + kelime zamanlı altyazı
packages/video       Remotion şablonları
packages/production  günlük üretim, onay (Telegram veya `npm run onay`), CLI araçları
niches/*.yaml        niş başına ses, ton, format, takvim, kırmızı çizgiler
```

## Kurulum
Gerekenler: Node 22+, Docker Desktop (WSL2).
```bash
cp .env.example .env        # değerleri doldur; TOKEN_ENC_KEY üret
npm install
npm run db:up               # Postgres + pgvector
npm run db:migrate
npm run niches              # niş YAML'larını doğrular ve puanlar
npm run typecheck
npm run worker
```

## Video şablonları (Remotion)
```bash
cd packages/video
npm run studio              # tarayıcıda canlı önizleme
npm run render:geri-sayim   # → renders/geri-sayim.mp4
npm run render:psy-story    # → renders/psy-story-iskender-diyojen.mp4 (Hikâye Anlatımı)
npm run still:psy-story     # → renders/psy-story-kapak.png
```
`psy-story` senaryosu `ScriptSchema` (packages/pipeline) ile aynı JSON'dur; örnek: `packages/video/samples/psy-story-01.json`.

## Senaryo üretimi (konu → senaryo JSON)
```bash
npm run senaryo -- --sahte                              # API'siz, ücretsiz deneme (CI: npm run ci:senaryo)
npm run senaryo -- --konu "Diyojen ve İskender"         # Claude API, ~0,05-0,10 USD (.env'de ANTHROPIC_API_KEY)
cd packages/video && npx remotion render src/index.ts PsyStory ../../renders/x.mp4 --props=../../out/psikoloji/<tarih-video>/senaryo.json
```
Akış: Sonnet taslak yazar → kod süreleri hesaplar ve format kurallarını denetler (sorun varsa 1 kez yeniden dener) →
DOI'ler Crossref'te, diğer bağlantılar açılıyor mu diye kontrol edilir → Haiku kırmızı çizgileri denetler.
Çıktı `out/<niş>/<tarih-video>/` altında: `senaryo.json` + `rapor.json` (durum, kaynak kontrolü, maliyet, çizim tarifleri).

## Seslendirme (TTS + kelime zamanlı altyazı)
Tek seferlik kurulum (ücretsiz, yerel; her şey `.cache/` altına iner):
1. Piper: `piper_windows_amd64.zip` (github.com/rhasspy/piper, sürüm 2023.11.14-2) → `.cache/piper/`
2. Türkçe ses: `tr_TR-dfki-medium.onnx` + `.onnx.json` (huggingface.co/rhasspy/piper-voices) → `.cache/voices/`
3. `npm run tts:kurulum` → whisper.cpp 1.5.5 + "base" modeli

```bash
npm run seslendir -- --senaryo packages/video/samples/psy-story-01.json
cd packages/video && npx remotion render src/index.ts PsyStory <klasör>/video.mp4 --props=<klasör>/sesli.json
```
- Çıktılar niş ve video bazında: `out/<niş>/<tarih-video>/` → `sesli.json`, `ses-raporu.json`, `video.mp4`. Sesler: `packages/video/public/tts/<niş>/<video>/`.
- Sahne süreleri gerçek ses süresine göre yeniden hesaplanır; süre sınırı aşılırsa tüm sahneler aynı tempoyla (en çok ×1,25) yeniden seslendirilir. Kanca 2,5 sn'ye sığdırılır.
- Kelime zamanları whisper.cpp ile çıkarılır ve senaryo metniyle eşleştirilir (altyazı senaryodaki yazımı gösterir).
- Ses seviyesi: konuşma −14 LUFS, müzik ~20 dB altında; video ≈ −15,6 LUFS (§2.1 aralığı −16…−12).
- ⚠️ **Piper Türkçe sesi (dfki) CC BY-NC-SA 4.0: ticari kullanım yok.** Bu sesle üretilen senaryoda `voice.publishable = false`; yalnızca deneme içindir. Yayın için ücretli/ticari lisanslı sağlayıcı eklenecek (`packages/tts/src/providers.ts`).
Remotion lisansı: bireyler ve 3 kişiye kadar şirketler için ücretsiz; büyürsen remotion.dev/license kontrol et.

## Senaryo havuzu (API'siz, Faz 5)
Senaryolar Claude Code oturumunda yazılır: `niches/senaryolar/<niş>/*.json`. Kurallar: `docs/senaryo-yazim-rehberi.md`.
- Kontrol (veritabanı gerekmez): `npm run havuz -- --nis psikoloji --dogrula`
- Ekle: `npm run havuz -- --nis psikoloji --ekle niches/senaryolar/psikoloji` · durum: `--listele`
- Üretim: `npm run uretim -- --nis psikoloji --havuz` (worker için `.env` → `LLM_MODU=havuz`)
- Kaynak kontrolü geri çekilmiş / endişe bildirimli yayınları da reddeder (Crossref `updated-by`).

## Mantık bulmacaları (kodla, Faz 6)
LLM yok: bulmacalar koddan üretilir, çözücü **tek çözümü** doğrular, metinler hazır kalıplardan.
- Formatlar: Geri Sayım (3 sayı dizisi, sayım 4/5/7 sn) ve Kim Yalan Söylüyor (3-4 kişi, tam 1 yalancı). Günlük iş ikisini dönüşümlü kullanır.
- Üretim: `npm run uretim -- --nis mantik-bulmacalari`. Aynı bulmaca iki kez çıkmaz (`puzzle_seen` tablosu).
- Her videonun sesi render sonrası −14 LUFS'e getirilir (tüm formatlar).

## Psikoloji formatları (Faz 7.1)
- Hikâye Anlatımı (`PsyStory`) ve Mit mi Gerçek mi (`PsyMyth`: mit kartı, MİT/GERÇEK damgası, kaynak etiketi). Günlük iş dönüşümlü kullanır.
- Konular: `niches/konular/psikoloji.txt` (40). Havuz: `niches/senaryolar/psikoloji/` (5 hikâye + 5 mit, hepsi DOI'li ve Crossref'te doğrulandı).

## AI çift: Ece & Mert (2D, Faz 7.2)
- Karakterler kodla çizilir (SVG): `packages/video/src/characters`, 6 ifade. Karakter sayfası: `docs/ai-cift-karakterler.png`.
- Format: Mesajlaşma (kendi tasarımımız mesaj ekranı + tepki kareleri). Senaryolar havuzda: `niches/senaryolar/ai-cift/`, konular: `niches/konular/ai-cift.txt`.
- Üretim: `npm run uretim -- --nis ai-cift --havuz`. İki karakter için iki ayrı ses Faz 4'te (şimdilik tek Piper sesi).

## Video adresi (yayın için)

Instagram Login yolunda Instagram videoyu herkese açık bir https adresinden çeker; doğrudan dosya yükleme yok (Meta dokümanı).
- `VIDEO_HOST=tunel` (varsayılan, 0 TL): yayın anında geçici Cloudflare tüneli açılır, Instagram çekince kapanır. Kurulum: `npm run video-adresi:kurulum`.
- `VIDEO_HOST=s3`: Cloudflare R2. Yüklenir, süreli imzalı adres verilir, Instagram çekince silinir.
- Deneme (Instagram'a bir şey göndermez): `npm run video-adresi:dene -- out/<niş>/<klasör>/video.mp4`

## Instagram hesabı bağlama

Adımlar: `docs/hesap-baglama.md`. Kısaca: `npm run hesap -- --nis <niş>` (token gizli sorulur, şifreli saklanır), `npm run hesap -- --listele`. Telegram: `npm run telegram -- --chat-id` ve `--test`.

## AI etiketi ve elle yayın (Faz 3)
- Test: `npm run render:test-yayin` → `npm run test-yayin -- --nis psikoloji` (önce ne yapacağını anlatır) → `--onayliyorum` ile gerçek yayın.
- `AI_ETIKETI_API=acik`: container isteğine `is_ai_generated=true` eklenir, tam otomatik yayın.
- Kapalıyken AI etiketli video yayın saatinde Telegram'a paket olarak gelir (video dosyası + açıklama + kontrol listesi). "Yükledim" → gönderi açıklamanın ilk satırıyla bulunur ve ölçümlere bağlanır. "Ertele" → 1 saat sonra tekrar.

## Güvenlik anahtarları
- `GLOBAL_PUBLISH_KILL_SWITCH=true`: tüm otomatik yayınları durdurur. Yayın hata vermez, `held` (bekletildi) olur ve tek uyarı gider. Anahtar kapanınca worker açılışta bekleyenleri kuyruğa geri alır. Elle yayın paketi bundan etkilenmez (yayını kullanıcı yapar).
- `account.publish_paused`: hesap bazında durdurma.
- `publication.idempotency_key UNIQUE`: aynı yayının iki kez yapılmasını engeller.

## Günlük üretim ve onay (§10.2)
Worker her sabah 07:00'de (niş saat dilimi) üretimi hazır her niş için `gunluk-uretim` işini çalıştırır:
konu → format → senaryo (+ Haiku kırmızı çizgi + kaynak kontrolü) → ses → render → otomatik kontrol → onaya gönder.

```bash
npm run konu -- --nis psikoloji --dosya niches/konular/psikoloji.txt   # konu havuzu (benzer konu elenir)
npm run konu -- --nis psikoloji --listele
npm run uretim -- --nis psikoloji --sahte                               # elle çalıştır (API'siz)
npm run onay -- --bekleyen
npm run onay -- --video <id> --karar onayla | reddet [--not "..."]
```
- **Aynı gün ikinci video yok:** içerik `run_key` (ör. `psikoloji:2026-11-30`) ile tekildir. İş yeniden çalışırsa: ilerlemiş içerik varsa hiçbir şey yapmaz; başarısız/yarım kaldıysa aynı kaydı yeniden dener.
- **Hata:** içerik `failed` olur, Telegram'a (yoksa konsola) uyarı gider, yayın yapılmaz. Otomatik yeniden deneme kapalı (maliyet iki kez harcanmasın).
- **Onay:** `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID` varsa video Telegram'a "Onayla / Reddet" butonlarıyla gelir (yalnızca o sohbetten gelen tıklama kabul edilir). Yoksa `npm run onay`.
- **Yayın planı:** onaydan sonra yalnızca şu koşullarla sıradaki boş saate planlanır: kontrollerin hepsi geçti, ses lisansı yayına uygun, nişe bağlı hesap var, hesap durdurulmamış. Aksi hâlde onay kaydedilir, sebep yazılır. Yayın işi ayrıca `GLOBAL_PUBLISH_KILL_SWITCH`'e uyar.
- **Senaryo modeli:** `.env` → `LLM_MODU=sahte` API'siz örnek senaryo; boşsa Claude (anahtar gerekir). İkisi de yoksa iş başlamaz ve uyarı gönderir.
- Benzerlik şimdilik kelime/harf örtüşmesiyle ölçülür (eşik 0,85); embedding servisi bağlanınca değişecek.
