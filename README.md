# Günlük

Kişisel günlük takip uygulaması (PWA): kilo ve ölçü, yemek, su, uyku, spor, ders blokları, okuma ve günlük hedefler.

## Dene

https://efekocal.github.io/gunluk/ adresini aç; "Misafir modunda örnek verilerle başlat"ı seç; giriş gerekmez. Örnekler uydurmadır, "Kendi kaydıma başla" ile boş sayfaya geçilir. Misafirin kayıtları yalnızca kendi tarayıcısında durur.

Strava bağlantısı ve ders kaynakları yalnızca site sahibinin hesabında çalışır; misafirde Çalışma bölümü odak bloğu ve geçmişinden oluşur.

## Yerelde çalıştırma

`.env.example` dosyasını `.env.local` adıyla kopyalayıp doldur, sonra `npm install` ve `npm run dev`.

## Yayın

`main` dalına push edilince GitHub Actions siteyi GitHub Pages'e yayınlar: https://efekocal.github.io/gunluk/

Gerekenler: repo Settings > Pages > Source: "GitHub Actions"; Settings > Secrets and variables > Actions > Variables altında `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` değişkenleri.
