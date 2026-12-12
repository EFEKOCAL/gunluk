# Günlük

Kişisel günlük takip uygulaması (PWA). Şimdilik kilo takibi var. Supabase e-posta/şifre girişi kullanır; kullanıcı Supabase panelinden elle oluşturulur.

## Yerelde çalıştırma

1. Supabase SQL Editor'de `supabase/schema.sql` dosyasını çalıştırın.
2. `npm install`
3. `.env.example` dosyasını `.env.local` olarak kopyalayıp `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` değerlerini doldurun.
4. `npm run dev`

## Yayın

`main` dalına push edilince GitHub Actions siteyi GitHub Pages'e yayınlar: https://efekocal.github.io/gunluk/

Gerekenler: repo Settings > Pages > Source: "GitHub Actions"; Settings > Secrets and variables > Actions > Variables altında `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` değişkenleri.
