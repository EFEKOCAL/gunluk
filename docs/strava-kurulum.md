# Strava kurulumu

Aktiviteler Strava'dan otomatik gelir: bir kez bağlanırsın, geçmiş içe aktarılır, sonra webhook ile yenileri kendiliğinden eklenir.

## 1. Strava uygulaması

https://www.strava.com/settings/api adresinde uygulama oluştur:

- **Authorization Callback Domain:** `efekocal.github.io` (yerelde denemek için ayrıca `localhost`; Strava tek alan adı alır, ikisi gerekirse biri sırayla değiştirilir)
- Client ID ve Client Secret değerlerini not et (secret'ı sohbete ya da koda yazma).

## 2. Veritabanı

`supabase/schema.sql` dosyasını SQL Editor'de yeniden çalıştır (en sondaki Strava bölümü `strava_tokens` ve `activities` tablolarını ekler).

## 3. Edge Function secret'ları

Supabase panelinde Edge Functions > Secrets (ya da CLI ile `npx supabase@latest secrets set --project-ref jaqqapwfmhfjdkdipijw ...`):

- `STRAVA_CLIENT_ID`
- `STRAVA_CLIENT_SECRET`
- `STRAVA_VERIFY_TOKEN` (kendi seçtiğin rastgele bir metin)

- `STRAVA_ADMIN_USER_ID`: senin Supabase kullanıcı id'n (Authentication > Users). `strava-subscribe` yalnızca bu kullanıcıya açıktır.
- `STRAVA_SUBSCRIPTION_ID`: abonelik oluşturulduktan SONRA (5. adım) dönen abonelik `id` değeri. Bu tanımlıysa webhook yalnızca bu aboneliğin olaylarını işler; tanımlanana kadar kontrol atlanır.

`SUPABASE_URL` ve `SUPABASE_SERVICE_ROLE_KEY` Supabase tarafından otomatik sağlanır.

## 4. Deploy

```
npx supabase@latest functions deploy strava-auth --project-ref jaqqapwfmhfjdkdipijw
npx supabase@latest functions deploy strava-subscribe --project-ref jaqqapwfmhfjdkdipijw
npx supabase@latest functions deploy strava-webhook --project-ref jaqqapwfmhfjdkdipijw --no-verify-jwt
```

## 5. Webhook aboneliği (tek seferlik)

`strava-webhook` deploy edildikten sonra, giriş yapmış bir kullanıcı JWT'siyle `strava-subscribe` fonksiyonunu çağır (ör. tarayıcı konsolunda uygulama açıkken):

```js
await supabase.functions.invoke('strava-subscribe', { body: { action: 'create' } })
```

Zaten abonelik varsa yenisini oluşturmaz; mevcutları görmek için `{ action: 'list' }`. Strava bir uygulama için tek abonelik izin verir. Dönen abonelik `id` değerini `STRAVA_SUBSCRIPTION_ID` secret'ı olarak kaydet (fonksiyonu yeniden deploy etmek gerekmez; secret değişince sonraki çağrılarda geçerli olur).

## 6. Ön yüz

GitHub deposunda Settings > Secrets and variables > Actions > Variables bölümüne `VITE_STRAVA_CLIENT_ID` (Client ID) ekle, ardından yayını yeniden çalıştır. Yerelde `.env.local` içine aynı değişkeni yaz.

Sonra uygulamada Spor sekmesinden "Strava'yı bağla" butonuna bas.
