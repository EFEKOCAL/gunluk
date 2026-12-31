/*
 * pdf.js — "Slide01_BPII.pdf · slayt 7–13" etiketini hocanın dosyasını o slaytta açan bağlantıya çevirir.
 *
 * Dosyalar herkese açık sitede durmaz: Supabase'de özel 'ders-pdf' deposunda, <kullanıcı>/<ders>/<dosya> yolundadır.
 * Etiketteki ad → dosya eşlemesi courses.json'da dersin `pdf` alanındadır. Süreli adresleri gunluk-sync.js alır (L.pdf.yukle);
 * adresi olmayan etiket (misafir, bağlantı yok, dosya yüklenmemiş) düz yazı kalır.
 */
(function (L) {
  'use strict';
  let adres = {};   // '<ders>/<dosya>' → süreli adres

  /** Etiketin metni değişmez: slayt araması (ara.js) onu okuyor. */
  function bagla(c, article) {
    if (!c.pdf) return;
    article.querySelectorAll('.rd-src').forEach((x) => {
      const parcalar = x.textContent.split('; ');
      const url = parcalar.map((p) => adres[c.id + '/' + c.pdf[p.split(' · slayt ')[0]]]);
      if (!url.some(Boolean)) return;
      x.replaceChildren(...parcalar.flatMap((p, i) => {
        let el = p;
        if (url[i]) {
          el = document.createElement('a');
          const [ad, slayt] = p.split(' · slayt ');
          el.href = url[i] + (/\.docx$/.test(ad) ? '' : `#page=${parseInt(slayt, 10) || 1}`);   // Word dosyasının sayfaları PDF'te kayar: baştan açılır
          el.target = '_blank';
          el.rel = 'noopener';
          el.title = "Hocanın PDF'ini bu slaytta aç";
          el.textContent = p;
        }
        return i ? ['; ', el] : [el];
      }));
    });
  }

  /** Bölüm listesi: bölümde adı geçen dosyalar, baştan açılan bağlantı olarak. */
  function liste(c, kutu, r) {
    if (!c.pdf) return;
    const adlar = new Set([...r.pages.map((p) => p.html).join('').matchAll(/<div class="rd-src">([^<]*)</g)]
      .flatMap((m) => m[1].split('; ').map((p) => p.split(' · slayt ')[0])));
    kutu.replaceChildren(...[...adlar].filter((ad) => adres[c.id + '/' + c.pdf[ad]]).map((ad) => {
      const a = document.createElement('a');
      a.href = adres[c.id + '/' + c.pdf[ad]];
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = ad.replace(/\.(pdf|pptx|docx|html)\b/, '').replace(/_/g, ' ');
      return a;
    }));
  }

  L.pdf = {
    bagla,
    liste,
    /** yeni: { '<ders>/<dosya>': adres }. Açık sayfadaki etiketler de yenilenir. */
    yukle(yeni) { adres = yeni; window.dispatchEvent(new Event('ders-pdf')); },
  };
})(window.L = window.L || {});
