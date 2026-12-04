# Senaryo Yazım Rehberi (havuz modu)

Yol haritası Faz 5. Senaryolar API yerine **Claude Code oturumunda** toplu yazılır ve `npm run havuz` ile doğrulanıp kuyruğa eklenir. Günlük iş `LLM_MODU=havuz` ile bunları kullanır.

## Akış
1. Konu seç: `niches/konular/<niş>.txt` (ya da yeni konu).
2. Dosyayı yaz: `niches/senaryolar/<niş>/<slug>.json` (biçim aşağıda).
3. Kontrol et (veritabanı gerekmez): `npm run havuz -- --nis <niş> --dogrula`
4. Havuza ekle: `npm run havuz -- --nis <niş> --ekle niches/senaryolar/<niş>`
5. Durum: `npm run havuz -- --nis <niş> --listele`. Havuzda 3'ten az senaryo kalınca Telegram'a uyarı gelir.

Haftada bir, niş başına 7-10 senaryo yeterli.

## Dosya biçimi
```json
{
  "formatId": "hikaye-anlatimi",
  "konu": "Odysseus ve sirenler: kendini direğe bağlatmak",
  "taslak": { "...": "HikayeDraft: başlık, hookType, singleIdea, sahneler, closing, claims, caption, hashtags" },
  "kontrol": {
    "yapan": "Claude Code, 2026-12-01",
    "kirmiziCizgiler": ["<nişin her kırmızı çizgisi için bir satır sonuç>"],
    "notlar": "Rivayet / doğruluk notu",
    "kancaAdaylari": ["SEÇİLEN (kalıp): \"...\"", "kalıp: \"...\"", "kalıp: \"...\""]
  }
}
```
- **`kancaAdaylari`** (isteğe bağlı ama beklenir): her videoda 3 farklı kanca yazılır, en güçlüsü seçilir; seçilen ilk satıra "SEÇİLEN" diye, diğer ikisi kalıbıyla birlikte yazılır.
- **`taslak`** (önerilen, `hikaye-anlatimi`): sahne süreleri kodla hesaplanır (Türkçe ≈ 2,9 kelime/sn), API yolundakiyle aynı. Alanlar: `packages/pipeline/src/formats/hikaye-anlatimi.ts` → `HikayeDraft`.
- **`senaryo`**: diğer formatlar için tam `ScriptSchema` (süreler elle).
- **`konu`**: konu listesindeki başlığın **aynısı** olursa senaryo o konuya bağlanır. Boş bırakılırsa senaryo başlığı yeni konu olur.
- **`kontrol`**: havuz modunda Haiku kontrolü yapılmaz. Bunun yerine yazarken nişin `redLines` maddelerinin her biri tek tek kontrol edilir ve sonucu yazılır. Madde sayısı eksikse komut reddeder.

## Giriş kuralları (en kritik kısım)
Kaynak: `docs/kanca-iyilestirme-plani.md`. İzleyici ilk 1-2 saniyede karar verir. Giriş üç katmandan oluşur ve üçü **aynı anda**, 0. saniyede başlar:
1. **Görüntü:** olayın en gergin anı, hareket halinde. Sakin "tanıtım" pozu yok. Kapak 0. saniyeden itibaren hareket eder (ilk saniyede %100 → %115 yakınlaşma).
2. **Ekran yazısı:** büyük, en çok 5 kelime (kapak başlığı + küçük üst satır birlikte). Türkçe büyük harf `toLocaleUpperCase('tr')` ile yapılır ("DİREĞE").
3. **Ses:** tek kısa cümle; selam, tanıtım, "bugün size" yok. **En çok 6 kelime ve 2,5 sn** (kodla zorunlu: `draftIssues`, `scriptChecks`). Plan metnindeki "8 kelime" sınırı, 2,5 sn kanca sahnesi sınırı yüzünden 6'ya inmiştir; daha uzun cümle gerekiyorsa önce kanca sahnesi süresi bilerek değiştirilir.

