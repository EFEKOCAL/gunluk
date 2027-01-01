# Tasarım yönü

Günlük'ün görünüş kuralları. Yeni ekran yazarken ve bir sayfayı değiştirirken buna uyulur. Kaynak: `src/styles.css`.

Değişmeyenler: sakin ve göz yormayan renkler, varsayılan yumuşak koyu tema, nötr gri açık tema, Newsreader başlıklar, tek yeşil vurgu, yalnızca token'lar. Kırmızı yalnızca gerçek hata, aşım ya da ağrı için. Tek kelimeyle anlaşılmayan terimin altına küçük açıklama yazılır.

Bir ekranı eskiten şey rengi değil, her şeyin aynı ağırlıkta durmasıdır. İlk soru: bu ekranda ilk görülecek tek şey ne?

## Tipografi

| Rol | Ölçü | Sınıf |
|---|---|---|
| Ana sayı | 2.5rem, serif 400 | `.big` |
| Sayfa ve öne çıkan başlık | 1.75rem, serif | `h1`, üst çubuk |
| Kart başlığı | 1.25rem, serif 500 | `.card > h2` |
| Orta sayı | 1.25rem, serif | `.deger`, `.karo .v`, `.stats dd` |
| Gövde | 1rem | |
| İkincil | .875rem, soluk | `.muted small`, `.alt` |
| Açıklama, eksen, etiket | .75–.8rem, soluk | `.aciklama`, `.stats dt` |

