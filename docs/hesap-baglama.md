# Instagram hesabını bağlama (ücretsiz)

"Instagram API with Instagram Login" yolunu kullanıyoruz. Bu yolda Facebook Sayfası gerekmez.

## 1. Hesabı profesyonele çevir (her hesap için)
Instagram → Ayarlar → **Hesap türü ve araçlar** → **Profesyonel hesaba geç** → *İçerik Üretici* (veya *İşletme*).

## 2. Meta uygulaması (bir kez)
1. https://developers.facebook.com → Meta geliştirici hesabı aç (ücretsiz).
2. **Uygulama oluştur** → kullanım durumu: **"Instagram'daki mesajları ve içeriği yönet"**.
3. Sol menü → **Instagram API with Instagram login** → **API setup**.
4. İzinler: `instagram_business_basic`, `instagram_business_content_publish`, `instagram_business_manage_insights`.
5. Uygulama **Geliştirme** modunda kalabilir; kendi hesaplarımız için inceleme gerekmez.

## 3. Token al ve bağla (her hesap için)
1. API setup → **Generate access tokens** → **Add account** → Instagram hesabıyla giriş yap.
   - Davet istenirse: Instagram → Ayarlar → Uygulamalar ve web siteleri → **Test kullanıcısı davetleri** → kabul et.
2. **Generate token** → token'ı kopyala.
3. **Kendi terminalinizde** (sohbete yapıştırmayın):
   ```
   npm run db:up
   npm run db:migrate
   npm run hesap -- --nis psikoloji
   ```
   Token'ı yapıştırın (ekranda görünmez). Araç şunları yapar: hesabı okur, profesyonel olduğunu ve yayın izni olduğunu kontrol eder (yayın yapmaz), token'ı şifreleyip kaydeder.
4. Kontrol: `npm run hesap -- --listele`

Token 60 gün geçerlidir; worker'daki günlük iş süresi bitmeden yeniler.
