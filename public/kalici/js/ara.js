/*
 * ara.js — Ders içinde konu arama: kelime, sıralı kelimeler ya da cümle → bölüm, slayt, sayfa ve tam konum.
 *
 * Arama birimi anlatım sayfasındaki parçadır (section.rd-u). Sayfa metni extract + fold ile sadeleştirilir;
 * sonuç bağlantısı bu sade metindeki aralıkları taşır: #/<ders>/okuma/<chNN>/<sayfa>/<s-e,s-e>.
 * Aynı iki işlev ekrandaki sayfada da çalıştığı için eşleşen yer orada bulunup işaretlenir.
 * İki dilli karşılıklar ("sınırlı bekleme" = "bounded waiting") anlatımlardaki "Terim (karşılık)" kalıplarından çıkar.
 *
 * Kademeler: A tam ifade · B karşılıklarıyla tam ifade · C bütün kelimeler · D (ancak diğerleri boşsa) en yakın yerler.
 *
 * Slayta git: İçindekiler panelindeki numara alanı. Ders boyunca bütün .rd-src etiketlerinden slayt dizini kurulur;
 * bağlantı #/<ders>/okuma/<chNN>/<sayfa>/u<N> (sayfadaki N. parça).
 */
(function (L) {
  'use strict';

  const ILK = 15;           // ilk gösterilen sonuç sayısı
  const ARALIK = 8;         // bağlantıdaki en çok eşleşme aralığı
  const VARYANT = 40;       // karşılıklarla üretilen en çok sorgu
  const BLOK = /^(P|LI|DIV|H[1-6]|TR|TD|TH|THEAD|TBODY|PRE|BLOCKQUOTE|SUMMARY|DETAILS|SECTION|BR|UL|OL|TABLE|HR)$/;
  const DOLGU = new Set('ile ve veya bir bu icin da de the of with and a in to'.split(' '));
  const GENEL = new Set(['ornek', 'soru', 'tuzak', 'not', 'cozum', 'cevap', 'ozet', 'fikir', 'adim', 'kural', 'sonuc', 'dikkat',
    'devam', 'yani', 'ek', 'ek bilgi', 'hocanin sorusu', 'sinav notu', 'cozumlu ornek', 'tanim', 'senaryo', 'neden', 'nasil', 'evet', 'hayir', 'and', 'or', 'vs', 'orn']);

  /** DOM'u sırayla gezip düz metni ve metin düğümlerinin yerlerini çıkarır. .rd-src metne girmez.
   *  units: her section.rd-u için { start, end, src, head: [s, e] | null }. */
  function extract(root) {
    let text = '';
    const nodes = [], units = [];
    let unit = null;
    const ayir = () => { if (text && !text.endsWith(' ')) text += ' '; };
    (function gez(el) {
      for (const n of el.childNodes) {
        if (n.nodeType === 3) { nodes.push({ node: n, start: text.length }); text += n.nodeValue; continue; }
        if (n.nodeType !== 1) continue;
        const cls = ' ' + (n.getAttribute('class') || '') + ' ';
        if (cls.includes(' rd-src ')) { if (unit && !unit.src) unit.src = n.textContent.trim(); ayir(); continue; }
        const blok = BLOK.test(n.nodeName);
        if (blok) ayir();
        const yeni = !unit && cls.includes(' rd-u ');
        if (yeni) units.push(unit = { start: text.length, end: 0, src: '', head: null });
        const bas = text.length;
        gez(n);
        if (unit && !unit.head && /^H[234]$/.test(n.nodeName)) unit.head = [bas, text.length];
        if (yeni) { unit.end = text.length; unit = null; }
        if (blok) ayir();
      }
    })(root);
    return { text, nodes, units };
  }

  const harf = new Map();   // tek karakter → sade karşılığı (' ' ayırıcı, '' yok sayılır)
  function sade(c) {
    let s = harf.get(c);
    if (s === undefined) {
      const d = c.toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i');
      s = !d ? '' : /^[\p{L}\p{N}]+$/u.test(d) ? d : ' ';
      harf.set(c, s);
    }
    return s;
  }
  /** Küçük harf, aksansız, harf/rakam dışı her şey tek boşluk. map[k]: f'nin k. karakterinin ham metindeki yeri. */
  function fold(text) {
    let f = '';
    const map = [];
    let i = 0;
    for (const c of text) {
      const s = sade(c);
      if (s === ' ') { if (f && !f.endsWith(' ')) { f += ' '; map.push(i); } }
      else for (let k = 0; k < s.length; k++) { f += s[k]; map.push(i); }
      i += c.length;
    }
    if (f.endsWith(' ')) { f = f.slice(0, -1); map.pop(); }
    return { f, map };
  }
  const duz = (s) => fold(s).f;
  /** Sade metindeki [s, e) aralığının ham metindeki karşılığı. */
  const ham = (text, map, s, e) => [map[s], map[e - 1] + (text.codePointAt(map[e - 1]) > 0xffff ? 2 : 1)];
  /** map'te ham konumu p'den küçük olmayan ilk sade konum. */
  function sadeKonum(map, p) {
    let a = 0, b = map.length;
    while (a < b) { const m = (a + b) >> 1; if (map[m] < p) a = m + 1; else b = m; }
    return a;
  }

  /* ---------- karşılıklar ---------- */
  function karsiliklar(root, gloss) {
    const ekle = (a, b) => {
      let e = gloss.get(a.k);
      if (!e) gloss.set(a.k, e = { ad: a.ad, es: new Set() });
      e.es.add(b.k);
    };
    const terim = (s) => {
      const ad = s.replace(/^\s*\d+[.)]\s*/, '').trim();
      const k = duz(ad);
      return !ad.includes(':') && k.length >= 2 && !/\d/.test(k) && k.split(' ').length <= 5 && !GENEL.has(k)
        ? { k, ad: ad.toLocaleLowerCase('tr') === ad ? ad : ad.replace(/^\p{Lu}(?=\p{Ll})/u, (c) => c.toLocaleLowerCase('tr')) } : null;
    };
    for (const el of root.querySelectorAll('strong, b, h2, h3, h4')) {
      const t = el.textContent;
      let m = t.match(/^([^()]+)\(([^()]+)\)/);
      if (!m) {
        const sonra = el.nextSibling && el.nextSibling.nodeType === 3 && el.nextSibling.nodeValue.match(/^\s*\(([^()]+)\)/);
        if (sonra) m = [null, t, sonra[1]];
      }
      if (!m) continue;
      const a = terim(m[1]);
      if (!a) continue;
      for (const p of m[2].split(',')) {
        const b = terim(p);
        if (b && b.k !== a.k) { ekle(a, b); ekle(b, a); }
      }
    }
  }
  /** Bir terimin karşılıkları: doğrudan olanlar ve onların karşılıkları. */
  function esler(gloss, k) {
    const out = new Set();
    for (const a of gloss.get(k).es) { out.add(a); for (const b of gloss.get(a).es) out.add(b); }
    out.delete(k);
    return [...out];
  }

  /* ---------- dizin ---------- */
  /** texts: anlatım JSON'ları, keys: 'chNN'. parse: html → kök öğe. */
  function dizinKur(keys, texts, parse) {
    const units = [], gloss = new Map(), vocab = new Set();
    texts.forEach((r, i) => {
      let baslik = '';
      r.pages.forEach((p, sayfa) => {
        const root = parse(p.html);
        karsiliklar(root, gloss);
        const x = extract(root);
        const { f, map } = fold(x.text);
        const page = { key: keys[i], bolum: r.title, sayfa: sayfa + 1, toplam: r.pages.length, text: x.text, f, map };
        for (const w of f.split(' ')) vocab.add(w);
        for (const u of x.units) {
          let s = sadeKonum(map, u.start), e = sadeKonum(map, u.end);
          if (f[s] === ' ') s++;
          if (f[e - 1] === ' ') e--;
          if (e <= s) continue;
          if (u.head) baslik = x.text.slice(u.head[0], u.head[1]).trim();
          const uf = f.slice(s, e);
          let at = s;
          units.push({
            page, s, e, sira: units.length, src: u.src, baslik,
            h: u.head ? duz(x.text.slice(u.head[0], u.head[1])) : '',
            f: ' ' + uf,
            words: uf.split(' ').map((w) => { const o = [w, at]; at += w.length + 1; return o; }),
          });
        }
      });
    });
    return { units, gloss, vocab: [...vocab] };
  }

  /* ---------- eşleştirme ---------- */
  /** Harf ekleme, silme, değiştirme sayısı en çok tol mü. */
  function yakin(a, b, tol) {
    if (Math.abs(a.length - b.length) > tol) return false;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      let min = i;
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (cur[j] < min) min = cur[j];
      }
      if (min > tol) return false;
      prev = cur;
    }
    return prev[b.length] <= tol;
  }
  /** Ek farkı: "beklemenin" ~ "bekleme", "koşulları" ~ "koşulu". */
  function ayniKok(w, q) {
    let n = 0;
    while (n < w.length && w[n] === q[n]) n++;
    if (n === w.length) return n >= 4 && n >= q.length * 0.5;
    return q.length >= 8 && n >= 5 && n >= q.length * 0.5 && w.length - n <= 4;
  }
  /** Sorgu kelimesine uyan dağarcık kelimeleri → nitelik (3 birebir/önek, 2 ek, 1 yazım hatası). */
  function kelimeler(vocab, q) {
    const out = new Map();
    const tol = q.length >= 9 ? 2 : q.length >= 5 ? 1 : 0;
    for (const w of vocab) {
      if (q.length < 2 ? w === q : w.startsWith(q)) out.set(w, 3);
      else if (ayniKok(w, q)) out.set(w, 2);
      else if (tol && yakin(q, w, tol)) out.set(w, 1);
    }
    return out;
  }
  /** İfadenin parçada kelime başından geçtiği yerler. */
  function gecisler(u, q) {
    const out = [];
    for (let p = u.f.indexOf(' ' + q); p >= 0 && out.length < ARALIK; p = u.f.indexOf(' ' + q, p + 1)) out.push([u.s + p, u.s + p + q.length]);
    return out;
  }
  const baslikPayi = (h, q) => (h && (' ' + h).includes(' ' + q) ? q.length / h.length : 0);

  /** Sorgudaki terimleri (en uzunu önce) bulur: [{ w: [kelimeler], alt: [karşılıklar] }]. */
  function kavramlar(words, gloss) {
    const out = [];
    for (let i = 0; i < words.length;) {
      let n = Math.min(5, words.length - i);
      while (n > 0 && !gloss.has(words.slice(i, i + n).join(' '))) n--;
      const k = words.slice(i, i + (n || 1)).join(' ');
      out.push({ k, alt: n ? esler(gloss, k) : [] });
      i += n || 1;
    }
    return out;
  }
  function varyantlar(kav) {
    let list = [{ q: [], not: [] }];
    for (const c of kav) {
      const next = [];
      for (const v of list) {
        for (const a of [c.k, ...c.alt]) {
          if (next.length > VARYANT) break;
          next.push({ q: v.q.concat(a), not: a === c.k ? v.not : v.not.concat([[c.k, a]]) });
        }
      }
      list = next;
    }
    return list.filter((v) => v.not.length).map((v) => ({ q: v.q.join(' '), not: v.not }));
  }

  /** Her kavramdan bir eşleşme içeren en dar pencere. */
  function enDar(hits) {
    const all = hits.flatMap((h, i) => h.map((x) => [x[0], x[1], x[2], i])).sort((a, b) => a[0] - b[0]);
    const son = new Map();
    let best = null, span = Infinity;
    for (const x of all) {
      son.set(x[3], x);
      if (son.size < hits.length) continue;
      const sec = [...son.values()];
      const d = x[1] - Math.min(...sec.map((y) => y[0]));
      if (d < span) { span = d; best = sec; }
    }
    return { sec: best.sort((a, b) => a[0] - b[0]), span };
  }

  /** Sonuç: { liste: [{ u, ranges, not }], yakin: D kademesi mi }. */
  function ara(dz, sorgu) {
    const q = duz(sorgu);
    if (q.length < 2) return { liste: [], yakin: false };
    const words = q.split(' ');
    const kav = kavramlar(words, dz.gloss);
    const bulunan = new Map();   // birim → sonuç (ilk girdiği kademe)

    const a = [];
    for (const u of dz.units) {
      const r = gecisler(u, q);
      if (r.length) a.push({ u, ranges: r, pay: baslikPayi(u.h, q) });
    }
    const b = [];
    const vs = varyantlar(kav);
    for (const u of dz.units) {
      let best = null;
      for (const v of vs) {
        const r = gecisler(u, v.q);
        if (!r.length) continue;
        const pay = baslikPayi(u.h, v.q);
        if (!best || pay > best.pay) best = { u, ranges: r, pay, not: v.not };
      }
      if (best) b.push(best);
    }

    let gerekli = kav.filter((c) => !DOLGU.has(c.k));
    if (!gerekli.length) gerekli = kav;
    const sozluk = gerekli.map((c) => (c.k.includes(' ') ? null : kelimeler(dz.vocab, c.k)));
    const c = [], kismi = [];
    for (const u of dz.units) {
      let pay = 0, kapsanan = 0;
      const hits = gerekli.map((k, i) => {
        const out = [];
        if (sozluk[i]) {
          for (const [w, at] of u.words) {
            const n = sozluk[i].get(w);
            if (n) out.push([at, at + w.length, n]);
          }
        }
        for (const t of (sozluk[i] ? k.alt : [k.k, ...k.alt])) for (const r of gecisler(u, t)) out.push([r[0], r[1], 3]);
        return out;
      });
      const dolu = hits.filter((h) => h.length);
      if (!dolu.length) continue;
      if (u.h) {
        let n = 0;
        for (const h of hits) {
          const x = h.find((y) => (' ' + u.h).includes(' ' + u.page.f.slice(y[0], y[1])));
          if (x) { n += x[1] - x[0]; kapsanan++; }
        }
        pay = (n / u.h.length) * (kapsanan / gerekli.length);
      }
      const nitelik = Math.min(...dolu.map((h) => Math.max(...h.map((x) => x[2]))));
      if (dolu.length === hits.length) {
        const { sec, span } = enDar(hits);
        c.push({ u, ranges: sec, pay, nitelik, span, tam: nitelik > 1 && kapsanan === gerekli.length });   // tam: hepsi başlıkta
      } else if (dolu.length >= Math.ceil(gerekli.length / 2)) {
        kismi.push({ u, ranges: dolu.map((h) => h[0]).sort((x, y) => x[0] - y[0]), pay, nitelik, adet: dolu.length });
      }
    }

    const sira = (x, y) => y.pay - x.pay || x.u.sira - y.u.sira;
    a.sort(sira);
    b.sort(sira);
    c.sort((x, y) => y.tam - x.tam || y.nitelik - x.nitelik || y.pay - x.pay || x.span - y.span || x.u.sira - y.u.sira);
    for (const r of [...a, ...b, ...c]) if (!bulunan.has(r.u)) bulunan.set(r.u, r);
    if (bulunan.size) return { liste: [...bulunan.values()], yakin: false };

    /* D: yarısı geçenler; tek kelimede kelime ortası eşleşme (Ctrl+F gibi). */
    if (words.length === 1 && !kismi.length) {
      for (const u of dz.units) {
        const p = u.f.indexOf(q);
        if (p >= 0) kismi.push({ u, ranges: [[u.s + p - 1, u.s + p - 1 + q.length]], pay: 0, nitelik: 1, adet: 1 });
      }
    }
    kismi.sort((x, y) => y.adet - x.adet || y.nitelik - x.nitelik || y.pay - x.pay || x.u.sira - y.u.sira);
    return { liste: kismi, yakin: true };
  }

  /* ---------- sonuç satırı ---------- */
  function birlestir(ranges) {
    const out = [];
    for (const [s, e] of ranges.map((r) => [r[0], r[1]]).sort((x, y) => x[0] - y[0])) {
      const son = out[out.length - 1];
      if (son && s <= son[1]) son[1] = Math.max(son[1], e);
      else out.push([s, e]);
    }
    return out.slice(0, ARALIK);
  }
  function parca(r, esc) {
    const { text, map } = r.u.page;
    const [us, ue] = ham(text, map, r.u.s, r.u.e);
    const marks = birlestir(r.ranges).map(([s, e]) => ham(text, map, s, e));
    let bas = Math.max(us, marks[0][0] - 40);
    while (bas > us && /\S/.test(text[bas - 1])) bas--;
    let son = Math.min(ue, Math.max(bas + 120, marks[0][1]));
    while (son < ue && /\S/.test(text[son])) son++;
    const yaz = (s, e) => esc(text.slice(s, e).replace(/\s+/g, ' '));
    let out = bas > us ? '… ' : '', at = bas;
    for (const [s, e] of marks) {
      if (s >= son) break;
      if (s < at) continue;
      out += yaz(at, s) + '<mark>' + yaz(s, Math.min(e, son)) + '</mark>';
      at = Math.min(e, son);
    }
    return out + yaz(at, son) + (son < ue ? ' …' : '');
  }
  function slayt(src) {
    const m = src.match(/slayt [^·;]+/g);
    return m && m.length === 1 ? m[0].trim() : src;
  }

  /* ---------- slayta git ---------- */
  const SAYI = String.raw`\d+(?:\.\d+)?`, SAYILAR = String.raw`${SAYI}(?:\s*[–-]\s*${SAYI})?`;
  const KAYNAK = String.raw`\s*[;·,]?\s*(.+?)\s*·\s*slayt\s+(${SAYILAR}(?:\s*,\s*${SAYILAR})*)`;
  /** "6.29" bölüm.sıra çiftidir, ondalık değil: 6 * 10000 + 29. */
  const no = (s) => { const [x, y] = s.split('.'); return y === undefined ? +x : x * 10000 + +y; };
  const noYaz = (n) => (n >= 10000 ? Math.floor(n / 10000) + '.' + (n % 10000) : String(n));
  const bolumNo = (n) => Math.floor(n / 10000);   // bölüm.sıra biçiminde değilse 0
  /** "Hafta 3 · slayt 21–23; Deney 4 föyü · slayt 2" → [{ kaynak, yazi, araliklar: [{ a, b }] }] */
  function ayristir(src) {
    const re = new RegExp(KAYNAK, 'gy'), out = [];
    let m;
    while ((m = re.exec(src))) {
      out.push({ kaynak: m[1], yazi: m[2], araliklar: m[2].split(',').map((r) => {
        const [a, b] = r.split(/[–-]/).map((x) => x.trim());
        return { a: no(a), b: no(b || a) };
      }) });
    }
    return out;
  }
  const metin = (h) => h.replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  /** Sayfanın parçaları: { src, basliklar }. */
  const parcalar = (html) => html.split('<section class="rd-u">').slice(1).map((h) => {
    const m = h.match(/<div class="rd-src">([\s\S]*?)<\/div>/);
    return { src: m ? metin(m[1]) : '', basliklar: [...h.matchAll(/<h[234][^>]*>([\s\S]*?)<\/h[234]>/g)].map((x) => duz(metin(x[1]))) };
  });
  function slaytDizin(keys, texts) {
    const out = [];
    texts.forEach((r, i) => r.pages.forEach((p, sayfa) => parcalar(p.html).forEach((s, u) => {
      for (const k of ayristir(s.src)) {
        for (const x of k.araliklar) out.push({ kaynak: k.kaynak, a: x.a, b: x.b, key: keys[i], sayfa: sayfa + 1, u: u + 1, sira: out.length });
      }
    })));
    return out;
  }
  /** İçindekiler için: her sayfanın toc satırına karşılık slayt yazısı ('' = bilinmiyor). */
  function tocSlayt(pages) {
    return pages.map((p) => {
      const basliklar = parcalar(p.html).flatMap((s) => s.basliklar.map((h) => ({ h, src: s.src })));
      let at = 0;
      return p.toc.map(([, title]) => {
        const t = duz(metin(title));
        const i = basliklar.findIndex((b, k) => k >= at && b.h === t);
        if (i < 0) return '';
        at = i + 1;
        const k = ayristir(basliklar[i].src);
        if (!k.length) return '';
        const ilk = k[0].yazi.split(',')[0].trim();
        return 'slayt ' + ilk + (k.length > 1 || k[0].araliklar.length > 1 ? '…' : '');
      });
    });
  }
  /** buradan: { key, sayfa }. → { yer, not } ya da { mesaj } */
  function slaytBul(dizin, buradan, yazi) {
    const m = yazi.trim().toLocaleLowerCase('tr').replace(/^(slayt|s\.)\s*/, '').match(/^(\d+)(?:\s*[.,]\s*(\d+))?$/);
    if (!m) return { mesaj: 'Slayt numarası yaz: 29 ya da 6.29 gibi.' };
    let gruplar;
    if (m[2] !== undefined) {
      const havuz = dizin.filter((x) => bolumNo(x.a) === +m[1]);
      if (!havuz.length) return { mesaj: `Bu derste ${m[1]}. bölüm numaralı slayt yok.` };
      gruplar = [{ n: m[1] * 10000 + +m[2], havuz }];
    } else {
      // Önce açık sayfanın kaynakları (yoksa önceki en yakın etiketli, yoksa sonraki sayfanın), sonra bölümün diğerleri.
      const bolum = dizin.filter((x) => x.key === buradan.key);
      if (!bolum.length) return { mesaj: 'Bu bölümün slayt bilgisi yok. 6.29 gibi yaz.' };
      const once = bolum.filter((x) => x.sayfa <= buradan.sayfa).pop();
      const sayfa = (once || bolum[0]).sayfa;
      const gorulen = new Map();
      for (const x of bolum) {
        const ad = x.kaynak + '|' + bolumNo(x.a);
        const n = bolumNo(x.a) ? bolumNo(x.a) * 10000 + +m[1] : +m[1];
        const g = gorulen.get(ad) || { kaynak: x.kaynak, ana: bolumNo(x.a), n, burada: false, uzak: Infinity };
        gorulen.set(ad, g);
        if (x.sayfa === sayfa) { g.burada = true; g.uzak = Math.min(g.uzak, Math.max(x.a - n, n - x.b, 0)); }
      }
      // Sayfada birden çok kaynak varsa numaraya yakın olan önce.
      gruplar = [...gorulen.values()].sort((a, b) => b.burada - a.burada || (a.uzak === b.uzak ? 0 : a.uzak - b.uzak));
      for (const g of gruplar) g.havuz = dizin.filter((x) => x.kaynak === g.kaynak && bolumNo(x.a) === g.ana);
    }
    const dar = (x, y) => (x.b - x.a) - (y.b - y.a) || x.sira - y.sira;
    for (const g of gruplar) {
      const tam = g.havuz.filter((x) => x.a <= g.n && g.n <= x.b).sort(dar)[0];
      if (tam) return { yer: tam, not: '' };
    }
    for (const g of gruplar) {
      const once = g.havuz.filter((x) => x.b < g.n).sort((x, y) => y.b - x.b || dar(x, y))[0];
      if (once && g.havuz.some((x) => x.b > g.n)) {
        return { yer: once, not: `Slayt ${noYaz(g.n)} ayrıca anlatılmıyor; en yakını ${noYaz(once.b)}.` };
      }
    }
    const h = gruplar[0].havuz;
    return { mesaj: `Bu kaynakta anlatılan slaytlar ${noYaz(Math.min(...h.map((x) => x.a)))}–${noYaz(Math.max(...h.map((x) => x.b)))} arası.` };
  }

  /* ---------- metindeki göndermeler ---------- */
  /** Metindeki "8.9'daki", "slayt 3.33 ile 3.47", "Bölüm 6'da", "Bölüm 2 §3", "§9" → [{ s, e, yer: { key, sayfa, u } }].
   *  Yalnızca başka sayfada anlatılan yerler; sürüm ve ölçü gibi ondalık sayılar gönderme sayılmaz. */
  function gondermeler(t, buradan, dizin, keys, texts) {
    const out = [];
    const ekle = (s, e, yer) => { if (yer && !(yer.key === buradan.key && yer.sayfa === buradan.sayfa)) out.push({ s, e, yer }); };

    const sayilar = [...t.matchAll(/(?<![\d.,])(\d{1,2}\.\d{1,3})(?:\s?[–-]\s?\d{1,2}\.\d{1,3})?(?!\d|[.,]\d)/g)].map((m) => {
      const s = m.index, e = s + m[0].length, once = t.slice(0, s), sonra = t.slice(e), n = no(m[1]);
      const olur = /slayt(lar)?\s+$/i.test(once) || (!/(linux|sürüm\S*):?\s*$/i.test(once)
        && (/^['’]([dt][ae](?!n)|[iıuü]n)/.test(sonra) || (/\([\d.,–\s-]*$/.test(once) && /^[\d.,–\s-]*\)/.test(sonra))
          || (bolumNo(n) === +buradan.key.slice(2) && /^ ise /.test(sonra))));
      return { s, e, n, olur };
    });
    // "8.20 ve 8.21'deki": biri göndermeyse bağlandığı sayı da öyledir.
    const bagli = (x, y) => x && y && /^(,| ve| ile| ise) $/.test(t.slice(x.e, y.s));
    sayilar.forEach((x, i) => { if (bagli(sayilar[i - 1], x) && sayilar[i - 1].olur) x.olur = true; });
    for (let i = sayilar.length - 2; i >= 0; i--) if (bagli(sayilar[i], sayilar[i + 1]) && sayilar[i + 1].olur) sayilar[i].olur = true;
    for (const x of sayilar) {
      if (!x.olur) continue;
      const tam = dizin.filter((y) => bolumNo(y.a) && y.a <= x.n && x.n <= y.b);
      if (tam.some((y) => y.key === buradan.key && y.sayfa === buradan.sayfa)) continue;   // zaten bu sayfa
      ekle(x.s, x.e, tam.sort((a, b) => (a.b - a.a) - (b.b - b.a) || a.sira - b.sira)[0]);
    }

    for (const m of t.matchAll(/(?:Bölüm (\d{1,2}(?:\.\d{1,2})?)(?![\d–.-]))?(?:(?<=\d) )?(?:§(\d{1,2}))?/g)) {
      if (!m[0] || (!m[2] && /^ ödevi/.test(t.slice(m.index + m[0].length)))) continue;
      // "Bölüm 2.1" hocanın bölümleriyle numaralanan derstedir (bolum.js); orada anlatımın başlığından bulunur.
      const key = !m[1] ? buradan.key : m[1].includes('.') ? keys[texts.findIndex((x) => x.title === 'Bölüm ' + m[1])] : 'ch' + m[1].padStart(2, '0');
      const r = texts[keys.indexOf(key)];
      if (!r || (key === buradan.key && !m[2])) continue;
      const bas = m.index, son = bas + m[0].trimEnd().length;
      if (!m[2]) { ekle(bas, son, { key, sayfa: 1, u: 1 }); continue; }
      r.pages.some((p, i) => {
        const u = p.html.split('<section class="rd-u">').slice(1).findIndex((h) => new RegExp('<h2[^>]*>' + m[2] + '\\. ').test(h));
        if (u >= 0) ekle(bas, son, { key, sayfa: i + 1, u: u + 1 });
        return u >= 0;
      });
    }
    return out.sort((a, b) => a.s - b.s);
  }

  /** Öğeyi ekrana getirir; web fontu sonradan yüklenirse (kullanıcı kaydırmadıysa) bir kez daha hizalar. */
  function kaydir(el, block) {
    const git = () => el.scrollIntoView({ block });
    git();
    const y = window.scrollY;
    document.fonts.ready.then(() => { if (el.isConnected && window.scrollY === y) git(); });
  }
  const BUYUTEC = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>';

  /** core: { app, esc, yukle(yol) → JSON } */
  L.ara = function (core) {
    const { app, esc } = core;
    const DIZIN = {};   // ders → dizin
    const SORGU = {};   // ders → { q, hepsi }
    const parse = (html) => new DOMParser().parseFromString(html, 'text/html').body;

    const kutu = () => `<div class="ara">
      <div class="ara-kutu">
        ${BUYUTEC}
        <input type="search" enterkeyhint="search" aria-label="Konu ara" placeholder="Konu, kelime ya da cümle ara" autocomplete="off" autocapitalize="off" spellcheck="false">
        <button type="button" aria-label="Aramayı temizle" hidden>×</button>
      </div>
      <p class="small muted ara-say" aria-live="polite"></p>
      <div class="ara-sonuc" aria-live="off"></div>
    </div>`;

    /** Kutuyu bağlar; arama doluyken `gerisi` gizlenir. */
    function bagla(c, keys, texts, gerisi) {
      const input = app.querySelector('.ara input'), sil = app.querySelector('.ara button');
      const say = app.querySelector('.ara-say'), sonuc = app.querySelector('.ara-sonuc');
      const st = SORGU[c.id] || (SORGU[c.id] = { q: '', hepsi: false });
      const dizin = () => DIZIN[c.id] || (DIZIN[c.id] = dizinKur(keys, texts, parse));
      let timer = null;

      function satir(r, dz) {
        const p = r.u.page;
        const yer = [p.bolum.replace(/ \(.*\)$/, ''), r.u.src ? slayt(r.u.src) : '', `sayfa ${p.sayfa} / ${p.toplam}`].filter(Boolean).join(' · ');
        const href = `#/${c.id}/okuma/${p.key}/${p.sayfa}/${birlestir(r.ranges).map((x) => x.join('-')).join(',')}`;
        const not = r.not ? r.not.map(([x, y]) => `${dz.gloss.get(x).ad} = ${dz.gloss.get(y).ad}`).join(', ') : '';
        return `<li><a class="course" href="${href}">
          <span class="small muted">${esc(yer)}</span>
          <span class="c-t">${esc(r.u.baslik || p.bolum)}</span>
          <span class="small ara-parca">${parca(r, esc)}</span>
          ${not ? `<span class="small muted">${esc(not)}</span>` : ''}</a></li>`;
      }

      function ciz() {
        clearTimeout(timer);
        timer = null;
        const dolu = duz(st.q).length >= 2;
        sil.hidden = !st.q;
        gerisi.hidden = dolu;
        if (!dolu) { say.textContent = ''; sonuc.innerHTML = ''; return; }
        const dz = dizin();
        const { liste, yakin: enYakin } = ara(dz, st.q);
        say.textContent = !liste.length ? 'Bu derste bulunamadı. Daha kısa yaz ya da başka bir kelime dene.'
          : enYakin ? `Bu ifade birebir geçmiyor; en yakın yerler: (${liste.length})` : `${liste.length} sonuç`;
        const n = st.hepsi ? liste.length : Math.min(ILK, liste.length);
        sonuc.innerHTML = `<ul class="courses">${liste.slice(0, n).map((r) => satir(r, dz)).join('')}</ul>
          ${liste.length > n ? `<button type="button" class="btn big">Kalan ${liste.length - n} sonucu göster</button>` : ''}`;
        const daha = sonuc.querySelector('.btn');
        if (daha) daha.onclick = () => { st.hepsi = true; ciz(); };
      }

      const temizle = () => { input.value = st.q = ''; st.hepsi = false; ciz(); input.focus(); };
      input.value = st.q;
      input.onfocus = dizin;
      input.oninput = () => {
        st.q = input.value;
        st.hepsi = false;
        clearTimeout(timer);
        timer = setTimeout(ciz, 120);
      };
      input.onkeydown = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); temizle(); }
        else if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          if (timer) ciz();
          const ilk = sonuc.querySelector('a');
          if (ilk) ilk.click();
        }
      };
      sil.onclick = temizle;
      if (st.q) ciz();
    }

    /** Sayfa çizildikten sonra bağlantıdaki aralıkları işaretler ve ilkine kaydırır. */
    function isaretle(article, spec) {
      if (!/^\d+-\d+(,\d+-\d+)*$/.test(spec || '')) return;
      const x = extract(article);
      const { f, map } = fold(x.text);
      const ranges = birlestir(spec.split(',').map((r) => r.split('-').map(Number)).filter(([s, e]) => s < e && e <= f.length))
        .map(([s, e]) => ham(x.text, map, s, e));
      // Sondan başa: bölünen düğümün önündeki konumlar değişmez.
      for (let i = x.nodes.length - 1; i >= 0; i--) {
        const { node, start } = x.nodes[i];
        const len = node.nodeValue.length;
        for (let k = ranges.length - 1; k >= 0; k--) {
          const s = Math.max(ranges[k][0] - start, 0), e = Math.min(ranges[k][1] - start, len);
          if (s >= e || !node.nodeValue.slice(s, e).trim()) continue;
          if (e < node.nodeValue.length) node.splitText(e);
          const orta = s ? node.splitText(s) : node;
          const m = document.createElement('mark');
          m.className = 'hit';
          orta.replaceWith(m);
          m.appendChild(orta);
          if (!s) break;
        }
      }
      const ilk = article.querySelector('mark.hit');
      if (!ilk) return;
      for (let d = ilk.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
      const s = ilk.closest('.rd-sonra:not(.acik)');   // "Yaz ve geç" yolunda kapalı duran ayrıntı
      if (s) { s.classList.add('acik'); s.querySelector('[data-sonra]').setAttribute('aria-expanded', 'true'); }
      kaydir(ilk, 'center');
    }

    const SLAYT = {};     // ders → { keys, texts, dizin } (slayt dizini)
    async function dersYukle(c) {
      if (!SLAYT[c.id]) {
        const keys = c.readings || [], texts = await Promise.all(keys.map((k) => core.yukle(c.id + '/okuma/' + k)));
        SLAYT[c.id] = { keys, texts, dizin: slaytDizin(keys, texts) };
      }
      return SLAYT[c.id];
    }
    /** Çizili sayfalardaki göndermeleri a.rd-ref yapar. Metin değişmez: aramanın konumları aynı kalır. */
    async function baglar(c, key, articles) {
      let v;
      try { v = await dersYukle(c); } catch (e) { return; }   // çevrimdışıysa düz yazı kalır
      for (const a of articles) {
        const gezgin = document.createTreeWalker(a, NodeFilter.SHOW_TEXT), nodes = [];
        while (gezgin.nextNode()) {
          const n = gezgin.currentNode;
          if (/\d/.test(n.nodeValue) && !n.parentElement.closest('pre, code, a, button, .rd-src, .rd-slayt-not')) nodes.push(n);
        }
        for (const n of nodes) {
          for (const g of gondermeler(n.nodeValue, { key, sayfa: +a.dataset.sayfa }, v.dizin, v.keys, v.texts).reverse()) {
            n.splitText(g.e);
            const orta = n.splitText(g.s), bag = document.createElement('a');
            bag.className = 'rd-ref';
            bag.href = `#/${c.id}/okuma/${g.yer.key}/${g.yer.sayfa}/u${g.yer.u}`;
            orta.replaceWith(bag);
            bag.appendChild(orta);
          }
        }
      }
    }
    let varisNotu = '';   // başka sayfaya giderken varılan yerde gösterilecek not

    function parcayaGit(article, n) {
      const el = article.querySelectorAll('section.rd-u')[n - 1];
      if (!el) return;
      const eski = article.querySelector('.rd-slayt-not');
      if (eski) eski.remove();
      if (varisNotu) {
        el.insertAdjacentHTML('afterbegin', `<p class="small muted rd-slayt-not" role="status">${esc(varisNotu)}</p>`);
        varisNotu = '';
      }
      el.classList.add('vur');
      setTimeout(() => el.classList.remove('vur'), 1800);
      kaydir(el, 'start');
    }

    /** İçindekiler panelinde listenin üstüne slayt numarası alanı koyar. */
    function slaytAlani(c, key, r, det) {
      det.querySelector('ul').insertAdjacentHTML('beforebegin', `<form class="rd-slayt">
        <input type="text" inputmode="decimal" enterkeyhint="go" aria-label="Slayt numarası" autocomplete="off">
        <button class="btn" aria-label="Slayta git">${BUYUTEC}</button></form><p class="small muted rd-slayt-say" role="status"></p>`);
      const form = det.querySelector('.rd-slayt'), say = det.querySelector('.rd-slayt-say'), input = form.querySelector('input');
      const dizin = async () => (await dersYukle(c)).dizin;
      const ornek = (dz) => {
        if (!dz.length) { form.remove(); say.remove(); return; }
        input.placeholder = 'Slayt no yaz, ör. ' + noYaz(dz[0].a);
      };
      const buradaki = slaytDizin([key], [r]);
      if (buradaki.length) ornek(buradaki); else dizin().then(ornek, () => {});
      input.onkeydown = (e) => { if (e.key === 'Escape') { e.preventDefault(); input.value = say.textContent = ''; } };
      form.onsubmit = async (e) => {
        e.preventDefault();
        try {
          // Güncel sayfa: okurken kaydırınca değişir.
          const s = slaytBul(await dizin(), { key, sayfa: +det.closest('.reading').dataset.sayfa }, input.value);
          if (!form.isConnected) return;
          say.textContent = s.mesaj || '';
          if (s.mesaj) return;
          const href = `#/${c.id}/okuma/${s.yer.key}/${s.yer.sayfa}/u${s.yer.u}`;
          det.open = false;
          input.blur();
          varisNotu = s.not;
          if (location.hash !== href) location.hash = href;
          else parcayaGit(app.querySelector(`.reading .card[data-sayfa="${s.yer.sayfa}"]`), s.yer.u);
        } catch (err) { say.textContent = 'Slayt listesi yüklenemedi.'; }
      };
    }

    /** Anlatım sayfası çizildikten sonra: slayt alanı ve bağlantıdaki yere gitme (spec: 'u3' ya da aralıklar). */
    function sayfa(c, key, n, r, spec) {
      slaytAlani(c, key, r, app.querySelector('.rd-toc'));
      git(app.querySelector(`.reading .card[data-sayfa="${n}"]`), spec);
    }
    /** Çizili sayfada bağlantıdaki yere gider (aynı bölümde yeniden çizmeden de). */
    function git(article, spec) {
      const u = /^u(\d+)$/.exec(spec || '');
      if (u) parcayaGit(article, +u[1]);
      else isaretle(article, spec);
    }

    return { kutu, bagla, tocSlayt, sayfa, git, baglar };
  };
  L.ara.ic = { extract, fold, dizinKur, ara, parca, slayt, ayristir, slaytDizin, slaytBul, tocSlayt, gondermeler };   // Node'da deneme için
})(window.L = window.L || {});
