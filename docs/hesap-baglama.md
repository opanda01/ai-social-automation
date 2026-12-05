# Instagram hesabını bağlama (ücretsiz)

Yeni Meta uygulamalarında panel şu uyarıyı gösterebilir:

> API setup with Instagram login is not available for newer apps. Your app uses API setup with Unified login instead.

Bu durumda uygulamayı **işletme portföyüne** bağlayın ve token'ı işletme hesabından alın. Ayrıca doğrulama yapmadan çalıştı (`npm run hesap` başarılı). Aşağıdaki "Instagram login" menü adımları eski uygulamalar içindir.

## 1. Hesabı profesyonele çevir (her hesap için)
Instagram → Ayarlar → **Hesap türü ve araçlar** → **Profesyonel hesaba geç** → *İçerik Üretici* (veya *İşletme*).

## 2. Meta uygulaması (bir kez)
1. https://developers.facebook.com → Meta geliştirici hesabı aç (ücretsiz).
2. **Uygulama oluştur** → kullanım durumu: **"Instagram'daki mesajları ve içeriği yönet"**.
3. Yeni uygulama: uygulamayı **işletme portföyüne** bağla; Instagram hesapların da Meta hesabına bağlı olsun (Facebook hesabıyla giriş yaparak).
   Eski uygulama: sol menü → **Instagram API with Instagram login** → **API setup**.
4. İzinler: `instagram_business_basic`, `instagram_business_content_publish`, `instagram_business_manage_insights`.
5. Uygulama **Geliştirme** modunda kalabilir; kendi hesaplarımız için inceleme gerekmez.

## 3. Token al ve bağla (her hesap için)
Yeni uygulamada token'ı işletme hesabından al ve 3. adıma geç. Eski uygulamada:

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
