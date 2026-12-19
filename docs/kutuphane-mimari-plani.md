# Kütüphane mimari planı (taslak, 9 Aralık 2026)

Kaynak: bu repo + eski özel repo `instagram-otomasyon` (okundu, kopyalanmadı) + `~/chatterbox` (yerel Chatterbox kurulumu).
Bu belge `yol-haritasi-kolay-baslatma.md` Aşama 2'nin yerini alır ve onu genişletir. **Kodda değişiklik yok.**

## 1. Durum: eski repoda olup burada olmayanlar

Eski repo ürün olarak çok ilerde; yeni repo ise paketleme ve açık kaynak hazırlığında ilerde. İkisini birleştireceğiz.

| Yetenek | Eski repo | Bu repo | Kütüphanede |
|---|---|---|---|
| Klon ses (Chatterbox, yerel GPU) | var: üret → whisper ile en anlaşılırı seç | yok | **evet** (sağlayıcı eklentisi) |
| Karakter başına farklı ses (klon + diğer) | `KarisikSaglayici` | yok | **evet**, genel "ses yönlendirici" |
| Google TTS + aylık karakter sayacı | tam | sadece `notYet` | **evet** |
| ElevenLabs + aylık sınır | tam | sadece `notYet` | **hayır** (karar: 9 Aralık) |
| Görsel üretimi (Gemini, arka plan kütüphanesi, aylık tavan) | `arkaplan.ts` | yok | **evet**, yeni `ImageProvider` |
| Aylık bütçe tavanı, %80 uyarısı | `butce.ts` (DB'ye bağlı) | yok | **evet**, DB'siz |
| Acil durdurma (kill switch) | `killswitch.ts` | yok | **evet** (yayın eklentisi olursa şart) |
| Klip montajı (hazır mp4'lerden video) | `klip.ts`, `klip-daily.ts` | yok | evet, sonra |
| Ek formatlar: adım-adım, beklenti-gerçek, yarışma (damga / doğru-yanlış), küp sayma, klip montaj | var | yok | evet, format olarak |
| Blender 3D sahne | var | yok | **hayır** (ağır, kurulumu zor); isteğe bağlı eklenti |
| Seri bölümü sırası, benzerlik kontrolü | `series.ts`, `similarity.ts` (saf fonksiyon) | yok | evet (saf, kolay) |
| Bütçe/yayın durumu, yedek, token şifreleme, Telegram onayı | var | kısmen | otomasyon uygulamasında kalır, kütüphanede **değil** |
| Hazır şablon + kayıt listeleri, sihirbaz, SDK, İngilizce, CI, lisans | yok | var | korunur |

Eski repodan **alınmayacaklar** (özel/kişisel): `niches/` (konular, senaryolar, promptlar), `docs/raporlar`, plan PDF'leri,
`assets/profil`, hesap/Telegram bilgileri, `.claude/skills/kendi-sesim`, referans ses dosyası (`ses.wav`), `C:/Users/aslan/...`
gibi sabit yollar (`chatterbox.ts` içinde var), yayın izni notları. Yalnızca **desen ve kod yapısı** alınır, sıfırdan temiz yazılır.

## 2. Mimari: portlar ve adaptörler

Çekirdek hiçbir sağlayıcıyı tanımaz. Her dış bağımlılık küçük bir arayüzdür (port); gerçekleri adaptördür.

```
                         createStudio({ ... })          <- tek giriş, global durum yok
                                 |
   +---------+----------+--------+---------+-----------+-----------+
   Script    Voice      Image    Render    Budget      Store       Publish
   (LLM)     (TTS)      (yeni)   (video)   (yeni)      (yeni)      (sonra)
   claude    piper      gemini   remotion  dosya       bellek      instagram
   openai*   google     imagen   klip      PGlite      dosya       ...
   fake      http       pexels*  blender?  postgres    PGlite
   havuz     chatterbox yerel               (app)      postgres
   explainer http/own   klasör
```

Ortak kurallar (eski repodan çıkan en değerli dersler):
1. **Önce kota/tavan, sonra çağrı; çağrıdan sonra kayıt.** Ücretli her çağrı `UsageLedger` üzerinden geçer (bkz. §5).
2. **Her sağlayıcı `license` ve `publishable` bildirir.** Yayınlanamayan sesle/görselle üretilen video `publishable:false` döner (bugün SDK'da var, genelleşir).
3. **Üretim durmaz, bozulur:** klon ses/görsel yoksa yedek sağlayıcıya düş, `warnings` döndür (eski `klonluSaglayici` böyle).
4. **Anahtarlar yalnızca env veya `createStudio` parametresi;** URL'ye yazılmaz, hata mesajlarında maskelenir (eski `GoogleProvider` böyle).
5. **Yollar kullanıcının klasörüne** (`workDir`, `cacheDir`), paketin içine değil. Bugünkü `ROOT` ve `VIDEO_PUBLIC` bağımlılığı kalkar.

### Genel API (küçük ve sabit)

```ts
import { createStudio } from 'social-inter-box';
import { chatterbox } from 'social-inter-box/voice/chatterbox';
import { geminiImages } from 'social-inter-box/image/google';

const studio = createStudio({
  workDir: './out',
  voice:  chatterbox({ reference: './benim-sesim.wav', fallback: 'piper' }),
  images: geminiImages({ apiKey: process.env.GOOGLE_API_KEY, monthlyCap: 30 }),
  budget: { monthlyUsd: 5, warnAt: 0.8 },
});

const video = await studio.createVideo({ format: 'mit-mi-gercek-mi', script, out: 'video.mp4' });
// video.path, video.publishable, video.warnings, video.costUsd
```

Eski tekil `createVideo` ve `registerVoice` çalışmaya devam eder (sarmalayıcı). Yeni: `registerImages`, `registerLLM`, `registerFormat`.

## 3. Paket düzeni

Mevcut yol haritasındaki karar korunur: **tek npm paketi**, alt yollarla ayrılmış; ağır/isteğe bağlı bağımlılıklar `peerDependenciesMeta.optional`.
Gerekçe: kullanıcı tek `npm install` ister; ayrı paketler sürüm uyumsuzluğu yaratır. İç klasör düzeni ileride paketlere bölünmeye hazır kalır.

| Alt yol | İçerik | Ağır bağımlılık |
|---|---|---|
| `social-inter-box` | `createStudio`, `createVideo`, tipler, hatalar | remotion |
| `social-inter-box/voice/*` | `piper`, `google`, `http`, `own-voice`, `chatterbox` | yok (chatterbox: Python, kullanıcı kurar) |
| `social-inter-box/image/*` | `google` (Gemini/Imagen), `pexels`, `openverse`, `folder` | yok |
| `social-inter-box/llm/*` | `claude`, `openai-compatible`, `gemini` (OpenAI uyumlu uç), `fake` | `@anthropic-ai/sdk` isteğe bağlı |
| `social-inter-box/formats/*` | mevcut 6 + eskiden gelenler | |
| `social-inter-box/budget` | `UsageLedger`, `Budget`, saf yardımcılar | yok |
| `social-inter-box/store/*` | `memory`, `file`, `pglite` | `@electric-sql/pglite` isteğe bağlı |
| `social-inter-box/publish/*` (v0.2+) | `instagram`, kill switch | yok |
| `social-inter-box/cli` | `npx social-inter-box init / doctor / voice setup` | |

Otomasyon uygulaması (`apps/worker`, Telegram, Docker, Postgres) **kütüphanenin dışında** kalır ve kütüphaneyi kullanır.
Eski repodaki "production paketini böl" planı (`faz-e`) burada gerekmez: kütüphane sınırı zaten bunu zorlar.

## 4. Chatterbox (klon ses)

Eski yöntem: her video için `execFileSync(python, chatterbox-toplu.py)`; model her seferinde yeniden yükleniyor, yol sabit, Windows'a özel.
Yeni tasarım:

1. **Kalıcı Python yan süreci:** `social-inter-box voice setup chatterbox` bir `venv` kurar (kullanıcının klasörüne), `chatterbox-tts` yükler.
   Kütüphane yan süreci bir kez başlatır, modeli bir kez yükler, JSON-satır protokolüyle iş gönderir (stdin/stdout veya `127.0.0.1` HTTP). Video başına 30-60 sn yükleme kalkar.
2. **Ayar, yol değil:** `CHATTERBOX_PYTHON`, `CHATTERBOX_REFERENCE` (referans ses), `device: 'auto' | 'cuda' | 'mps' | 'cpu'`. `~/chatterbox` ya da `C:/Users/...` kodda geçmez.
3. **Model:** `ChatterboxMultilingualTTS` (`t3_model="v3"`, `language_id` niş dilinden), Türkçe ve İngilizce. Yerel klasördeki Turbo/Nano örnekleri ileride ayrı `model:` seçeneği olur.
4. **En iyi-N seçimi genel dekoratör olur:** `bestOfN(provider, { n: 3, judge: whisper })` her sağlayıcıya sarılabilir (eski kod yalnızca klona bağlıydı). Yöntem aynı: Whisper ile en çok kelimesi eşleşen, eşitse süresi ortancaya yakın olan seçilir.
5. **Ses yönlendirici:** `voiceRouter({ default: google, cast: { ece: chatterbox, mert: 'tr-TR-Wavenet-C' } })`. Eski `KarisikSaglayici` genelleştirilir.
6. **Taban ses ayarı:** Kütüphane ses seviyesini zaten `normalizeVideoLoudness` ile eşitliyor; klon ses patlaması için eski betikteki tepe sınırı (`0.9 / max`) yan sürece taşınır.
7. **Lisans/etik:** Chatterbox açık kaynak (MIT) ve çıktıyı damgalar (Perth filigranı). Kütüphane **kullanıcının kendi sesi** dışında referans kullanmayı belgede açıkça yasaklar ve `publishable` kararını kullanıcıya bırakır (eski repo da kullanıcı kararı olarak işaretliyordu). Referans ses dosyası pakete ve repoya **hiç girmez** (`.gitignore` + paket `files` listesi).
8. **GPU yoksa:** `doctor` bunu söyler; CPU'da çok yavaş, varsayılan olarak Piper/Google'a düşer.

## 5. Bütçe ve kota (DB'siz)

Eski `butce.ts` `cost_event` tablosuna bağlıydı; Google ve ElevenLabs için ayrı dosya sayaçları da vardı (ElevenLabs kütüphaneye alınmıyor). Üçü tek porta iner:

```ts
interface UsageLedger {
  used(scope: string, period: 'month'): Promise<{ usd: number; units: number }>;
  record(e: { scope: string; provider: string; usd: number; units: number; unit: 'chars' | 'images' | 'tokens' }): Promise<void>;
}
```
- Varsayılan gerçek: `.cache/social-inter-box/usage.json` (atomik yaz, bozuksa **dur ve haber ver**; eski kodun doğru kararı).
- Otomasyon uygulaması aynı arayüzü Postgres ile verir.
- Her sağlayıcı kendi birimini bildirir: TTS karakter, görsel adet, LLM token. `budget.monthlyUsd` hepsini USD'ye çevirir; `monthlyCap` birim tavanıdır (Google ücretsiz kotasını korur).
- İlke: tahmini tutar > 0 ise önce sor; bütçe dolunca `BudgetExceededError`, üretim başlamaz; %80'de tek seferlik uyarı olayı (`onWarning` geri çağrısı).
- Eski kodda ay **niş saat dilimine** göre sayılıyordu; kütüphanede `timezone` seçeneği olur (varsayılan UTC).

## 6. Google bağlantısı (görsel ve diğerleri)

İstek "Google API'den görsel çekmek". İki ayrı iş var ve ayrı port olur:

| Port | Ne yapar | Sağlayıcılar |
|---|---|---|
| `ImageProvider.generate(prompt, {aspect, n})` | Görseli **üretir** | Gemini görsel modeli (eski kod `gemini-2.5-flash-image`, `generateContent`, `responseModalities:['IMAGE']`, `aspectRatio:'9:16'`), Imagen |
| `ImageSearch.find(query, {license})` | Var olan görseli **bulur** | Pexels, Unsplash, Openverse, Wikimedia Commons, Google Programmable Search |

Tek kimlik katmanı: `googleAuth({ apiKey } | { adc: true })`. Aynı anahtar şunları besler: Gemini görsel, Google TTS, Gemini (LLM, OpenAI uyumlu uç). İki yol: AI Studio anahtarı (basit, varsayılan) ve Vertex/ADC (kurumsal, sonra). Anahtar `x-goog-api-key` başlığında gider (eski kod böyle; URL'de değil).

Dönüş tipi lisansı taşır, böylece yayın kararı veri olur:
```ts
interface ImageResult { file: string; mime: string; source: 'generated' | 'search';
  license: string; attribution?: string; aiGenerated: boolean; publishable: boolean; costUsd: number }
```
- `aiGenerated: true` olan görsel videonun **AI etiketi** kararına girer (Meta AI etiketi kuralı eski repoda zaten izleniyor).
- **Arama sonucu görseli lisanssız kullanma:** Google Görseller'den toplu çekmek telif ve hizmet şartı sorunudur. Aramada yalnız lisans bilgisi olan kaynaklar (Pexels, Openverse, Wikimedia) varsayılan; Google Programmable Search ancak "kullanım haklarına göre filtre" ile ve `publishable:false` başlangıcıyla eklenir.
- **Doğrulanacak:** (a) güncel Gemini görsel model adı ve fiyatı (kodda sabit tutulmaz, `model` seçeneği olur), (b) Programmable Search JSON API'nin yeni müşteriye açık olup olmadığı ve kapanma tarihi; kod yazmadan önce resmi belgeden bakılır.

### Arka plan kütüphanesi (eski `arkaplan.ts` deseni, genelleşir)
`AssetLibrary`: önce önbellek, yoksa üret, sonucu `cacheDir` içine **istem özeti (hash) + sağlayıcı + model** anahtarıyla yaz; aynı istem bir daha ücret doğurmaz. Aylık tavan `UsageLedger`'dan gelir. Bulunamazsa `null` → video düz zeminle devam (üretim durmaz).
Eski koddaki mekân tarifleri (kampüs, kanal…) niş içeriğidir ve alınmaz; yerine **genel mekân/stil ön ayarları** ve `style` seçeneği (`ORTAK_STIL` fikri) gelir. Sahne şeması: `scene.background: { prompt } | { query } | { file }`.

İleride (şimdi değil): klip üretimi için `VideoClipProvider` (Veo gibi). Eski repoda klipler elle indiriliyordu; maliyet yüksek, ayrı onay ister.

## 7. Video katmanı

- Şablonlar derlenmiş olarak gönderilir (Remotion paketi önceden `bundle`lanır); kullanıcı makinesinde derleme yok. **En büyük teknik bilinmeyen budur**, Aşama 2'deki küçük deneme (`npm pack` → boş klasör → video) bunu ilk iş olarak çözer.
- Format kaydı eski repodaki zengin `FormatDef`'e yaklaşır: `draft` şeması, `toScript`, `issues` (kural kontrolü), `scriptSchema`, `composition`, `music`, `checklist`. Bugünkü `FORMATS` yalnızca composition+music içeriyor; doğrulama kuralları (kaynak, tek doğru şık, tekrar kontrolü) kütüphane kullanıcısı için de değerli.
- Sırayla taşınacak formatlar: adım-adım, beklenti-gerçek, yarışma (damga, doğru-yanlış), küp sayma, klip montaj. Blender (`sahne-3d`, `cift3d`) dışarıda.
- Müzik/ses efektleri: `sfx/*.wav` dosyaları bu repoda üretiliyor (`make-sfx.mjs`), lisans sorunu yok; eski repodaki dosyalar kopyalanmaz, gerekenler yeniden üretilir.
- Saf yardımcılar doğrudan taşınır: benzerlik (`similarity`; İngilizce durdurma kelimeleri eklenir), seri sırası (`series`), `probe`/kontroller (`checks`), klip kontrolü (`klip.ts`, `ffmpeg -i` çıktısını okuyor, ffprobe gerekmez).

## 8. Yayın ve güvenlik (v0.2, ilk sürümde yok)
- `PublishAdapter` arayüzü bugün de var; kütüphaneye ancak şunlarla girer: **kill switch** (env + store; okunamazsa güvenli taraf = açık), onaysız yayın yok, token şifreleme.
- Kill switch varsayılan **açık** olur. Eski kodun "okunamazsa açık say ve bir kez uyar" davranışı aynen alınır.
- Telegram/web onayı `Notifier` portundan gelir; ilk sürümde terminal ve yerel sayfa.

## 9. Aşamalar

| # | İş | Bitti sayılır |
|---|---|---|
| 0 | Karar: ad, kapsam (§10). `npm pack` denemesi: derlenmiş Remotion paketi | boş klasörde video çıkıyor |
| 1 | `createStudio`, `workDir/cacheDir`, `ROOT` bağımlılıklarını kaldır, `UsageLedger` + `Budget` | mevcut `createVideo` testleri aynen geçiyor |
| 2 | Ses: `google` (eski kodu temiz yaz), `voiceRouter`, `bestOfN` | sahte HTTP ile testler; gerçek anahtarla elle duman testi |
| 3 | Chatterbox: kurulum komutu, kalıcı yan süreç, `doctor` | kullanıcının GPU'sunda Türkçe ve İngilizce satır; yan süreç öldürülünce temiz hata |
| 4 | Görsel: `ImageProvider`, `googleAuth`, `geminiImages`, `AssetLibrary`, `scene.background` | sahte `fetch` ile test; tavan dolunca `null` |
| 5 | Aramalı görsel: Pexels/Openverse + lisans alanı | atıf metni çıktıya yazılıyor |
| 6 | Formatları taşı (§7) | her formatın örnek senaryosu CI'da render |
| 7 | `init`, `doctor`, belge; paketle, `0.1.0` | CI paketi boş projeye kurup video üretiyor |
| 8 | Yayın + kill switch + onay (v0.2) | |

Test ilkesi bugünküyle aynı: her adım `npm run typecheck` + `npm test`, dış servisler sahte `fetch` ile.

## 10. Kararlar (9 Aralık 2026'da verildi)

1. **Paket adı:** `social-inter-box` (npm'de boş, 404 döndü; yayın günü yeniden bakılır).
2. **Görsel:** hem Gemini/Imagen ile üretim hem lisanslı stoktan arama. Varsayılan üretim; arama yalnız lisans bilgisi olan kaynaklardan.
3. **Chatterbox:** hem `npx social-inter-box voice setup` ile otomatik kurulum hem kullanıcının kendi Python ortamını göstermesi (`CHATTERBOX_PYTHON`). Varsayılan kurulum komutu.
4. **ElevenLabs kütüphaneye girmez.** Ücretli sağlayıcı olarak yalnız Gemini görsel kalır ve bütçe tavanı olmadan çalışmaz. Ses tarafı: Piper, Google, Chatterbox, `http`, `own-voice`.
5. **Yayın eklentisi** `0.1.0`'a girmez, `0.2`'ye kalır (varsayılan öneri; itiraz edilmedi).

## Riskler
- **Remotion lisansı:** 3 kişiden büyük şirket için ücretli; README başında net yazılır (zaten `THIRD_PARTY_NOTICES.md` var).
- **Chatterbox kurulumu** en kırılgan parça (CUDA, torch sürümü). Bu yüzden isteğe bağlı ve `doctor` ile korunur.
- **Ses klonu ve görsel üretimi için platform kuralları** (AI etiketi, başkasının sesi) kütüphanede değil kullanıcıdadır; belge bunu açık yazar.
- **Eski repodan kopyalama hatası:** kişisel veri sızması riski; her taşıma "desen oku, temiz yaz" kuralıyla ve en sonda gizli bilgi taraması (`gitleaks` benzeri) ile yapılır.

## Aşama 0 sonuçları (9 Aralık 2026, Windows, Node 22)

1. **`npm pack` bugünkü haliyle işe yaramaz:** tarball yalnız `src` içeriyor (`dist` yok), `@ro/*` bağımlılıkları npm'de yok. Çözüm: tek dosyalık derleme (esbuild), iç paketler içine gömülür; `@remotion/*` dış bağımlılık kalır.
2. **Önceden derlenmiş Remotion paketi çalışıyor:** `bundle({ outDir })` ile bir kez derlenen klasör, şablon derlemesi olmadan `serveUrl` olarak verildi ve sessiz geri sayım videosu üretildi (`scripts/spike-prebundle.mts`; 3,7 MB mp4). Yani şablonlar **yayın öncesi derlenip pakete konabilir**.
3. **Paket boyutu:** derlenmiş klasör 47 MB; bunun ~14 MB'ı `.map` dosyası (yayında atılır), 3 MB `public/` (ses efektleri).
4. **Sesli videolar:** ses dosyaları pakete değil çalışma kopyasına yazılmalı. Deneme her render için paketi kopyalıyor (`cpSync`); sesli akış (`public/tts/...` yolu) sonraki adımda bu kopyaya yönlendirilecek.
5. **İlk çalıştırmada Chrome Headless Shell (131 MB) iniyor:** belgede ve `doctor`'da belirtilecek.

6. **Uçtan uca doğrulandı (sessiz video):** `npm run build:sdk` → `npm pack` (7,3 MB, açılmış 26 MB) → boş klasörde `npm install` → `createVideo({ puzzle: 'countdown' })` 3 MB mp4 üretti (ilk çalıştırma ~55 sn, Chrome indirmesi dahil).
   - Remotion `bundle.js.map` dosyasını okuyor; yalnız o kalır, diğer `.map` dosyaları atılır.
   - Derlenmiş kod 76 KB; dış bağımlılıklar: `@remotion/bundler`, `@remotion/renderer`, `@remotion/install-whisper-cpp`, `zod`, `@anthropic-ai/sdk` (sonuncusu LLM sağlayıcısını import eden koddan geliyor; Aşama 1'de isteğe bağlı yapılacak).

7. **Sesli video paket içinden çalışıyor:** `createVideo({ voice })` ilk kullanımda whisper.cpp ve modeli (~140 MB) çalışma klasörüne kuruyor (`installWhisper`, `log` seçeneğiyle ilerleme). Sahte ses sağlayıcısıyla denendi (`node scripts/smoke-library.mjs --voice`); gerçek Piper/Google/Chatterbox henüz paketten denenmedi.
8. **Tip dosyaları** elle yazıldı (`packages/sdk/types/index.d.ts`); CI duman testi bir TypeScript dosyasını bunlara karşı derliyor. Elle yazım sapabilir; Aşama 1'de `createStudio` ile birlikte otomatik üretime bakılacak.
9. **CI duman testi** her üç işletim sisteminde `npm run smoke:library` çalıştırıyor (sessiz video + tip kontrolü). Sesli sürüm `--voice` ile yerelde; model indirmesi CI'ı uzatacağı için CI'a girmedi.

**Henüz denenmeyenler:** Linux/macOS sonuçları (CI'ın ilk çalışmasında görülecek), gerçek ses sağlayıcıları, `@anthropic-ai/sdk`'nın isteğe bağlı yapılması.

## Aşama 1 ilerlemesi
- [x] `UsageLedger` (bellek, dosya), `Budget` (aylık USD tavanı, sağlayıcı başına birim sınırı, %80 uyarısı, saat dilimi) ve testleri.
- [x] `createStudio({ home, budget })`: ücretli ses önce sorulur, başarılı olunca yazılır. Ses sağlayıcısı isteğe bağlı `estimateUsd(chars)` bildirir.
- [x] Paketlenmiş sürümde doğrulandı (duman testi karakter sayısının yazıldığını denetliyor).
- [x] `@anthropic-ai/sdk` isteğe bağlı: Claude sağlayıcısı onu ilk kullanımda yükler; yayın paketinde `peerDependenciesMeta.optional`; paketlenmiş duman testi onsuz geçiyor.
- [x] `ROOT`/`VIDEO_PUBLIC`: kütüphane yolunda kalan tek kullanım `own-voice` kayıt klasörüydü; `configurePaths` sonrası `<home>/recordings` oluyor (testle sabitlendi). Kalan `ROOT` kullanımları yalnızca otomasyon uygulaması ve komut satırı araçlarında.
- [x] `registerFormat(id, { composition, music })`: var olan şablona yeni id ve müzik (şablonlar önceden derlendiği için yeni görünüm eklemez; yeni görünüm Aşama 6'da pakete girer). Yerleşik id'ler değiştirilemez.
- [x] **Aşama 6, `adim-adim` (Step by step):** niş içeriği ayıklanıp genel yazıldı (İngilizce alan adları, TR/EN etiketler, 14 genel çizim, `drawing` seçeneği), kurallar `adimIssues`, örnek `samples/adim-adim-01.json`, `npm run demo -- steps`. Kare kare render ile doğrulandı; arka plan resmiyle (backdrop) denenmedi.
- [x] **Aşama 6, `beklenti-gercek` (Expectation vs reality):** genel yazıldı (İngilizce alan adları `heading/expectation/reality`, TR/EN etiketler), kurallar `beklentiIssues`, örnek `samples/beklenti-gercek-01.json`, `npm run demo -- expectation`. Kare kare doğrulandı. Emoji kullandığı için Linux'ta emoji fontu gerekir (belgede yazılı).
- [x] **Aşama 6, `yarisma` (Quiz; `damga-turu` 3 şıklı ve `dogru-yanlis`):** genel yazıldı (İngilizce alan adları, DOĞRU/YANLIŞ ve TRUE/FALSE, TR/EN etiketler, seri ve sabit niş müziği çıkarıldı, `muzik-dongu.wav` kullanır). Sahneye `minDurationSec` eklendi (seslendirme geri sayımı kısaltmaz). Örnek `samples/yarisma-01.json`, `npm run demo -- quiz`. Kare kare doğrulandı; sesli akış birim testle (`sceneDuration`), gerçek sesle denenmedi.
- [x] **Aşama 6, `klip-montaj` (Clip montage):** format + şablon + `createMontage` (SDK: `studio.createMontage` ve tek başına). Klipleri `ffmpeg -i` çıktısından ölçer (ffprobe gerekmez), çalışma klasörüne bir kez kopyalar, yatay klibi bulanık zemin üstünde gösterir, 3-4 klip, geçiş 0,5 sn, yapay zekâ bayrağı `aiGenerated` seçeneğiyle. Eski repodaki klip klasörü/prompt/yazı seti mantığı (niş içeriği) alınmadı. Gerçek 3 klipten uçtan uca render edildi (29,1 sn, ses var); birim testleri sahte klip üretiyor (paketli ffmpeg yalnız PNG girdisi ve libx264 çıktısı biliyor).
- [x] **Aşama 6, `kup-sayma` (How many cubes?, 3D):** `puzzle: 'cubes'` ile kodla üretilir (tek cevap şartı: yükseklik öne ve sağa artmaz). Eski 10 sn'lik denemeydi; `ScriptSchema` 20 sn istediği için 21 sn'ye uzatıldı (8 sn düşünme, 3 sn kamera, 6 sn sayım, 4 sn cevap), süreler sahnelerden okunur. three.js CSS değişkeni okuyamadığı için tema renkleri düz hex alınır. Bağımlılıklar yalnızca video paketinde (`three`, `@react-three/fiber`, `@remotion/three`), pakete derlenmiş şablonla gider.
- [x] **Aşama 6, `anlati` (Narration):** eski repodaki hâli video başına elle yazılmış sahnelerdi (kişiler, mekânlar kodda); yerine veriyle çalışan genel sürüm yazıldı: her cümle için `sahne` tarifiyle çizilmiş bir resim, 1-2 kelimelik büyük kontürlü altyazı (`PopCaption`, ortak bileşen) ve yavaş kamera. Kural kontrolü: ilk cümle ≤6 kelime, cümle ≤18 kelime, toplam 45-100 kelime, açıklamada yapay zekâ notu.
- [x] **Aşama 6, `cift-anlati` (Couple dialog):** eski repodaki hâli niş karakterli, video başına elle yazılmıştı; yerine mevcut Ece ve Mert karakterleriyle genel sürüm: konuşan ışıklı ve büyük, kelime zamanlarından ağız hareketi (`Karakter` için yeni `agiz` parametresi), konuşana göre renkli büyük kelimeler, "sitem" satırında sallanan yazı, kamera yaklaşması ve kırmızı kenar. Kural kontrolü: ilk satır ≤6 kelime, satır ≤16, iki kişi de konuşur, en çok 2 sitem, toplam 45-100 kelime, yapay zekâ notu.
- [ ] `registerLLM` SDK'dan dışa açılmadı: kütüphanede senaryo üreten bir işlev yok, kullanılacağı yer olmadan açık API olmasın (paketlerde var: `@ro/llm`).
- [x] `createStudio({ voice, voiceId, pronunciations })` varsayılanı; videodaki kendi `voice` değeri (veya `'none'`) önceliklidir.

## Aşama 2 ilerlemesi (ses)
- [x] `synthesize(text, out, speed, ctx)`: bağlam (konuşmacı, dil) ve isteğe bağlı sağlayıcı alanları `route`, `calls`, `monthlyUnitLimit`, `SynthResult.cached`.
- [x] `GoogleProvider`: saf HTTP, anahtar başlıkta, hata mesajında maskeli, önbellekli (aynı satır iki kez sayılmaz), ücretsiz kotalı sesler, dile göre varsayılan ses, perde (`@`), varsayılan aylık 800 000 karakter sınırı. Testler sahte `fetch` ile; **gerçek Google çağrısı henüz yapılmadı.**
- [x] `voiceRouter`: konuşmacıya göre ses; harcama gerçek sağlayıcıya yazılır.
- [x] `bestOfN`: n deneme, whisper ile en anlaşılırı seçer; bütçe n katını sayar.
- [x] Paketlenmiş sürümde (router + bestOfN + sayım) duman testinden geçti; tipler güncel.
- [ ] Chatterbox (Aşama 3), gerçek Google anahtarıyla elle duman testi.
- Not: `voice-plan` artık `google`'ı yer tutucu saymıyor (ElevenLabs yer tutucu olarak kaldı, kütüphaneye girmeyecek).

## Aşama 3 ilerlemesi (Chatterbox)
- [x] `chatterbox-server.py`: model bir kez yüklenir, JSON-satır protokolü, yanlış satır sunucuyu düşürmez, kütüphane çıktıları stderr'e gider.
- [x] `ChatterboxProvider`: kalıcı yan süreç, tek tek sıra, çökme sonrası yeniden başlatma, boşta kapanma (10 dk), başlatma/satır zaman aşımı, süreci canlı tutma/bırakma (`ref`/`unref`), hız `atempo` ile, `publishable` varsayılan **false**.
- [x] `setupChatterbox` (venv, CUDA torch, GitHub/PyPI), `chatterboxDoctor`, komut satırı `social-inter-box doctor` ve `voice setup chatterbox`.
- [x] **Gerçek donanımda denendi (RTX 2060, torch 2.6 cu124):** sunucu doğrudan; ve paketlenmiş kütüphane + boş proje + gerçek klon sesle Türkçe video (3,4 MB).
- Bulgu: PyPI'deki `chatterbox-tts 0.1.7` yalnız v2 modelini içeriyor; v3 GitHub sürümünde. Sunucu `t3_model` desteğini algılayıp yoksa varsayılana düşüyor; kurulum git varsa GitHub'dan kuruyor.
- Bulgu: Chatterbox her denemede farklı uzunluk üretiyor; hattın 2 denemelik kanca sığdırması bazen yetmiyor (kanca 2,66 sn). Çözüm adayları: `bestOfN`, kanca sığdırma denemesini artırmak (Aşama 6'da formatlarla birlikte).
- [ ] `setupChatterbox` gerçek bir temiz makinede/ortamda baştan sona denenmedi (mevcut venv kullanıldı; birim testi yok çünkü GB'larca indirir).
- [ ] Referans ses kaydı için yardımcı komut (`voice record`), `~/chatterbox/kaydet.py` benzeri.

## Aşama 4 ilerleme (görseller)

- `@ro/images`: Gemini görsel üretimi (HTTP), Openverse / Pexels / kendi klasör araması, lisans + kredi + AI bayrağı.
- Google Programmable Search görsel API'si yeni müşteriye kapalı ve 2027-01-01'de kapanıyor → **eklenmedi**.
- Şablonlar: senaryoya isteğe bağlı `backdrop` (beş formatta da `Backdrop` bileşeni, sayfa rengiyle karartma); gerçek fotoğrafla dört formatta kare kare doğrulandı.
- SDK: `background: { prompt | query | file }`, önbellek, bütçe (`images` birimi), `credits`, `aiGenerated`. Canlı Openverse ile paketlenmiş kütüphanede video üretildi.
- Açık: Gemini model adı/fiyatı gerçek anahtarla doğrulanmadı; Pexels gerçek anahtarla denenmedi.

## Eski repodan alınanlar (15 Aralık 2026 güncellemesi)
Eski repo 9-15 Aralık arasında niş içeriği ve sunucuya taşıma işleriyle büyüdü. Kütüphaneye uyanlar (desen okundu, temiz yazıldı):
- [x] **Cloudflare Workers AI (FLUX) görsel sağlayıcısı** → `CloudflareImages` (günlük ücretsiz kota, kare çıktı).
- [x] **Gemini konuşma sağlayıcısı** → `GeminiTtsProvider` (tek ses; `voiceRouter` ile karakter başına; PCM → WAV elle, ffmpeg gerekmez). Model adı ayar.
- [x] Rakamların Türkçe okunuşu (zaten alınmıştı, `toSpoken`).
- [x] İki sesli tek istek: `GeminiDuoProvider` + isteğe bağlı `synthesizeBatch` kancası (`voiceScript` önce tek istek, sonra satırları sessizlikten böler, hızlandırmayı `atempo` ile kendisi yapar). Birim testleri sahte `fetch` ve sahte tanıyıcıyla; **gerçek anahtar ve tam video henüz denenmedi.**
- [x] Okunuş sözlüğü: eski sözlük (Almanca niş içeriği) alınmadı; genel `pronunciations: { Girocard: 'jirokart' }` seçeneği eklendi.
- [x] Ağız hareketi: `mouthCurve(wav)` (saf TS, Python gerekmez; yalnız ses şiddeti; motionforge yaklaşımı, MIT, THIRD_PARTY_NOTICES'ta anıldı).
- [x] fal.ai klip sağlayıcısı: `VideoClipProvider`, `FalClips`, `studio.createClip` (bütçe birimi `clips`, önbellek, kesilen iş devam eder, anahtar yalnız fal.ai'ye gider). **Gerçek anahtarla denenmedi; model adı/fiyatı eski repodan, doğrulanmadı.** Klipleri şablona yerleştirme (klip montaj formatı) Aşama 6'da.
Alınmayanlar: niş yaml'ları, senaryolar, Anlatı/Cift2D/Rehber formatları (niş görünümü), Instagram trend müzik, Docker/Azure dağıtımı (uygulama tarafı).

## Aşama 7 ilerlemesi
- [x] `npx social-inter-box init [klasör]`: örnek betik, anahtar listesi (`.env.example`, değer yok), `.gitignore` satırları, `package.json`; var olan dosyaya dokunmaz. Birim testli; derlenmiş CLI ile elle denendi; smoke testte üretilen betik gerçekten video çıkarıyor.
- [x] `voice lines <senaryo.json> --voice-id me`: kendi sesin için hangi satırların hangi dosya adıyla kaydedileceğini listeler (`to-record.txt` da yazılır; kayıtlı olanlar ✓). Mikrofonla kayıt yapan bir araç **yok**; kasıtlı: WAV'ı kullanıcı kendi aracıyla alır.
- [x] Tip dosyası (`packages/sdk/types/index.d.ts`): otomatik üretim yerine **elle yazılı kalıyor**, çünkü `@ro/*` tipleri pakete gömülemiyor (bağımsız olmalı). Kopma riski testle kapatıldı: çalışma zamanındaki her dışa aktarım tip dosyasında olmalı, tip dosyasındaki her işlev/sınıf/sabit çalışma zamanında bulunmalı, `@ro/` içe aktarımı yasak. Testin yakaladığı elle denendi.
- [x] CI: her formatın İngilizce örneği için bir kare çizilir (`npm run check:samples`, 3 işletim sistemi), `demo-formats.mjs` listesi ile örnek dosyalarının eksiksizliği testle sabit; smoke test `init` çıktısını ve 3D `cubes` videosunu paketten dener.
- [x] npm adı: `social-inter-box` **boş** (19 Aralık 2026'da `npm view` 404). Yayın öncesi yeniden bakılmalı.
- [ ] `0.1.0` yayını: sürüm `0.0.0` iken derleme `0.1.0-dev.0` üretiyor; yayın için `packages/sdk/package.json` sürümü `0.1.0` yapılır. Yayınlanan `package.json` zaten `private` içermiyor (derleme betiği üretiyor). **Yayını kullanıcı yapar** (`npm publish`, 2FA'lı hesap).
- [ ] Temiz makinede `setupChatterbox` (Python kurulumu, indirme, GPU) denenmedi: ağır ve makine gerektirir; kullanıcının GPU'lu makinesinde elle yapılacak.
- [ ] `registerLLM` / `studio.createScript`: senaryo üreten işlev kütüphanede yok, bilerek (bkz. Aşama 1).
