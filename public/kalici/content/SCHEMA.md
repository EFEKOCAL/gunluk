# İçerik şeması

Motor derse bağımsızdır; her ders `content/<ders>/` altında, her harita ayrı bir JSON dosyasıdır.

## Ders listesi (`content/courses.json`)

```jsonc
{
  "courses": [
    { "id": "isletim-sistemleri", "title": "İşletim Sistemleri", "code": "BLM3003",
      "maps": ["ch01/harita-1"] }     // content/<id>/<harita>.json, sırayla
  ]
}
```

İsteğe bağlı `"exam": "YYYY-AA-GG"`: sınav günü. Verilirse hiçbir kavramın tekrarı sınavı aşmaz; sınavdan önceki son 3 güne her kavramdan bir tekrar düşer.

Yeni harita yazınca buradaki `maps` dizisine eklenir; eklenmeyen harita menüde görünmez.

## Harita dosyası

```jsonc
{
  "course": "isletim-sistemleri",
  "chapter": 1,
  "map": 1,
  "title": "…",
  "source": "ch01_TR.pdf",
  "slides": "1.13 – 1.37",
  "nodes": [ /* 10–15 düğüm */ ]
}
```

## Düğüm (kavram atomu)

| Alan | Anlamı |
|---|---|
| `id` | Harita içinde benzersiz kısa ad |
| `title`, `en` | Türkçe ve İngilizce adı |
| `short` | Haritada düğümün altında görünen kısa ad (en fazla ~14 karakter) |
| `slides` | Kaynak slaytlar |
| `curiosity` | Haritada görünen merak sorusu (cevabı vermez) |
| `prereq` | Ön koşul düğümlerin `id`'leri (haritadaki oklar) |
| `unlock` | Kaçıncı oynanışta açılır (1, 2, 3…) |
| `analogy` | İsteğe bağlı benzetme; sadece ilk karşılaşmada gösterilir, ustalaştıkça kaybolur |
| `visual` | İsteğe bağlı görsel: `{ "id", "note" }`; yoksa `null` |
| `teach` | Ön tahminden sonra gösterilen kısa öğretim metni (HTML) |
| `items` | Zorluk merdivenindeki sorular |

## Soru (merdiven basamağı)

`level` kolaydan zora:

| `level` | Basamak |
|---|---|
| `pretest` | Ön tahmin (öğretimden önce, yanlış cezasız) |
| `recognize` | Tanıma (seçmeli, doğru/yanlış) |
| `cued` | İpuçlu hatırlama (boşluk doldurma) |
| `recall` | Serbest hatırlama |
| `apply` | Yeni bir duruma uygulama |
| `why` | Neden sorusu |
| `errorhunt` | Hata avı: hatalı ifadeyi bul |
| `explain` | Sesli anlatım (Feynman) |

`type`:

| `type` | `ans` biçimi | Ek alanlar |
|---|---|---|
| `mc` | doğru seçeneğin sırası (0'dan) | `opts`, isteğe bağlı `miss` (yanlış seçenek → açıklama) |
| `tf` | `true` / `false` | |
| `fill` | kabul edilen cevaplar dizisi | |
| `order` | doğru sıradaki öğeler dizisi | |
| `classify` | `{ "öğe": "sınıf" }` | `classes` |
| `open` | yok | `keypoints` (cevapta olması gereken noktalar) |

## Kaynak kuralı

Temel kaynak ders PDF'idir. PDF bir kavramı yeterince anlatmıyorsa güvenilir kaynaklardan (Silberschatz 10. baskı, OSTEP, Tanenbaum) **lisans düzeyinde** ekleme yapılır; uzman ayrıntısına girilmez. Slaytta olmayan her bilgi `src: "book"` ile işaretlenir ki kullanıcı sınav kapsamını ayırt edebilsin.

## Terim kuralı

Teknik terimler İngilizce yazılır, Türkçesi parantez içinde verilir: `interrupt (kesme)`, `stack (yığın)`. Parantez, terimin başlıkta ve öğretim metninde ilk geçtiği yerde kullanılır; sonra terim yalnız İngilizce geçer, Türkçe ek kesme işaretiyle eklenir (`interrupt'ı`, `stack'e`). Boşluk doldurmada `ans` dizisinin ilk elemanı İngilizce terimdir, Türkçesi de kabul edilir.

## Ortak alanlar

Her soruda: `id`, `level`, `type`, `q`, `why` (cevaptan sonraki açıklama). İsteğe bağlı: `hint` (ipucu), `src` (`"slide"` ya da slaytta olmayan bilgi için `"book"`).
