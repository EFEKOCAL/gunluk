# Günlük

Kişisel günlük takip uygulaması (PWA). Şimdilik kilo takibi var. Supabase e-posta/şifre girişi kullanır

## Yerelde çalıştırma



## Yayın

`main` dalına push edilince GitHub Actions siteyi GitHub Pages'e yayınlar: https://efekocal.github.io/gunluk/

Gerekenler: repo Settings > Pages > Source: "GitHub Actions"; Settings > Secrets and variables > Actions > Variables altında `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` değişkenleri.