Çelişki, emir ya da **yarım bırakılan olay** ile aç; sonucu söyleme. Cevap dönüm noktasında gelir: ikinci sahnede cevap verilmez ("Neden?" gibi bir soru açık kalır).

**Kanca kalıpları** (üst üste aynı kalıp kullanılmaz):

| Kalıp | Örnek | hookType |
|---|---|---|
| Psikolojiye göre | "Psikolojiye göre ara vermek çözdürebilir." | stat |
| Yarım olay | "Yalvarsam da çözmeyin, dedi." | cliffhanger |
| Yanlış bilinen | "21 günde alışkanlık mı? Pek değil." | myth-bust |
| Kendinde dene | "Kendine 'sen' diye seslenir misin?" | pov |
| Soru | "Öfkenin ilacı neydi?" | question |
| Çelişki | "Kazandı ama yine kaybetti." | contrast |

**Doğruluk şartı:**
- "Psikolojiye göre" yalnızca videoda kaynağı (`claims` içinde hakemli DOI) olan bir bulgu için kullanılır.
- Bulgu abartılmaz: "yapabilir", "ortalamada" korunur. "Herkes", "kesin", "%99" yok.
- Kanca bir söz veriyorsa video onu mutlaka karşılar.
- Uydurma kişisel anekdot yok ("bir test bana ... dedi" gibi).
- `niches/psikoloji.yaml` kırmızı çizgileri geçerli: teşhis, "sende X var", tedavi tavsiyesi yok.

**İlk sahne çizimi:** `sahne` tarifinde gerilim öğeleri kullanılır (fırtına + yatık gemi, çırpınan figür `poz: cabala`, uçan siren `ucus`, notaların akışı). Kapağın `sahne.kamera.zoom` değeri 1,5-1,7 olur.
**Ses vurgusu:** hikâye kapağında 0. saniyede `psy-halat.wav` (halat darbesi ve gıcırtısı, `scripts/make-sfx.mjs` ile üretilir) çalar.

## Tempo
- Her **2-2,5 sn'de bir görsel değişim**: `sahne.planlar` listesi (`at` saniye): kamera kesmesi (`kamera: {x, y, zoom}`), yeni öğe (`ekle`), öğe değişikliği (`degistir`: yüz, poz, `bagli`). Hiçbir sahne **4 sn'den uzun** değişimsiz kalmaz (`scriptChecks` uyarır).
- İlk sahnenin ilk karesinde tüm öğeler çizili olur; "kalemle çizilme" yalnızca sahnede yeni olan tek öğede, en çok 0,4 sn sürer.
- Ders (`story-lesson`) sahnesi **en çok 6 sn**: tek cümle + kavram adı. Kaynak küçük etikette, ayrıntı açıklama metninde. Görsel konuyla ilgili olur (`icon: "kilit"`; yoksa terazi).
- Soru sahnesi kısa (bir cümle). Son kare ilk kareye bağlanır (döngü).
- Toplam süre 30-40 sn (format sınırı). Piper sesi Google'dan yavaş olduğu için deneme videosu 36-38 sn çıkar; hedef 30-33 sn.

## Kurallar (psikoloji, Hikâye Anlatımı)
Asıl kaynak API yolundaki komuttur: `packages/pipeline/src/generate/story.ts` → `storySystemPrompt()`. İki yolun kuralları aynıdır. Özet:

