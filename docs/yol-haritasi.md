# Yol haritası: ele alınacaklar

Henüz yapılmamış, kararı sonraya bırakılan işler. Her maddede neden beklediği ve ne zaman açılacağı yazılı.

## Çalışma

### Karma tekrar (interleaving)
- **Ne:** Kalıcı'da birden çok dersin kavramlarını karıştıran tekrar oturumu. Benzer problem türlerini ayırt etmeyi öğretir; özellikle matematik ve fen için etkili (Rohrer & Taylor 2007; Brunmair & Richter 2019 meta-analizi). Birbirine benzemeyen içerikte (ör. kelime ezberi) etkisi küçük.
- **Neden bekliyor:** Karıştıracak en az 2–3 aktif ders gerekiyor.
- **Şimdi yapılması gereken:** Yok. Kalıcı kavramları zaten derse bağlı tutuyor (course_id); karma oturum sonradan bu bilgiden kurulabilir.
- **Ne zaman:** 3 veya daha fazla ders aynı dönemde düzenli çalışılınca.

### Üstbiliş ve kalibrasyon
- **Ne:** "Bildiğimi sanıyorum" ile "gerçekten biliyorum" arasındaki farkı göstermek. Öğrenciler kendilerine sistematik olarak fazla güveniyor (Dunlosky & Rawson 2012).
- **Durum:** Kalıcı her cevapta güveni zaten soruyor (yüksek / orta / düşük; `srs.js` içinde `conf`), ama bu bilgi yalnızca cihazda kalıyor; Günlük'e yalnızca cevap ve doğru sayısı geliyor.
- **Gereken:** Kalıcı'nın eşitlemesi (`public/kalici/js/gunluk-sync.js`) oturum başına güven dağılımını da göndersin (ör. yüksek güvenle verilip yanlış çıkan cevap sayısı). Günlük'te ders kartında "Emin olduğun cevapların %82'si doğru" gibi tek satır.

### Molalar
- **Ne:** Kendine Gel'de mola zaten var. Planlı (sabit aralıklı) molalar, kendiliğinden verilen molalarla benzer verim ama daha iyi ruh hali ve daha az yorgunluk sağladı (Biwer ve ark. 2023).
- **Gereken:** Kendine Gel'in eşitlemesi mola sayısını ve süresini de göndersin; Günlük'te "bloklarının %X'inde planlı mola verdin" ve mola verilen bloklarla verilmeyenlerin odak oranı karşılaştırması.

### Dikkat dağılmalarının türü
- **Ne:** Dağılmaları iç (düşünce, sıkılma) / dış (telefon, ses, biri) diye ayırmak; haftalık örüntü.
- **Gereken:** Kendine Gel'de dağılma kaydına tek dokunuşla tür seçimi.

## Kişisel örüntüler

- **Sorun:** Kişisel veride her şey birbirine bağlı (uyku, sınav haftası, hastalık, hava). İki değişken arasında görünen ilişki çoğu zaman üçüncü bir şeyden gelir; az veride rastlantı da ilişki gibi görünür.
- **Gerçekçi yol:**
  1. En az 8 hafta veri birikmeden hiçbir şey gösterme.
  2. Yalnızca önceden seçilmiş birkaç soru (ör. "7 saatten az uyuduğum günlerde odak oranım", "spor yaptığım günlerde odak oranım"), her biri için iki grubun ortalaması, gün sayısı ve belirsizlik aralığı. Aralık sıfırı kapsıyorsa "fark yok gibi" yaz.
  3. Her zaman "ilişki, neden değil" notu.
  4. Daha güvenilir yol: kişisel deney (n-of-1). Kişi bir şeyi 2 hafta yapar, 2 hafta yapmaz, sonra tekrar (ABAB). Uygulama yalnızca dönemleri işaretler ve sonuçları karşılaştırır.
- **Ne zaman:** Uyku kaydı ve haftalık özet birkaç ay veri biriktirdikten sonra.
