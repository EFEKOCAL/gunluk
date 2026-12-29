/*
 * bolum.js — Hocanın bölümleri. courses.json'da `bolumler` olan derste ders sayfası önce bölümleri gösterir,
 * anlatımlar bölümün içinde 2.1, 2.2 diye numaralanır: #/<ders>/bolum/<n>.
 * İçerik dosyalarındaki düz numaralar (Bölüm 6) yüklenirken çevrilir (Bölüm 2.1), dosyalar değişmez.
 */
(function (L) {
  'use strict';
  /* Yeni sayının son rakamına göre ek: 2.1'in, 2.2'nin, 2.3'ün. */
  const EK = {
    1: { in: 'in', e: 'e', i: 'i', d: 'de' }, 2: { in: 'nin', e: 'ye', i: 'yi', d: 'de' }, 3: { in: 'ün', e: 'e', i: 'ü', d: 'te' },
    4: { in: 'ün', e: 'e', i: 'ü', d: 'te' }, 5: { in: 'in', e: 'e', i: 'i', d: 'te' }, 6: { in: 'nın', e: 'ya', i: 'yı', d: 'da' },
    7: { in: 'nin', e: 'ye', i: 'yi', d: 'de' }, 8: { in: 'in', e: 'e', i: 'i', d: 'de' }, 9: { in: 'un', e: 'a', i: 'u', d: 'da' },
  };
  function ek(no, s) {
    const t = EK[no.slice(-1)];
    if (!t) return s;
    if (/^[dt][ae]/.test(s)) return t.d + s.slice(2);
    if (/^n?[iıuü]n$/.test(s)) return t.in;
    if (/^y?[ea]$/.test(s)) return t.e;
    if (/^y?[iıuü]$/.test(s)) return t.i;
    return s;
  }

  /** Anlatımın bölümdeki yeri: { n: bölüm, no: '2.1' }; bölüm dışındaysa null. */
  function yer(c, key) {
    for (const [i, b] of ((c && c.bolumler) || []).entries()) {
      const j = b.okuma.indexOf(key);
      if (j >= 0) return { n: i + 1, no: `${i + 1}.${j + 1}` };
    }
    return null;
  }

  /** Yüklenen içerikte "Bölüm 6'nın" → "Bölüm 2.1'in", "Bölüm 1–2" → "Bölüm 1.1–1.2". */
  function cevir(c, veri) {
    if (!c || !c.bolumler) return veri;
    const no = (x) => { const y = yer(c, 'ch' + x.padStart(2, '0')); return y && y.no; };
    const metin = (s) => s.replace(/Bölüm (\d{1,2})(?:–(\d{1,2}))?(?![\d.]\d)(?:(['’])([a-zçğıöşü]+))?/g, (m, a, b, t, s2) => {
      const x = no(a), y = b && no(b);
      if (!x || (b && !y)) return m;
      return `Bölüm ${x}${y ? '–' + y : ''}${s2 ? t + ek(y || x, s2) : ''}`;
    });
    const gez = (v) => (typeof v === 'string' ? metin(v) : Array.isArray(v) ? v.map(gez)
      : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, gez(x)])) : v);
    const v = gez(veri);
    // Hiçbir bölüme girmeyen anlatım (Sınava Hazırlık) numarasız adıyla görünür.
    const ad = /^Bölüm \d+: (.+)$/.exec(v.name || '');
    return ad ? { ...v, name: ad[1], title: ad[1].replace(/ \([^()]*\)$/, '') } : v;
  }

  L.bolum = { yer, cevir };
})(window.L = window.L || {});