- 12 pikselin altına inilmez. Soluk metne ayrıca `opacity` verilmez (kontrast 4,5'in altına düşer).
- Büyük harfli ve mono etiket yok. Kart başlığına satır içi `fontSize` verilmez.
- Birim sayıdan küçük ve soluktur: `<p className="big">79,3 <small>kg</small></p>`.

## Boşluk ve yüzey

- Adımlar: 4, 8, 12, 16, 24, 32 px. Kart içi 16 (geniş ekranda 20), kartlar arası 12.
- Üç yüzey: `--bg` zemin, `--card` kart, `--raised` ikincil düğme ve sekme zemini. `--track` çubukların boş kısmı, `--secili` bölümlü sekmede seçili parça.
- Kartta kenarlık ve gölge yok; ton farkı ayırır. `--border` yalnızca satır arası çizgi ve ızgara içindir.
- Köşe: kart 16, düğme ve alan 12, küçük öğe 8.
- Kart içinde kart açılmaz. Alt grup gerekiyorsa çizgi ya da boşluk kullanılır.

## Kalıplar

| Kalıp | Sınıf | Ne zaman |
|---|---|---|
| Öne çıkan kart | `.card.one-cikan` + `.ust-etiket` + `h1` + `.cta` | Ekranda en çok bir tane: "şimdi ne yapacağım" |
| Kart başlığı + sağda değer | `.kart-bas` | Başlığın yanında toplam ya da bağlantı |
| Ölçü karosu | `.karolar` > `.karo` (`.k`, `.v`, `.s`) | 2–4 kısa ölçü, dokununca ayrıntı |
| Ölçü satırı | `.olcu-satir` | Ad, değer / hedef, altında ince çubuk |
| Araç satırı | `.satirlar` > `.satir` | İkon, ad, kısa açıklama, sağda ok |
| Liste | `.list` | Kayıtlar; en az 48 px satır. Uzunsa ilk 7–8 satır + "Tümünü göster" |
| İki sütun | `.duzen` (iki `div`) | 1000 px üstünde yan yana, telefonda alt alta |

## Düğme ve sekme

- Dolu yeşil (`button.primary`, `.cta`) ekrandaki asıl eylemdir. Öneri kartı ya da form başına bir tane.
- `button.primary.small` açık yeşil zeminlidir: satır içi olumlu eylem.
- Düz `button` tonlu ve kenarlıksızdır. `.linkbtn` ve bağlantılar altı çizgisiz yeşildir; yalnızca cümle içindeki bağlantının altı çizilir.
- Listedeki "Sil" soluk durur, üstüne gelince ya da odaklanınca kırmızılaşır.
- `.ranges` bölümlü sekmedir (2–7 kısa seçenek, tek satır). `.ranges.wrap` ve `.chips` süzgeçtir, satır atlayabilir.
- Dokunma alanı en az 40 px, asıl eylemde 48 px.

## Grafik

- Eksen çizgisi ve işaret çizgisi yok; yalnızca yatay ince kılavuz. Bu, `styles.css` ile bütün recharts grafiklerine uygulanır.
- Eğilim 2,5 px yeşil çizgi; ham ölçümler soluk nokta (`--chart-daily`). Tek seriye gösterge konmaz.
- Birim eksende tekrarlanmaz; başlıkta ya da ipucu kutusunda yazar.
- İpucu kutusu: `<Ipucu baslik="…">` (`src/components/Ipucu.tsx`).
- İki farklı ölçek aynı grafiğe konmaz. Yedi günlük küçük çubuk için `.hafta-cubuk`.
- Çubuk (`Progress`) yalnızca hedefi olan ölçüde kullanılır.

## Geniş ekran (1200 px üstü)

Kartlar enine uzatılmaz; birlikte okunması gereken veriler yan yana gelir. Eşik `src/genis.ts` ve `styles.css`'te aynıdır, altında telefon düzeni sürer.

- Sütun sırası bir soruyu izler: karar → dayanağı → ham kayıt. Spor › Bugün: ne koşayım, neden bu mesafe, son günlerde ne yaptım.
- Dış yük (süre, km) ile iç yük (nabız) aynı hafta ekseninde alt alta durur; kaydı olmayan hafta boş kalır, atlanmaz.
- Haritada tendon ve kemik, kas ve kalpten ayrı gruptadır: uyum hızları farklıdır.
- Aktivite listesi geniş ekranda tablodur; aynı ölçü hep aynı sütunda, sayılar sağa dayalı.
- Metin satırı en çok 70 karakter.
- Gün: ne yapacağım | bugün ne oldu | dinlenme ve son 7 gün. Uyku, ders, spor ve yemek aynı günün satırında durur; ayrı ayrı grafiklerde ilişki görülmez (Li, Dey, Forlizzi 2010).
- Yemek: bugünün toplamı | öğünler | son 7 gün. Diyetisyen tek öğüne değil haftaya bakar (Chung ve ark. 2024). Öğün başlığında protein de yazar: dağılım toplam kadar önemlidir (Schoenfeld ve Aragon 2018).
- Çalışma: şimdi | sınavlar | araçlar. Yalnızca veri gösteren panel eyleme dönüşmez; asıl düğme hep ilk sütundadır (Nadine ve ark. 2026).
- Ders durumu: liste | seçili ders | plan. Telefonda ayrıntı satırın altında açılır.
- Tablo: `src/components/YediGun.tsx`. Kaydı olmayan gün "–", yeşil yalnızca hedef tutunca; tutmayan gün işaretlenmez.
- Kalıp: kök `.genis`, içinde `.sutunlar` ve sayfanın kendi ızgarası. "Nasıl çalışıyor" okuma metnidir, dar kalır.

## Gezinme

- Üst çubuk sayfanın adını yazar. Alt sayfada ad, bir üst sayfaya dönen bağlantıdır (`src/App.tsx`, `baslik`). Sayfa içine ayrıca "← Geri" konmaz.
- Telefonda altta ikon ve ad; 900 px üstünde aynı gezinme üst çubuğun ortasına geçer.
- Ders kaynakları ayrı sekmedir (Dersler, misafirde yok). Süren blok arkada yaşar; üst çubuktaki düğme (`BlokCipi`) bloğu mini pencerede açar, sayfadan çıkılmaz (`OdakFrame`, stili `gunluk-theme.css` `data-mini`). Kalan süre dakikayla yazılır, saniye saymaz.
- Çalışma'nın girişi yereldir. Araçlar oradan tek tek açılır; gömülü Odak kendi menüsünü gizler (`data-gomulu`).
- Takvim üst çubuktaki ikondan açılır; alt gezinmede yer yok. Izgara FullCalendar 7 (MIT), renkleri `src/pages/takvim.css`'te token'lara bağlı; araç çubuğu ve form bizim. Yeni tür: `src/data/takvim.ts` `TURLER` + `.tur-…` rengi.
- İkonlar `src/components/Ikon.tsx`: 24'lük ızgara, tek çizgi kalınlığı.

## Hareket

Basma ve sekme 150 ms, çubuk dolması 400 ms. Giriş animasyonu, sayı sayma, kutlama yok. `prefers-reduced-motion` hepsini kapatır.

## Bilinçli olarak yapılmayanlar

Halka, puan, seri, rozet; gradyan ve renkli gölge; saf siyah zemin; ölçü başına ayrı renk; yalnızca ikonlu gezinme; masaüstünde kenar çubuğu (ders kaynaklarının tam genişlik okumasını daraltır).
