# Yol haritası: hızlı başlatma ve kütüphane (taslak, 5 Aralık 2026)

## Hedef
- **Uygulama:** indiren kişi iki komutla, hiçbir hesap açmadan ilk videosunu görsün.
- **Kütüphane:** `npm install <paket>` ve birkaç satır kodla video üretilsin.

Ölçü: boş bir bilgisayarda (yalnız Node kurulu) ilk videoya kadar **en çok 2 komut, 0 hesap, 0 soru**.

## Gerçekten gerekli olanlar

| | İlk video | Kendi konusu | Tam otomasyon |
|---|---|---|---|
| Node 22+ | gerekli | gerekli | gerekli |
| Yapay zekâ anahtarı veya yerel model | hayır | **gerekli** | konuya bağlı |
| Veritabanı | hayır | hayır (yeni iş) | gerekli (gömülü olabilir) |
| Docker | hayır | hayır | kaldırılmaya aday |
| Telegram | hayır | hayır | isteğe bağlı olabilir |
| Meta uygulaması ve token | hayır | hayır | yalnız otomatik yayında |
| TTS | hayır | hayır | isteğe bağlı |

## Koddan doğrulananlar
- `createVideo` veritabanısız video üretiyor (bu bilgisayarda, repo dışındaki bir klasörden denendi; paket klasör yoluyla kuruldu).
- Kullandığımız kuyruk (pg-boss 12.40) gömülü PostgreSQL'i (PGlite) destekliyor.
- `001_init.sql` `vector` ve `pgcrypto` eklentilerini açıyor. `embedding` sütununu kullanan kod aramada çıkmadı.
- Dosya yolları repo klasör yapısına bağlı (`ROOT`, `VIDEO_PUBLIC`); npm'den kurulumda sorun çıkarır.
- Video şablonları `@ro/pipeline` paketini kullanıyor; paketlemede birlikte gitmeli.

## Aşama 0: gerçek deneme (önce bu)
Sihirbaz ve gerçek model hiç denenmedi. Bir kez "My own topic" ile baştan sona çalıştır.
Not edilecekler: nerede takıldın, kaç dakika sürdü, senaryo kullanılabilir miydi.
**Karar:** senaryo kalitesi yetmiyorsa önce o düzeltilir; kolay kurulum kötü videoyu kurtarmaz.

## Aşama 1: hızlı mod (en çok kazanç, orta iş)
```
npm install
npm start      # tarayıcıda yerel sayfa açılır
```
1. Tek sayfa: tür seç → "Üret" → izle → indir. Açıklama metni kopyalanabilir.
2. Veritabanı, Docker, Telegram, Meta yok. `createVideo` kullanılır.
3. "Kendi konum": konu açıklaması ve API anahtarı sayfadan girilir. Senaryo üretimi `createVideo`'ya bağlanır.
4. Bugünkü `npm start` (tam otomasyon) `npm run auto` olur; README iki yolu ayrı anlatır.

Güvenlik şartı: sayfa yalnız `127.0.0.1` dinler, istek kaynağını ve oturum belirtecini denetler
(başka bir web sitesi ona istek gönderememeli). Anahtar `.env`'de kalır, sayfaya geri gönderilmez.

**Bitti sayılır:** temiz klonda iki komutla video iniyor; Windows, macOS, Linux'ta CI duman testi var.

## Aşama 2: yayınlanabilir kütüphane (orta-büyük iş)
1. **Önce küçük deneme:** paketi `npm pack` ile boş klasöre kurup video üret. Asıl bilinmeyen,
   video şablonlarının kurulu paketten derlenip derlenmeyeceği. Çözüm adayı: hazır derlenmiş paket göndermek;
   ses dosyaları için çalışma klasörüne kopyalamak.
2. Tek paket: gereken iç paketler içine alınır. Veritabanı, Telegram, depolama girmez.
3. Yollar: paket dosyaları paketten okunur; çıktılar ve önbellek kullanıcının klasörüne yazılır.
4. Küçük ve sabit arayüz: `createVideo`, `registerVoice`, `registerLLM`. Gerisi dışarı açılmaz.
5. Lisans: Remotion şartları README'nin başında.
6. Sürüm `0.1.0`, paket adı, `npm publish`. **Yayından önce onayın alınır.**

**Bitti sayılır:** CI, paketlenmiş dosyayı boş bir projeye kurup video üretiyor.

Yayınlama (Instagram) fonksiyonu ilk sürüme girmez.

## Aşama 3: tam otomasyonu hafifletmek (isteyen olursa)
1. Docker yerine gömülü veritabanı (PGlite). Kısıt: veriyi aynı anda tek süreç açabilir; bu yüzden
   `hesap`, `konu`, `onay` gibi komutlar çalışan uygulamanın içinden (sayfadan) yapılmalı.
   İşlem (transaction) kullanan kodlar için uyarlama gerekir. Mevcut Docker yolu seçenek olarak kalır.
2. Onay yerel sayfadan; Telegram isteğe bağlı (telefondan onay isteyene).
3. Instagram bağlama sayfadan; token menüsü belgelenir.

## Şimdilik yapılmayacaklar
- İkinci platform, barındırılan web servisi, masaüstü kurulum paketi.
- Yeni video formatı veya yeni sağlayıcı.

## Bekleyen küçük işler
- `README.tr.md` ve `ROADMAP.md` güncellemesi (Aşama 1 ile birlikte).
- TypeScript 7 PR'ı (#12): CI'da kalıyor, nedeni incelenmedi.
- İşletme portföyünden token alma adımları (menü sırası bilinmiyor).
- İstenirse GitHub `noreply` e-posta ayarı.

## Senin vereceğin kararlar
1. `npm start` hızlı mod olsun mu? (öneri: evet)
2. Kütüphanenin npm adı. (boş olup olmadığı henüz bakılmadı)
3. Aşama 3 gerekli mi? (öneri: gerçek kullanıcı isteyene kadar bekle)