**Kurgu ve süre**
- Sahne sırası: `story-cover` (kanca, **en fazla 6 kelime**, bkz. Giriş kuralları) → 3-5 `story-scene` → 1 `story-lesson` → `story-question` (iki seçenek).
- Toplam seslendirme **yaklaşık 80-95 kelime** (tahmini süre 30 sn'den az olamaz; havuz doğrulaması bunu kontrol eder). Kanca dışındaki her sahne 8-22 kelime, ders en çok ~15 kelime.

**Doğruluk**
- Kaydı kesin olmayan olaylar "rivayete göre" / "anlatılır ki", mitler "destana göre" diye anlatılır. **Diyalog uydurulmaz.** `quote` yalnızca kaynakta geçen söz için kullanılır ve seslendirmede birebir geçer.
- Psikoloji bağlantısı **hakemli** yayına dayanır, `https://doi.org/...` ile verilir. DOI Crossref'te kontrol edilir; uydurma DOI reddedilir.
- Bulgu abartılmaz: ilişkisel bulgu için "ilişkili / ortalamada" denir. Replikasyonu başarısız bulgu kullanılmaz (güç pozu, ego tükenmesi vb.).
- Rivayet ve mit için birincil kaynağın çevrimiçi metni verilir (Perseus, Wikisource, LacusCurtius).

**Biçim**
- `onScreenText` en fazla 7 kelime.
- `caption` şu sırayla yazılır:
  1. kancanın tekrarı
  2. 1-2 cümle değer
  3. `Kaynak: ...` satırı
  4. son satır: `Seslendirme yapay zekâ ile üretildi.`
- En fazla 5 Türkçe hashtag.
- Başka hesapların metni, başlığı ya da kurgusu kopyalanmaz.

**Çizim (`artBrief` ve `sahne`)**
- `artBrief` sahnenin tek cümlelik tarifidir. Onu kodla çizdiren alan `sahne`dir (Sahne Kutusu, `packages/video/src/formats/hikaye-anlatimi/Sahne.tsx`): öğe listesi, isteğe bağlı `kamera` ve `planlar`.
  - **Deniz:** `deniz`, `gunes`, `bulut`, `firtina`, `dag`, `gemi`, `ada`, `kayalik`, `tahta`, `siren`, `notalar`.
  - **Kara ve iç mekân:** `zemin`, `kuvet` (hamam; `dolu` 0-1, 0,92 üstü taşar), `masa` (üstüne `ic` ile eşya), `cadir`, `kandil` (`dolu` = alev), `defter` (satırlar sırayla yazılır), `ayna`, `raf`, `agac`, `nehir`, `harita`, `bayrak`.
  - **Eşyalar:** `ekmek`, `kadeh`, `elma`, `kalkan`, `tac`, `kumsaati`, `parsomen`. `altin: true` ile altına döner (Midas).
  - **Kişi (`denizci`):** `poz` = dik, isaret, balmumu, ip, korku, cabala, bas, kollar, uzat, yaz, tut, yika; `yuz` = sakin, ciddi, agir, korku, sevinc, uzgun, ofke; `renk` = bordo, kum, yesil, mavi, mor; `tacli` (kral), `sakal`, `duman` (öfke), `tutar` (elindeki eşya), `egim` (eğilme).
  - Çizimi kare kare görmek için: `SahneKontrol` kompozisyonu (her sahne × 4 zaman bir sayfada), `npx remotion still src/index.ts SahneKontrol cikti.png --props=kontrol.json --frame=0`; `kontrol.json` = `{ "satirlar": [{ "id", "sahne" }], "zamanlar": [0.3, 1.6, 3, 4.5] }`.
- `sahne` yoksa genel parşömen çizimi (`yazi`) çıkar ve uzun sahneler "değişimsiz sahne" uyarısı alır. Yeni hikâyeler `sahne` ile yazılır; kütüphanede olmayan bir öğe gerekirse önce kütüphane genişletilir.
- Aynı mekân ve karakter sahneler arasında aynı konumda kalır (örnek: gemi x=480, y=640); kamera değişir, dünya değişmez.

## Otomatik kontroller (`packages/pipeline/src/checks.ts` → `scriptChecks`)
`npm run havuz` ekleme/doğrulama sırasında ⚠ olarak gösterir, günlük üretimde video kontrol listesine girer:
- **kanca süresi** ≤ 2,5 sn, **kanca kelime sayısı** ≤ 6
- **değişimsiz sahne**: planı olmayan ya da planlar arası 4 sn'den uzun hikâye sahnesi
- **ders süresi** ≤ 6 sn

## Dersler (ilk videolardan sonra buraya eklenecek)
- _Henüz yayın yok._
