/*
 * algoritma-analizi: derse özel animasyonlar. Kullanım: adim.js'in başı, L.adimlar.ekle.
 *
 * Üst yarı saf algoritmalar (L.algoritma, sınama için dışarı açık), alt yarı onları çizen kutular.
 * Ekrandaki hiçbir sonuç elle yazılmaz. Hareket yalnız düğmeyle başlar, kutu sayfadan kalkınca durur.
 */
(function (L) {
  'use strict';

  /* ==================== algoritmalar ==================== */
  const A = {};

  /** f(n) işlem sayısının 10 tabanında logaritması (2ⁿ ve n! sayıya sığmaz). */
  A.SINIF = {
    'log n': (n) => Math.log10(Math.max(Math.log2(n), 1)),
    n: (n) => Math.log10(n),
    'n log n': (n) => Math.log10(n * Math.max(Math.log2(n), 1)),
    'n²': (n) => 2 * Math.log10(n),
    'n³': (n) => 3 * Math.log10(n),
    '2ⁿ': (n) => n * Math.log10(2),
  };

  /** c·g(n) ≥ t(n) kuralının hiç bozulmadığı ilk n; uçta hâlâ bozuksa null. */
  A.n0 = (t, g, c, son = 100000) => {
    if (t(son) > c * g(son)) return null;
    let n = son;
    while (n > 1 && t(n - 1) <= c * g(n - 1)) n--;
    return n;
  };

  /** T(n) = a·T(küçük n) + ek, T(1) = 1. Kat kat düğümler: [{ n, is, adet }] ve toplam. */
  A.ozyineleme = (a, bol, ek, n) => {
    const kat = [];
    (function git(m, k) {
      const is = m <= 1 ? 1 : ek ? m : 1;
      kat[k] = kat[k] || { n: m, is, adet: 0 };
      kat[k].adet++;
      if (m > 1) for (let i = 0; i < a; i++) git(bol ? m / 2 : m - 1, k + 1);
    })(n, 0);
    return { kat, toplam: kat.reduce((t, k) => t + k.adet * k.is, 0) };
  };

  A.master = (a, b, d) => {
    const bd = b ** d, u = Math.log(a) / Math.log(b);
    return { bd, u, durum: a < bd ? 'tepe' : a === bd ? 'esit' : 'yaprak', kat: [0, 1, 2, 3, 4].map((k) => a ** k * (b ** (4 - k)) ** d) };
  };

  /* Izgarada gezme: sıra, uzaklık (BFS'te kat, DFS'te derinlik) ve geliş hücresi */
  const YON = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  A.izgara = (en, boy, duvar, bas, derin) => {
    const geldi = new Map([[bas, null]]), uzak = new Map([[bas, 0]]), sira = [];
    const komsu = (h) => YON.map(([dx, dy]) => [h % en + dx, Math.floor(h / en) + dy]).filter(([x, y]) => x >= 0 && y >= 0 && x < en && y < boy).map(([x, y]) => y * en + x).filter((k) => !duvar.has(k));
    if (derin) {
      (function git(h) {
        sira.push(h);
        for (const k of komsu(h)) if (!geldi.has(k)) { geldi.set(k, h); uzak.set(k, uzak.get(h) + 1); git(k); }
      })(bas);
    } else {
      const kuyruk = [bas];
      while (kuyruk.length) {
        const h = kuyruk.shift();
        sira.push(h);
        for (const k of komsu(h)) if (!geldi.has(k)) { geldi.set(k, h); uzak.set(k, uzak.get(h) + 1); kuyruk.push(k); }
      }
    }
    return { sira, uzak, yol: (h) => { const y = []; for (; h !== null && h !== undefined; h = geldi.get(h)) y.push(h); return y; } };
  };

  /** Sıralamalar: her karşılaştırmada bir kare { a, i, j }; son kare sıralı dizi. */
  A.sirala = {
    Seçmeli(a, kars) {
      for (let i = 0; i < a.length - 1; i++) {
        let m = i;
        for (let j = i + 1; j < a.length; j++) { kars(m, j); if (a[j] < a[m]) m = j; }
        [a[i], a[m]] = [a[m], a[i]];
      }
    },
    Kabarcık(a, kars) {   // "takas olmadıysa dur" bayraklı
      for (let i = 0, takas = true; takas && i < a.length - 1; i++) {
        takas = false;
        for (let j = 0; j < a.length - 1 - i; j++) { kars(j, j + 1); if (a[j + 1] < a[j]) { [a[j], a[j + 1]] = [a[j + 1], a[j]]; takas = true; } }
      }
    },
    Eklemeli(a, kars) {
      for (let i = 1; i < a.length; i++) for (let j = i; j > 0; j--) {
        kars(j - 1, j);
        if (a[j - 1] <= a[j]) break;
        [a[j - 1], a[j]] = [a[j], a[j - 1]];
      }
    },
    Merge(a, kars) {
      (function bol(l, r) {
        if (r - l < 2) return;
        const m = Math.floor((l + r) / 2);
        bol(l, m); bol(m, r);
        const p = a.slice(l, m), q = a.slice(m, r), c = [];
        while (p.length && q.length) {
          kars(l + c.length, l + c.length + p.length);
          c.push(p[0] <= q[0] ? p.shift() : q.shift());
          [...c, ...p, ...q].forEach((v, k) => { a[l + k] = v; });
        }
      })(0, a.length);
    },
    Quick(a, kars) {   // slayttaki Hoare bölmesi, pivot ilk eleman
      (function git(l, r) {
        if (l >= r) return;
        const p = a[l];
        let i = l, j = r + 1;
        for (;;) {
          do { i++; if (i <= r) kars(l, i); } while (i < r && a[i] < p);
          do { j--; kars(l, j); } while (a[j] > p);
          if (i >= j) break;
          [a[i], a[j]] = [a[j], a[i]];
        }
        [a[l], a[j]] = [a[j], a[l]];
        git(l, j - 1); git(j + 1, r);
      })(0, a.length - 1);
    },
    Heap(a, kars) {
      const n = a.length;
      const indir = (i, son) => {
        for (let j = 2 * i + 1; j < son; i = j, j = 2 * i + 1) {
          if (j + 1 < son) { kars(j, j + 1); if (a[j + 1] > a[j]) j++; }
          kars(i, j);
          if (a[i] >= a[j]) return;
          [a[i], a[j]] = [a[j], a[i]];
        }
      };
      for (let i = Math.floor(n / 2) - 1; i >= 0; i--) indir(i, n);
      for (let s = n - 1; s > 0; s--) { [a[0], a[s]] = [a[s], a[0]]; indir(0, s); }
    },
  };
  A.kareler = (ad, dizi) => {
    const a = dizi.slice(), k = [];
    A.sirala[ad](a, (i, j) => k.push({ a: a.slice(), i, j }));
    k.push({ a: a.slice(), i: -1, j: -1 });
    return k;   // karşılaştırma sayısı = k.length - 1
  };

  /** Aşağıdan yukarı kurmada i düğümünün yer değişeceği çocuk; gerekmiyorsa 0. Diziler 1'den başlar. */
  A.buyukCocuk = (h, i) => {
    const n = h.length - 1;
    if (2 * i > n) return 0;
    const j = 2 * i < n && h[2 * i + 1] > h[2 * i] ? 2 * i + 1 : 2 * i;
    return h[j] > h[i] ? j : 0;
  };

  /** Doğrusal yoklama: tablo, her anahtarın baktığı hücre sayısı. */
  A.yokla = (anahtar, m) => {
    const t = Array(m).fill(null), bak = [];
    for (const k of anahtar) {
      let q = k % m, s = 1;
      while (t[q] !== null) { q = (q + 1) % m; s++; }
      t[q] = k; bak.push(s);
    }
    return { t, bak };
  };
  /** Zincirleme: aynı aramada bakılan düğüm sayıları. */
  A.zincir = (anahtar, m) => { const z = Array(m).fill(0); return anahtar.map((k) => ++z[k % m]); };

  A.paraAcgozlu = (P, n) => { const s = []; for (const p of [...P].sort((x, y) => y - x)) while (n >= p) { s.push(p); n -= p; } return s; };
  A.paraDP = (P, n) => {
    const F = [0], sec = [0];
    for (let i = 1; i <= n; i++) { F[i] = Infinity; for (const p of [...P].sort((x, y) => y - x)) if (p <= i && F[i - p] + 1 < F[i]) { F[i] = F[i - p] + 1; sec[i] = p; } }
    const s = [];
    for (let i = n; i; i -= sec[i]) s.push(sec[i]);
    return s.sort((x, y) => y - x);
  };

  /** Prim ile Dijkstra aynı döngü; tek fark yeni etiket. Her adım: eklenen düğüm, etiketler, seçilen ayrıtlar. */
  A.agac = (dugum, ayrit, bas, dijkstra) => {
    const d = {}, ata = {}, bitti = [], adim = [];
    dugum.forEach((v) => { d[v] = Infinity; });
    d[bas] = 0;
    while (bitti.length < dugum.length) {
      const v = dugum.filter((u) => !bitti.includes(u)).reduce((x, y) => (d[y] < d[x] ? y : x));
      bitti.push(v);
      const degisen = [];
      for (const [p, q, w] of ayrit) {
        const u = p === v ? q : q === v ? p : null;
        if (!u || bitti.includes(u)) continue;
        const yeni = dijkstra ? d[v] + w : w;
        if (yeni < d[u]) { degisen.push({ u, eski: d[u], yeni, w }); d[u] = yeni; ata[u] = v; }
      }
      adim.push({ v, d: { ...d }, ata: { ...ata }, bitti: [...bitti], degisen });
    }
    return adim;
  };

  /** frek: [[sembol, sayı]]. Düğümler oluş sırasıyla; eşitlikte önce oluşan önce birleşir. */
  A.huffman = (frek) => {
    const hepsi = frek.map(([ad, w], no) => ({ no, ad, w })), orman = [...hepsi];
    while (orman.length > 1) {
      orman.sort((x, y) => x.w - y.w || x.no - y.no);
      const [sol, sag] = orman.splice(0, 2), y = { no: hepsi.length, w: sol.w + sag.w, sol, sag };
      hepsi.push(y); orman.push(y);
    }
    const kod = {};
    (function git(d, k) { if (d.ad !== undefined) kod[d.ad] = k || '0'; else { git(d.sol, k + '0'); git(d.sag, k + '1'); } })(orman[0], '');
    return { kok: orman[0], hepsi, kod, bit: frek.reduce((t, [ad, w]) => t + w * kod[ad].length, 0) };
  };

  /** Fibonacci çağrı ağacı; hatirla: ikinci kez sorulan tablodan okunur, dallanmaz. */
  A.fib = (n, hatirla) => {
    const gor = new Set(), hepsi = [];
    const kok = (function git(m) {
      const d = { m, tekrar: gor.has(m), alt: [] };
      hepsi.push(d); gor.add(m);
      if (m > 2 && !(hatirla && d.tekrar)) d.alt = [git(m - 1), git(m - 2)];
      return d;
    })(n);
    return { kok, hepsi };
  };

  A.KOSE = [[0, 0], [4, 0], [3, 1], [0, 2]];
  A.icinde = (x, y) => x >= -1e-9 && y >= -1e-9 && x + y <= 4 + 1e-9 && x + 3 * y <= 6 + 1e-9;

  L.algoritma = A;

  /* ==================== çizim araçları ==================== */
  const sakin = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tr = (x, k = 0) => x.toLocaleString('tr-TR', { minimumFractionDigits: k, maximumFractionDigits: k });
  const svg = (w, h, ic, ad) => `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${ad}">${ic}</svg>`;
  const yazi = (x, y, s, sinif = '', ek = '') => `<text x="${x}" y="${y}" class="${sinif}" ${ek}>${s}</text>`;
  const kare = (x, y, w, h, sinif, ek = '') => `<rect x="${x}" y="${y}" width="${Math.max(w, 0)}" height="${h}" class="${sinif}" ${ek}/>`;
  const cizgi = (a, b, sinif) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" class="${sinif}"/>`;
  const rastgele = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const secim = (ad, liste, secili) => `<div class="sec" role="group" aria-label="${ad}">${liste.map(([k, y]) => `<button type="button" data-${ad}="${k}" aria-pressed="${String(k) === String(secili)}">${y}</button>`).join('')}</div>`;
  /** Seçim düğmeleri: basılınca durum[ad] değişir, sonra() çağrılır. */
  function secBagla(kutu, durum, sonra) {
    kutu.addEventListener('click', (e) => {
      const b = e.target.closest('.sec:not(.sur) button');
      if (!b) return;
      const [ad, d] = Object.entries(b.dataset)[0];
      durum[ad] = d;
      b.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      sonra(ad);
    });
  }
  /** Oynat/Durdur, Adım, Baştan. adim(): bir ilerlet, sürüyorsa true. Hareket istemeyen için Oynat doğrudan sona gider. */
  function sur(kutu, { adim, bas, ms }) {
    const [oynat, tek, basa] = kutu.querySelectorAll('.sur button');
    let z = 0;
    const dur = () => { clearTimeout(z); z = 0; oynat.textContent = sakin() ? 'Sona git' : 'Oynat ▸'; };
    const son = () => { dur(); oynat.disabled = tek.disabled = true; };
    const don = () => { if (!kutu.isConnected) { z = 0; return; } if (adim()) z = setTimeout(don, ms()); else son(); };
    oynat.onclick = () => {
      if (z) dur();
      else if (sakin()) { while (adim()); son(); } else { oynat.textContent = 'Durdur'; don(); }
    };
    tek.onclick = () => { dur(); if (!adim()) son(); };
    basa.onclick = () => { dur(); oynat.disabled = tek.disabled = false; bas(); };
    dur();
    return basa.onclick;
  }
  const SUR = '<div class="sec sur"><button type="button" class="ana">Oynat ▸</button><button type="button">Adım</button><button type="button">Baştan</button></div>';
  const ORTAK = `
    .n { margin: 8px 0 0; font-size: 15px; } .n b { color: var(--accent); } .n b.k { color: var(--no); } .n b.s { color: var(--signal); } .n b.w { color: var(--warn); }
    .kay { font-size: 13px; color: var(--muted); margin-top: 6px; } .iki { display: grid; gap: 10px; } @container (min-width: 620px) { .iki { grid-template-columns: 1fr 1fr; } }
    .iki h5 { margin: 0 0 4px; font-size: 15px; font-weight: 600; } svg text { font-size: 13px; } .sol { text-anchor: start; } .sag { text-anchor: end; } .m { fill: var(--muted); } .kal { font-weight: 700; }
    .fa { fill: var(--accent); } .fn { fill: var(--no); } .fs { fill: var(--signal); } .fw { fill: var(--warn); } .fc { fill: var(--accent-soft); stroke: var(--accent-mid); } .fb { fill: var(--card); stroke: var(--muted); } .fd { fill: var(--no-soft); stroke: var(--no); } .fz { fill: var(--warn-soft); stroke: var(--warn); }
    .fl { fill: var(--line); } .ck { stroke: var(--muted); stroke-opacity: .55; stroke-width: 1.5; } .ca { stroke: var(--accent); stroke-width: 3.5; } .cs { stroke: var(--signal); stroke-width: 3; } .cn { stroke: var(--no); stroke-width: 2.5; fill: none; } .cw { stroke: var(--warn); stroke-width: 2.5; stroke-dasharray: 5 4; } .kon { paint-order: stroke; stroke: var(--card); stroke-width: 4px; stroke-linejoin: round; }`;
  const ekle = (ad, t) => L.adimlar.ekle(ad, { ...t, css: ORTAK + (t.css || '') });

  /* ==================== Bölüm 1 ==================== */
  function sure(lg) {   // lg: işlem sayısının log10'u, saniyede 10⁹ işlem
    const s = lg - 9;
    if (s > 7.5) { const y = s - Math.log10(31557600); return y > 10.14 ? 'evrenin yaşından uzun' : y >= 6 ? `${tr(10 ** (y - 6))} milyon yıl` : `${tr(10 ** y)} yıl`; }
    const x = 10 ** s, b = [[86400, 'gün'], [3600, 'saat'], [60, 'dk'], [1, 'sn'], [1e-3, 'ms'], [1e-6, 'µs'], [0, 'ns']].find(([k]) => x >= k), v = x / (b[0] || 1e-9);
    return `${tr(v, v < 10 && b[0] !== 0 ? 1 : 0)} ${b[1]}`;
  }
  A.sure = sure;
  ekle('alg-buyume', {
    ad: 'n büyüdükçe kim ne kadar bekletir?',
    css: `.t { display: grid; grid-template-columns: 52px 1fr 92px 60px; gap: 6px 8px; align-items: center; font-size: 14px; } .t > :nth-child(4n) { text-align: right; } .t .c { height: 14px; border-radius: 4px; background: var(--accent-mid); transition: width .2s; min-width: 2px; } .t .c.k { background: var(--no); } .t .b { font-size: 12.5px; color: var(--muted); }
      @media (prefers-reduced-motion: reduce) { .t .c { transition: none; } }`,
    canli(kutu) {
      kutu.innerHTML = `<label>n <input type="range" min="0" max="60" value="10" aria-label="n"><output></output></label><div class="t"></div><p class="n"></p><p class="kay">Saniyede bir milyar işlem yapan bir bilgisayar varsayıldı. Çubuklar logaritmik: her eşit uzama 10 kat iş demek.</p>`;
      const r = kutu.querySelector('input'), t = kutu.querySelector('.t');
      const ciz = () => {
        const n = Math.round(10 ** (r.value / 10));
        kutu.querySelector('output').textContent = tr(n);
        t.innerHTML = '<span class="b">sınıf</span><span class="b">iş</span><span class="b">süre</span><span class="b">n 2 katı</span>' + Object.entries(A.SINIF).map(([ad, f]) => {
          const lg = f(n), kat = f(2 * n) - lg, uzun = lg - 9 > 0;
          return `<strong>${ad}</strong><span class="c ${uzun ? 'k' : ''}" style="width:${Math.min(100, Math.max(1, lg / 18 * 100))}%"></span><span>${sure(lg)}</span><span>${kat > 4 ? `×10<sup>${tr(kat)}</sup>` : `×${tr(10 ** kat, 10 ** kat < 3.95 ? 1 : 0)}`}</span>`;
        }).join('');
        const gec = Object.entries(A.SINIF).filter(([, f]) => f(n) > 9).map(([ad]) => ad);
        kutu.querySelector('.n').innerHTML = gec.length ? `n = ${tr(n)}: <b class="k">${gec.join(', ')}</b> bir saniyeyi aştı. Ötekiler hâlâ anında bitiyor.` : `n = ${tr(n)}: hepsi bir saniyeden kısa. Küçük n’de fark görünmez, kaydırıcıyı sağa çek.`;
      };
      r.oninput = ciz; ciz();
    },
  });

  const G_ = { n: [(n) => n, 'n'], n2: [(n) => n * n, 'n²'], kok: [(n) => Math.sqrt(n), '√n'] };
  ekle('alg-osinir', {
    ad: 'c ve n₀ ara: 3n + 20 hangi g(n)’nin altında kalır?',
    canli(kutu) {
      const d = { g: 'n' }, t = (n) => 3 * n + 20;
      kutu.innerHTML = `${secim('g', Object.entries(G_).map(([k, v]) => [k, `g(n) = ${v[1]}`]), 'n')}<label>c <input type="range" min="1" max="10" value="3" aria-label="c"><output></output></label><div class="r"></div><p class="n" aria-live="polite"></p>`;
      const r = kutu.querySelector('input');
      const ciz = () => {
        const c = +r.value, [g, ad] = G_[d.g], n0 = A.n0(t, g, c), X = (n) => 30 + n * 8, Y = (v) => 200 - v * 1.15;
        const egri = (f, sinif) => { let p = ''; for (let n = 0; n <= 40; n += 0.25) { const y = Y(f(n)); if (y < 8) break; p += `${p ? 'L' : 'M'}${X(n)} ${y.toFixed(1)}`; } return `<path d="${p}" class="${sinif}" fill="none"/>`; };
        kutu.querySelector('output').textContent = c;
        kutu.querySelector('.r').innerHTML = svg(360, 236, (n0 !== null && n0 <= 40 ? kare(X(n0), 8, X(40) - X(n0), 192, 'fc', 'stroke="none" style="stroke:none"') + cizgi([X(n0), 8], [X(n0), 200], 'cw') + yazi(X(n0), 216, `n₀ = ${n0}`, 'fw kal') : '')
          + cizgi([30, 200], [352, 200], 'ck') + cizgi([30, 8], [30, 200], 'ck') + yazi(352, 216, 'n', 'sag m') + egri(t, 'cn') + egri((n) => c * g(n), 'ca')
          + yazi(36, 22, `yeşil: ${c}·${ad}`, 'sol fa kal') + yazi(36, 40, 'kırmızı: 3n + 20', 'sol fn kal'), '3n+20 ve c·g(n) eğrileri');
        kutu.querySelector('.n').innerHTML = n0 !== null ? `<b>Oldu:</b> c = ${c}, n₀ = ${n0}. n = ${n0} iken 3n + 20 = ${tr(t(n0))}, ${c}·${ad} = ${tr(c * g(n0))}; sonrasında yeşil hep üstte. Yani 3n + 20 ∈ O(${ad}). Başka bir çift de işe yarar.`
          : d.g === 'kok' ? '<b class="k">Olmaz:</b> hangi c’yi seçersen seç, n büyüyünce 3n öne geçer. 3n + 20 ∉ O(√n).' : `<b class="k">Bu c yetmez:</b> ${c}n, 3n + 20’yi hiç yakalayamaz. c’yi büyüt.`;
      };
      secBagla(kutu, d, ciz); r.oninput = ciz; ciz();
    },
  });

  /* ==================== Bölüm 2 ==================== */
  ekle('alg-ozyineleme', {
    ad: 'Özyineleme ağacını kendin kur',
    canli(kutu) {
      const d = { a: 2, bol: 0, ek: 0 };
      kutu.innerHTML = `${secim('a', [[1, '1 çağrı'], [2, '2 çağrı'], [3, '3 çağrı']], 2)}<div class="ayar">${secim('bol', [[0, 'n − 1'], [1, 'n / 2']], 0)}${secim('ek', [[0, 'ek iş 1'], [1, 'ek iş n']], 0)}</div><label>n <input type="range" aria-label="n"><output></output></label><div class="r"></div><p class="n" aria-live="polite"></p>`;
      const r = kutu.querySelector('input');
      const ayar = () => { r.min = 0; r.max = +d.bol ? 4 : +d.a === 3 ? 4 : 5; r.value = 3; };
      const ciz = () => {
        const a = +d.a, bol = +d.bol, ek = +d.ek, n = bol ? 2 ** r.value : +r.value + 1, { kat, toplam } = A.ozyineleme(a, bol, ek, n), H = kat.length;
        const dy = Math.min(44, 200 / Math.max(H - 1, 1)), Y = (k) => 20 + k * dy, W = 236;
        let ic = '';
        const X = (k, i) => 6 + W * (i + 0.5) / kat[k].adet;
        kat.forEach((s, k) => { if (k) for (let i = 0; i < s.adet; i++) ic += cizgi([X(k - 1, Math.floor(i / a)), Y(k - 1)], [X(k, i), Y(k)], 'ck'); });
        kat.forEach((s, k) => {
          const g = W / s.adet, R = Math.min(14, g * 0.45);
          for (let i = 0; i < s.adet; i++) ic += `<circle cx="${X(k, i)}" cy="${Y(k)}" r="${Math.max(R, 1.3)}" class="${k === H - 1 ? 'fz' : 'fc'}" ${R < 4 ? 'stroke-width="0"' : ''}/>${R >= 9 ? yazi(X(k, i), Y(k) + 4.5, s.n, '', 'style="font-size:12px"') : ''}`;
          ic += yazi(354, Y(k) + 4.5, `${s.adet} × ${s.is} = ${tr(s.adet * s.is)}`, 'sag');
        });
        kutu.querySelector('output').textContent = n;
        kutu.querySelector('.r').innerHTML = svg(360, Y(H - 1) + 22, ic, 'Özyineleme ağacı');
        const bag = `T(n) = ${a > 1 ? a : ''}T(${bol ? 'n/2' : 'n−1'}) + ${ek ? 'n' : '1'}`;
        const us = { 1: 'n', 2: '2ⁿ', 3: '3ⁿ' };
        const sinif = bol ? (a === 1 ? (ek ? 'n' : 'log n') : a === 2 ? (ek ? 'n log n' : 'n') : `n^log₂3 ≈ n<sup>1,58</sup>`) : a === 1 ? (ek ? 'n²' : 'n') : us[a];
        kutu.querySelector('.n').innerHTML = `${bag}, T(1) = 1. ${H} kat, toplam iş <b>${tr(toplam)}</b>. Sınıfı Θ(${sinif}).`;
      };
      secBagla(kutu, d, (ad) => { if (ad !== 'ek') ayar(); ciz(); }); r.oninput = ciz; ayar(); ciz();
    },
  });

  /* ==================== Bölüm 3 ==================== */
  ekle('alg-gezme', {
    ad: 'Aynı labirent: BFS halka halka, DFS dibe kadar',
    css: '.hc { cursor: pointer; } .r svg { max-width: 460px; }',
    canli(kutu) {
      const EN = 13, BOY = 8, HEDEF = 6 * EN + 11, d = { duvar: 0 };
      const DUVAR = new Set([[5, 1], [5, 2], [5, 3], [5, 4], [5, 5], [8, 3], [8, 4], [8, 5], [8, 6], [8, 7], [9, 3], [10, 3]].map(([x, y]) => y * EN + x));
      kutu.innerHTML = `<div class="sec"><button type="button" data-duvar="0" aria-pressed="true">Boş alan</button><button type="button" data-duvar="1" aria-pressed="false">Duvarlı</button></div>
        <div class="iki"><div><h5>BFS: kuyruk</h5><div class="r"></div></div><div><h5>DFS: yığın</h5><div class="r"></div></div></div>${SUR}<p class="n" aria-live="polite"></p><p class="kay">B başlangıç, H hedef. Başka bir hücreye dokun, oradan başlasın. Sayılar başlangıçtan kaç adımda gelindiği. Komşu sırası: sağ, aşağı, sol, yukarı. Fikir: Red Blob Games.</p>`;
      const r = kutu.querySelectorAll('.r');
      let bas = 3 * EN + 2, k = 0, g;
      const ciz = () => {
        g.forEach((s, y) => {
          const bitti = k >= s.sira.length, son = s.sira[Math.min(k, s.sira.length) - 1], gor = new Set(s.sira.slice(0, k)), yol = gor.has(HEDEF) ? s.yol(HEDEF) : [];
          const enUzak = Math.max(...s.uzak.values());
          let ic = '';
          for (let h = 0; h < EN * BOY; h++) {
            const x0 = h % EN * 20, y0 = Math.floor(h / EN) * 20, duv = +d.duvar && DUVAR.has(h);
            ic += kare(x0 + 0.5, y0 + 0.5, 19, 19, 'hc', `data-h="${h}" style="fill:var(${duv ? '--muted' : gor.has(h) ? '--accent-mid' : '--bg'});fill-opacity:${duv ? 0.6 : gor.has(h) ? 0.95 - 0.7 * s.uzak.get(h) / enUzak : 1};stroke:var(--line)"`);
            if (gor.has(h) && h !== bas && h !== HEDEF) ic += yazi(x0 + 10, y0 + 13.6, s.uzak.get(h), '', 'style="font-size:10px;pointer-events:none"');
          }
          if (yol.length) ic += `<polyline points="${yol.map((h) => `${h % EN * 20 + 10},${Math.floor(h / EN) * 20 + 10}`).join(' ')}" class="cs" fill="none" style="pointer-events:none;stroke-opacity:.85"/>`;
          if (son !== undefined && !bitti) ic += kare(son % EN * 20 + 1.5, Math.floor(son / EN) * 20 + 1.5, 17, 17, '', 'style="fill:none;stroke:var(--warn);stroke-width:3;pointer-events:none"');
          for (const [h, ad] of [[bas, 'B'], [HEDEF, 'H']]) ic += `<circle cx="${h % EN * 20 + 10}" cy="${Math.floor(h / EN) * 20 + 10}" r="8.5" style="fill:var(--card);stroke:var(--signal);stroke-width:2;pointer-events:none"/>` + yazi(h % EN * 20 + 10, Math.floor(h / EN) * 20 + 14, ad, 'kal', 'style="font-size:11px;pointer-events:none"');
          r[y].innerHTML = svg(EN * 20, BOY * 20, ic, y ? 'DFS ızgarası' : 'BFS ızgarası');
        });
        const uz = g.map((s) => (s.sira.slice(0, k).includes(HEDEF) ? s.uzak.get(HEDEF) : null));
        kutu.querySelector('.n').innerHTML = k <= 1 ? 'Oynat’a basmadan tahmin et: H’ye kısa yolu hangisi bulur?' : uz.some((u) => u === null) ? `${k} hücre gezildi. ${uz[0] !== null ? `BFS H’yi <b>${uz[0]}</b> adımlık yolla buldu.` : ''} ${uz[1] !== null ? `DFS H’yi <b class="s">${uz[1]}</b> adımlık yolla buldu.` : ''}` : `H’ye bulunan yol: BFS <b>${uz[0]}</b> adım, DFS <b class="s">${uz[1]}</b> adım. BFS yakından uzağa gittiği için onunki <b>en kısa</b> yoldur.`;
      };
      const kur = () => { g = [false, true].map((derin) => A.izgara(EN, BOY, +d.duvar ? DUVAR : new Set(), bas, derin)); k = 1; ciz(); };
      const adim = () => { k++; ciz(); return k < Math.max(...g.map((s) => s.sira.length)); };
      const basa = sur(kutu, { adim, bas: kur, ms: () => 90 });
      secBagla(kutu, d, (ad) => { if (ad === 'duvar') { if (+d.duvar && DUVAR.has(bas)) bas = 3 * EN + 2; basa(); } });
      kutu.addEventListener('click', (e) => { const h = e.target.dataset && e.target.dataset.h; if (h === undefined || +h === HEDEF || (+d.duvar && DUVAR.has(+h))) return; bas = +h; basa(); });
      kur();
    },
  });

  /* ==================== Bölüm 5 ==================== */
  ekle('alg-master', {
    ad: 'Master: a, b, d’yi değiştir, iş hangi kata yığılıyor?',
    canli(kutu) {
      kutu.innerHTML = `<div class="ayar">${[['a', 1, 9, 2], ['b', 2, 4, 2], ['d', 0, 3, 1]].map(([k, mn, mx, v]) => `<label>${k} <input type="range" min="${mn}" max="${mx}" value="${v}" aria-label="${k}"><output></output></label>`).join('')}</div><div class="r"></div><p class="n" aria-live="polite"></p>`;
      const s = kutu.querySelectorAll('input'), o = kutu.querySelectorAll('output');
      const ciz = () => {
        const [a, b, d] = [...s].map((x) => +x.value), m = A.master(a, b, d), en = Math.max(...m.kat);
        [a, b, d].forEach((v, i) => { o[i].textContent = v; });
        const lg = Math.abs(m.u - Math.round(m.u)) < 1e-9 ? String(Math.round(m.u)) : tr(m.u, 2), us = (x) => (x === '0' ? '1' : x === '1' ? 'n' : `n<sup>${x}</sup>`);
        kutu.querySelector('.r').innerHTML = svg(360, 172, m.kat.map((v, k) => yazi(66, 22 + k * 33, `${k}. kat`, 'sag m') + kare(74, 6 + k * 33, 200 * v / en, 24, v === en ? 'fs' : 'fa', 'rx="4"') + yazi(80 + 200 * v / en, 23 + k * 33, tr(v), 'sol kal')).join(''), 'Katlardaki iş');
        const f = us(String(d)), durum = { tepe: ['<', `iş <b class="s">tepede</b>: Θ(${f})`], esit: ['=', `her katta <b class="s">eşit</b> iş: Θ(${d ? `${f} log n` : 'log n'})`], yaprak: ['>', `iş <b class="s">yapraklarda</b>: Θ(${us(lg)})${lg.includes(',') ? ` (log<sub>${b}</sub>${a} ≈ ${lg})` : ''}`] }[m.durum];
        kutu.querySelector('.n').innerHTML = `T(n) = ${a > 1 ? a : ''}T(n/${b}) + ${f}. a = ${a} ${durum[0]} b<sup>d</sup> = ${m.bd}, ${durum[1]}. <span class="m">Çizim n = ${b ** 4} için; her kat bir üsttekinin a/b<sup>d</sup> = ${tr(a / m.bd, a % m.bd ? 2 : 0)} katı.</span>`;
      };
      s.forEach((x) => { x.oninput = ciz; }); ciz();
    },
  });

  ekle('alg-yaris', {
    ad: 'Altı sıralama yarışıyor',
    css: '.y { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 14px; } @container (min-width: 560px) { .y { grid-template-columns: 1fr 1fr 1fr; } } .y h5 { display: flex; justify-content: space-between; margin: 0 0 2px; font-size: 14px; font-weight: 600; } .y h5 span { color: var(--muted); font-weight: 400; font-variant-numeric: tabular-nums; } .y h5 span.b { color: var(--accent); font-weight: 700; } .y svg { max-width: none; background: var(--bg); border-radius: 6px; }',
    canli(kutu) {
      const N = 24, adlar = Object.keys(A.sirala), d = { girdi: 'karisik' };
      kutu.innerHTML = `${secim('girdi', [['karisik', 'Karışık'], ['neredeyse', 'Neredeyse sıralı'], ['sirali', 'Sıralı'], ['ters', 'Ters']], 'karisik')}<div class="y">${adlar.map((a) => `<div><h5>${a}<span></span></h5><div class="r"></div></div>`).join('')}</div>${SUR}<p class="n" aria-live="polite"></p><p class="kay">Bir adım = bir karşılaştırma, hepsi aynı anda ilerliyor. Quick’in pivotu ilk eleman, kabarcık "takas yoksa dur" bayraklı. Fikir: Toptal sıralama animasyonları.</p>`;
      const r = kutu.querySelectorAll('.r'), et = kutu.querySelectorAll('h5 span');
      let k = 0, f, tohum = 7;
      const dizi = () => {
        const a = Array.from({ length: N }, (_, i) => i + 1), rs = rastgele(tohum);
        if (d.girdi === 'ters') a.reverse();
        if (d.girdi === 'karisik') for (let i = N - 1; i > 0; i--) { const j = Math.floor(rs() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
        if (d.girdi === 'neredeyse') for (const i of [3, 9, 16, 20]) [a[i], a[i + 1]] = [a[i + 1], a[i]];
        return a;
      };
      const ciz = () => {
        f.forEach((s, y) => {
          const q = s[Math.min(k, s.length - 1)], bitti = k >= s.length - 1;
          r[y].innerHTML = svg(N * 6 + 4, 78, q.a.map((v, i) => kare(2 + i * 6, 76 - v * 3, 5, v * 3, bitti ? 'fa' : i === q.i || i === q.j ? 'fs' : 'm')).join(''), adlar[y]);
          et[y].textContent = bitti ? `bitti: ${s.length - 1}` : k; et[y].className = bitti ? 'b' : '';
        });
        const bit = f.map((s, y) => [s.length - 1, adlar[y]]).filter(([c]) => c <= k).sort((x, y) => x[0] - y[0]);
        kutu.querySelector('.n').innerHTML = !k ? 'Bu dizide ilk kim, son kim bitirir? Tahmin et, sonra oynat.' : bit.length < 6 ? (bit.length ? `Bitenler: ${bit.map(([c, a]) => `${a} ${c}`).join(', ')}.` : 'Yarış sürüyor.') : `Karşılaştırma sayısı: ${bit.map(([c, a], i) => `${i ? '' : '<b>'}${a} ${c}${i ? '' : '</b>'}`).join(', ')}.`;
      };
      const kur = () => { const a = dizi(); f = adlar.map((ad) => A.kareler(ad, a)); k = 0; ciz(); };
      const adim = () => { k++; ciz(); return k < Math.max(...f.map((s) => s.length - 1)); };
      const basa = sur(kutu, { adim, bas: () => { tohum++; kur(); }, ms: () => 70 });
      secBagla(kutu, d, (ad) => { if (ad === 'girdi') basa(); });
      kur();
    },
  });

  /* ==================== Bölüm 6 ==================== */
  ekle('alg-yigin', {
    ad: 'Heap’i sen kur: hangi çocukla yer değişir?',
    css: '.du { cursor: pointer; outline: none; } .du:focus-visible circle { stroke: var(--ink); stroke-width: 4; }',
    canli(kutu) {
      kutu.innerHTML = '<div class="r"></div><div class="msg" aria-live="polite"></div><div class="sec"><button type="button" class="ana" data-yok>Takas gerekmez</button><button type="button" data-goster>Göster</button><button type="button" data-yeni>Yeni dizi</button></div><p class="kay">Sıradaki düğümün çerçevesi kalın. Yer değişeceği çocuğa dokun ya da "Takas gerekmez" de. Son ebeveynden köke doğru gidiliyor.</p>';
      const m = kutu.querySelector('.msg'), rs = rastgele(Date.now());
      let h, i, k, yanlis, takas;
      const bitti = () => i < 1;
      const ciz = (son) => {
        const n = h.length - 1, yer = (q) => { const s = Math.floor(Math.log2(q)), g = 360 / 2 ** s; return [g * (q - 2 ** s + 0.5), 30 + s * 62]; };
        let ic = '';
        for (let q = 2; q <= n; q++) ic += cizgi(yer(q >> 1), yer(q), son && son.includes(q) && son.includes(q >> 1) ? 'cs' : 'ck');
        for (let q = 1; q <= n; q++) {
          const [x, y] = yer(q), cocuk = !bitti() && q >> 1 === k;
          ic += `<g ${cocuk ? `class="du" role="button" tabindex="0" data-q="${q}" aria-label="${h[q]} ile yer değiştir"` : ''}><circle cx="${x}" cy="${y}" r="27" fill="transparent"/><circle cx="${x}" cy="${y}" r="20" class="${bitti() ? 'fc' : q === k ? 'fz' : cocuk ? 'fc' : 'fb'}" stroke-width="${q === k && !bitti() ? 3.5 : 2}"/>${yazi(x, y + 6, h[q], 'kal', 'style="font-size:17px;pointer-events:none"')}</g>`;
        }
        const g = 340 / n, dy = 30 + Math.floor(Math.log2(n)) * 62 + 38;
        for (let q = 1; q <= n; q++) ic += kare(10 + (q - 1) * g + 2, dy, g - 4, 28, bitti() ? 'fc' : q === k ? 'fz' : 'fb', 'rx="5"') + yazi(10 + (q - 0.5) * g, dy + 19.5, h[q], 'kal', 'style="font-size:15px"') + yazi(10 + (q - 0.5) * g, dy + 43, q, 'm', 'style="font-size:12px"');
        kutu.querySelector('.r').innerHTML = svg(360, dy + 48, ic, 'Heap ağacı ve dizisi');
        kutu.querySelector('[data-yok]').disabled = kutu.querySelector('[data-goster]').disabled = bitti();
      };
      const soyle = (s, tip = '') => { m.className = 'msg ' + tip; m.innerHTML = s; };
      const sira = () => (bitti() ? `<strong>Heap hazır:</strong> ${h.slice(1).join(' ')}. ${takas} takas, ${yanlis ? `${yanlis} yanlış deneme` : 'hiç yanlışın yok'}.` : `Sıra ${k}. hücrede: <strong>${h[k]}</strong>. ${k !== i ? 'İndiği yerde de kontrol sürer.' : ''}`);
      const oyna = (q) => {   // q: çocuk hücresi, 0: takas yok
        const dogru = A.buyukCocuk(h, k);
        if (q !== dogru) {
          yanlis++;
          soyle(dogru ? (q ? `${h[q]} değil: iki çocuğun <strong>büyüğü</strong> ${h[dogru]}. Küçüğü çıkarsan ${h[dogru]} onun altında kalır, kural bozulur.` : `Gerekir: çocuğu ${h[dogru]}, ${h[k]} değerinden büyük.`) : `Gerekmez: ${h[k]} zaten iki çocuğundan da büyük.`, 'soru');
          return;
        }
        if (q) { [h[k], h[q]] = [h[q], h[k]]; takas++; const p = k; k = 2 * q <= h.length - 1 ? q : --i; ciz([p, q]); soyle(`${h[p]} yukarı çıktı, ${h[q]} indi. ` + sira()); } else { k = --i; ciz(); soyle('Doğru, dokunma. ' + sira()); }
      };
      const kur = (dz) => { h = [null, ...dz]; k = i = Math.floor((h.length - 1) / 2); yanlis = takas = 0; ciz(); soyle(sira()); };
      kutu.addEventListener('click', (e) => {
        const g = e.target.closest('[data-q]'), b = e.target.closest('button');
        if (g) oyna(+g.dataset.q);
        else if (b && 'yok' in b.dataset) oyna(0);
        else if (b && 'goster' in b.dataset) oyna(A.buyukCocuk(h, k));
        else if (b && 'yeni' in b.dataset) { const s = new Set(); while (s.size < 8) s.add(1 + Math.floor(rs() * 30)); kur([...s]); }
      });
      kutu.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset.q) { e.preventDefault(); oyna(+e.target.dataset.q); } });
      kur([4, 10, 3, 5, 1, 14, 8, 9]);
    },
  });

  /* ==================== Bölüm 7 ==================== */
  ekle('alg-hash', {
    ad: 'Tablo doldukça ne oluyor?',
    canli(kutu) {
      const M = 40, rs = rastgele(11), anahtar = () => Array.from({ length: M }, () => Math.floor(rs() * 1e6));
      const ort = (f) => { const t = Array(M + 1).fill(0); for (let q = 0; q < 400; q++) { const b = f(anahtar()); let s = 0; b.forEach((x, i) => { s += x; t[i + 1] += s / (i + 1) / 400; }); } return t; };
      const yo = ort((a) => A.yokla(a, M).bak), zi = ort((a) => A.zincir(a, M));
      let ks = anahtar();
      kutu.innerHTML = `<label>eleman <input type="range" min="1" max="${M}" value="20" aria-label="eleman sayısı"><output></output></label><div class="r"></div><p class="n" aria-live="polite"></p><div class="sec"><button type="button" data-baska>Başka anahtarlar</button></div><p class="kay">Üstte ${M} hücrelik tablo: yeşil kendi yerinde, kırmızı kayıp başka hücreye yerleşmiş. Altta 400 rastgele tablonun ortalaması: tabloda olan bir elemanı bulmak için bakılan hücre sayısı.</p>`;
      const r = kutu.querySelector('input');
      const ciz = () => {
        const n = +r.value, { t } = A.yokla(ks.slice(0, n), M), al = n / M, X = (q) => 34 + q * 7.9, Y = (v) => 206 - Math.min(v, 5) * 20;
        let ic = '', enUzun = 0, u = 0, kayan = 0;
        for (let q = 0; q < 2 * M; q++) { u = t[q % M] === null ? 0 : u + 1; enUzun = Math.max(enUzun, Math.min(u, M)); }
        t.forEach((v, q) => { const kendi = v !== null && v % M === q; if (v !== null && !kendi) kayan++; ic += kare(4 + q % 20 * 17.6, 4 + Math.floor(q / 20) * 24, 15.6, 20, v === null ? 'fb' : kendi ? 'fc' : 'fd', `rx="3" ${v === null ? 'style="stroke:var(--line)"' : ''}`); });
        const egri = (dz, s) => `<polyline points="${dz.slice(1).map((v, q) => `${X(q + 1)},${Y(v)}`).join(' ')}" fill="none" class="${s}"/>`;
        ic += cizgi([34, 206], [352, 206], 'ck') + [1, 3, 5].map((v) => yazi(28, Y(v) + 4, v, 'sag m')).join('') + [0.25, 0.5, 0.75, 1].map((v) => yazi(X(v * M), 222, `α=${tr(v, v % 1 ? (v === 0.5 ? 1 : 2) : 0)}`, v === 1 ? 'sag m' : 'm')).join('')
          + egri(yo, 'cn') + egri(zi, 'ca') + cizgi([X(n), 88], [X(n), 206], 'cw') + yazi(44, 100, 'kırmızı: doğrusal yoklama', 'sol fn') + yazi(44, 117, 'yeşil: zincirleme', 'sol fa');
        kutu.querySelector('output').textContent = `${n} / ${M}`;
        kutu.querySelector('.r').innerHTML = svg(360, 228, ic, 'Hash tablosu ve ortalama yoklama sayısı');
        kutu.querySelector('.n').innerHTML = `α = ${tr(al, 2)}. Kayan eleman ${kayan}, en uzun dolu dizi <b class="k">${enUzun}</b> hücre. Ortalama arama: yoklama <b class="k">${tr(yo[n], 1)}</b>, zincir <b>${tr(zi[n], 1)}</b> hücre.${al >= 0.7 ? ' Eğri burada dikleşiyor: tabloyu büyütme zamanı.' : ''}`;
      };
      r.oninput = ciz; kutu.querySelector('[data-baska]').onclick = () => { ks = anahtar(); ciz(); }; ciz();
    },
  });

  /* ==================== Bölüm 8 ==================== */
  ekle('alg-para', {
    ad: 'Açgözlü hangi miktarlarda yanılıyor?',
    css: '.p { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; min-height: 40px; font-size: 14px; } .p strong { min-width: 74px; } .p i { display: grid; place-items: center; min-width: 32px; height: 32px; border-radius: 50%; font-style: normal; border: 2px solid var(--accent-mid); background: var(--accent-soft); } .p.k i { border-color: var(--no); background: var(--no-soft); }',
    canli(kutu) {
      const d = { para: '1,3,4' };
      kutu.innerHTML = `${secim('para', [['1,3,4', '1, 3, 4'], ['1,5,6,9', '1, 5, 6, 9'], ['1,5,10,25,50', '1, 5, 10, 25, 50']], d.para)}<label>miktar <input type="range" min="1" max="99" value="6" aria-label="miktar"><output></output></label><div class="p a"></div><div class="p e"></div><div class="r"></div><p class="n" aria-live="polite"></p>`;
      const r = kutu.querySelector('input'), pul = (ad, s) => `<strong>${ad}: ${s.length}</strong>${s.map((x) => `<i>${x}</i>`).join('')}`;
      const ciz = () => {
        const P = d.para.split(',').map(Number), n = +r.value, a = A.paraAcgozlu(P, n), e = A.paraDP(P, n);
        const kotu = []; for (let q = 1; q <= 99; q++) if (A.paraAcgozlu(P, q).length > A.paraDP(P, q).length) kotu.push(q);
        kutu.querySelector('output').textContent = n;
        kutu.querySelector('.a').innerHTML = pul('Açgözlü', a); kutu.querySelector('.a').className = `p a ${a.length > e.length ? 'k' : ''}`;
        kutu.querySelector('.e').innerHTML = pul('En iyi', e);
        let ic = '';
        for (let q = 1; q <= 99; q++) ic += kare(6 + (q - 1) * 3.52, 6, 2.8, 22, kotu.includes(q) ? 'fn' : 'fl');
        kutu.querySelector('.r').innerHTML = svg(360, 48, ic + kare(4.5 + (n - 1) * 3.52, 2, 5.8, 30, '', 'style="fill:none;stroke:var(--warn);stroke-width:2"') + yazi(6, 44, '1', 'sol m') + yazi(354, 44, '99', 'sag m'), 'Miktar şeridi');
        kutu.querySelector('.n').innerHTML = (a.length > e.length ? `${n} için açgözlü <b class="k">${a.length - e.length} para fazla</b> verdi. ` : `${n} için açgözlü de en iyiyi buldu. `) + (kotu.length ? `1–99 arasında <b class="k">${kotu.length}</b> miktarda yanılıyor (kırmızı çizgiler). İlk yanıldığı: ${kotu[0]}.` : 'Bu para sisteminde 1–99 arasında hiç yanılmıyor.');
      };
      secBagla(kutu, d, ciz); r.oninput = ciz; ciz();
    },
  });

  const GRAF = { yer: { a: [32, 108], b: [122, 42], c: [122, 174], d: [238, 42], e: [238, 174], f: [328, 108] }, ayrit: [['a', 'b', 4], ['a', 'c', 5], ['b', 'c', 2], ['b', 'd', 6], ['c', 'e', 4], ['d', 'e', 3], ['d', 'f', 3], ['e', 'f', 7]] };
  A.GRAF = GRAF;
  ekle('alg-primdijkstra', {
    ad: 'Prim ile Dijkstra aynı grafta yan yana',
    css: '.du { cursor: pointer; }',
    canli(kutu) {
      const V = Object.keys(GRAF.yer);
      let bas = 'a', k = 0, s;
      kutu.innerHTML = `<div class="iki"><div><h5>Prim: etiket = ayrıtın ağırlığı</h5><div class="r"></div><p class="n"></p></div><div><h5>Dijkstra: etiket = kaynağa toplam</h5><div class="r"></div><p class="n"></p></div></div>${SUR}<p class="kay">Düğümün yanındaki sayı etiketi. Kesik çizgi: şimdilik en iyi bağ. Başka bir düğüme dokun, oradan başlasın. Fikir: VisuAlgo.</p>`;
      const r = kutu.querySelectorAll('.r'), n = kutu.querySelectorAll('.iki .n');
      const ciz = () => s.forEach((adim, y) => {
        const q = adim[k], secili = (a, b) => (q.ata[a] === b && q.bitti.includes(a)) || (q.ata[b] === a && q.bitti.includes(b)), aday = (a, b) => (q.ata[a] === b && !q.bitti.includes(a)) || (q.ata[b] === a && !q.bitti.includes(b));
        let ic = GRAF.ayrit.map(([a, b]) => cizgi(GRAF.yer[a], GRAF.yer[b], secili(a, b) ? 'ca' : aday(a, b) ? 'cw' : 'ck')).join('');
        ic += GRAF.ayrit.map(([a, b, w]) => yazi((GRAF.yer[a][0] + GRAF.yer[b][0]) / 2, (GRAF.yer[a][1] + GRAF.yer[b][1]) / 2 + 5, w, 'kon' + (secili(a, b) ? ' fa kal' : ''), 'style="font-size:15px"')).join('');
        for (const v of V) {
          const [x, yy] = GRAF.yer[v], d = q.d[v];
          ic += `<g class="du" data-v="${v}"><circle cx="${x}" cy="${yy}" r="16" class="${v === q.v ? 'fz' : q.bitti.includes(v) ? 'fc' : 'fb'}" stroke-width="2.2"/>${yazi(x, yy + 5, v, 'kal', 'style="font-size:15px;pointer-events:none"')}</g>` + yazi(x, yy < 100 ? yy - 22 : yy + 32, d === Infinity ? '∞' : d, 'fs kal kon', 'style="font-size:14px"');
        }
        r[y].innerHTML = svg(360, 212, ic, y ? 'Dijkstra' : 'Prim');
        const top = q.bitti.filter((v) => q.ata[v]).reduce((t, v) => t + GRAF.ayrit.find((e) => e.includes(v) && e.includes(q.ata[v]))[2], 0);
        const deg = q.degisen.map((g) => `${g.u} = ${y && q.d[q.v] ? `${q.d[q.v]} + ${g.w} = ` : ''}<b class="s">${g.yeni}</b>`).join(', ');
        n[y].innerHTML = k === V.length - 1 ? (y ? `Bitti. En uzak düğüm ${Math.max(...Object.values(q.d))} uzaklıkta. Ağacın toplamı ${top}.` : `Bitti. Ağacın toplamı <b>${top}</b>, en küçüğü bu.`) : `<strong>${q.v}</strong> eklendi. ${deg ? `Yeni etiket: ${deg}.` : 'Etiket değişmedi.'}`;
      });
      const kur = () => { s = [0, 1].map((y) => A.agac(V, GRAF.ayrit, bas, y)); k = 0; ciz(); };
      const basa = sur(kutu, { adim: () => { k++; ciz(); return k < V.length - 1; }, bas: kur, ms: () => 1600 });
      kutu.addEventListener('click', (e) => { const g = e.target.closest('[data-v]'); if (g) { bas = g.dataset.v; basa(); } });
      kur();
    },
  });

  ekle('alg-huffman', {
    ad: 'Kendi kelimeni Huffman’la kodla',
    css: '.g input[type=text] { flex: 1; min-width: 0; font: inherit; font-size: 16px; padding: 8px 10px; color: var(--ink); background: var(--bg); border: 1px solid var(--line); border-radius: 8px; } .k { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; font-size: 14px; } .k span { padding: 2px 9px; border: 1px solid var(--line); border-radius: 8px; } .k b { color: var(--accent); font-family: ui-monospace, Consolas, monospace; }',
    canli(kutu) {
      kutu.innerHTML = `<label>kelime <input type="text" maxlength="20" value="YARIYIL SONU" autocomplete="off" spellcheck="false" aria-label="kelime"></label><label>birleştirme <input type="range" min="0" aria-label="birleştirme sayısı"><output></output></label><div class="r"></div><div class="k"></div><p class="n" aria-live="polite"></p><p class="kay">Kaydırıcıyı sola çek, ağacı baştan kur: her adımda en hafif iki ağaç birleşir. Eşitlikte önce gelen alındı. Boşluk _ diye yazıldı.</p>`;
      const [y, r] = kutu.querySelectorAll('input');
      let h, f;
      const ciz = () => {
        const L_ = f.length, var_ = h.hepsi.slice(0, L_ + +r.value), W = 350;
        let sira = 0, enDer = 1; const yer = new Map();
        (function git(d, k) { enDer = Math.max(enDer, k); const x = d.ad !== undefined ? 5 + W * (sira++ + 0.5) / L_ : (git(d.sol, k + 1) + git(d.sag, k + 1)) / 2; yer.set(d.no, [x, k]); return x; })(h.kok, 0);
        const dy = Math.min(46, 250 / enDer), P = (d) => [yer.get(d.no)[0], 20 + yer.get(d.no)[1] * dy];
        let ic = '';
        for (const d of var_) if (d.sol) [d.sol, d.sag].forEach((c, b) => { const p = P(d), q = P(c); ic += cizgi(p, q, b ? 'cs' : 'ck') + yazi((p[0] + q[0]) / 2 + (b ? 7 : -7), (p[1] + q[1]) / 2 + 2, b, b ? 'fs kal kon' : 'kon', 'style="font-size:12px"'); });
        for (const d of var_) {
          const p = P(d), son = +r.value && d === var_[var_.length - 1];
          ic += d.sol ? `<circle cx="${p[0]}" cy="${p[1]}" r="13" class="${son ? 'fz' : 'fc'}" stroke-width="2"/>` + yazi(p[0], p[1] + 4.5, d.w, 'kal', 'style="font-size:13px"') : kare(p[0] - Math.min(14, W / L_ / 2 - 1), p[1] - 13, Math.min(28, W / L_ - 2), 32, 'fb', 'rx="5"') + yazi(p[0], p[1] + 1, d.ad, 'kal', 'style="font-size:14px"') + yazi(p[0], p[1] + 15, d.w, 'm', 'style="font-size:12px"');
        }
        const tam = +r.value === +r.max, sabit = Math.max(1, Math.ceil(Math.log2(L_))), top = f.reduce((t, [, w]) => t + w, 0);
        kutu.querySelector('output').textContent = `${r.value} / ${r.max}`;
        kutu.querySelector('.r').innerHTML = svg(360, 42 + enDer * dy, ic, 'Huffman ağacı');
        kutu.querySelector('.k').innerHTML = tam ? f.map(([ad]) => `<span>${ad} <b>${h.kod[ad]}</b></span>`).join('') : '';
        const s = var_[var_.length - 1];
        kutu.querySelector('.n').innerHTML = tam ? `Toplam <b>${h.bit} bit</b>, harf başına ${tr(h.bit / top, 2)}. Sabit uzunlukla ${sabit} · ${top} = ${sabit * top} bit olurdu.` : +r.value ? `Son birleşen: ${s.sol.w} + ${s.sag.w} = <b class="w">${s.w}</b>. Sıradaki en hafif iki ağaç hangileri?` : 'Harfler ve kaçar kez geçtikleri. En hafif ikisi hangisi?';
      };
      const kur = () => {
        const say = new Map();
        for (const c of y.value.toLocaleUpperCase('tr-TR').replace(/[ _]/g, '_').replace(/[<>&"]/g, '')) if (say.has(c) || say.size < 11) say.set(c, (say.get(c) || 0) + 1);
        f = [...say];
        if (f.length < 2) { kutu.querySelector('.r').innerHTML = kutu.querySelector('.k').innerHTML = ''; kutu.querySelector('.n').textContent = 'En az iki farklı harf yaz.'; r.disabled = true; return; }
        r.disabled = false; h = A.huffman(f); r.max = f.length - 1; r.value = r.max; ciz();
      };
      y.oninput = kur; r.oninput = ciz; kur();
    },
  });

  /* ==================== Bölüm 9 ==================== */
  ekle('alg-fib', {
    ad: 'Hatırlamak ağacı nasıl buduyor?',
    canli(kutu) {
      const d = { hatirla: 0 };
      kutu.innerHTML = `${secim('hatirla', [[0, 'Hatırlamadan'], [1, 'Tabloya yazarak']], 0)}<label>n <input type="range" min="3" max="7" value="6" aria-label="n"><output></output></label><div class="r"></div><p class="n" aria-live="polite"></p><p class="kay">Yeşil: ilk kez hesaplanan. Kırmızı: daha önce hesaplanmış, yeniden hesaplanıyor. Turuncu: tablodan okundu, altı açılmadı. Fikir: VisuAlgo.</p>`;
      const r = kutu.querySelector('input');
      const cagri = (n) => { const c = [0, 1, 1]; for (let i = 3; i <= n; i++) c[i] = c[i - 1] + c[i - 2] + 1; return c[n]; };
      const ciz = () => {
        const n = +r.value, h = !!+d.hatirla, { kok, hepsi } = A.fib(n, h), tam = A.fib(n, false), yap = tam.hepsi.filter((q) => !q.alt.length).length;
        let sira = 0, ic = '', ust = '';
        // Yerler her iki kipte aynı kalsın diye tam ağaca göre
        (function git(q, g, k) {
          let x;
          if (!q.alt.length) x = 5 + 350 * (sira++ + 0.5) / yap;
          const y = 20 + k * 42, c = g && g.alt.length ? g.alt : [];
          if (q.alt.length) { const xs = q.alt.map((a, i) => git(a, c[i], k + 1)); x = (xs[0] + xs[1]) / 2; if (g && c.length) xs.forEach((v) => { ic += cizgi([x, y], [v, y + 42], 'ck'); }); }
          if (g) ust += `<circle cx="${x}" cy="${y}" r="12.5" class="${!g.tekrar ? 'fc' : h ? '' : 'fd'}" stroke-width="2" ${g.tekrar && h ? 'style="fill:var(--warn-soft);stroke:var(--signal)"' : ''}/>` + yazi(x, y + 5, g.m, 'kal');
          return x;
        })(tam.kok, kok, 0);
        kutu.querySelector('output').textContent = n;
        kutu.querySelector('.r').innerHTML = svg(360, 20 + (n - 2) * 42 + 18, ic + ust, 'Fibonacci çağrı ağacı');
        const tek = hepsi.filter((q) => q.tekrar).length;
        kutu.querySelector('.n').innerHTML = h ? `F(${n}) için <b>${hepsi.length}</b> çağrı (hatırlamadan ${tam.hepsi.length}). n = 40 olsa ${tr(cagri(40))} yerine ${tr(2 * 40 - 3)}.` : `F(${n}) için ${hepsi.length} çağrı, <b class="k">${tek}</b> tanesi tekrar. n = 40 olsa ${tr(cagri(40))} çağrı.`;
      };
      A.fibCagri = cagri;
      secBagla(kutu, d, ciz); r.oninput = ciz; ciz();
    },
  });

  /* ==================== Bölüm 11 ==================== */
  const HEDEF = { '3,5': '3x + 5y', '3,1': '3x + y', '1,3': 'x + 3y', '1,1': 'x + y' };
  ekle('alg-lp', {
    ad: 'Hedef doğrusunu kaydır: bölgeye en son nerede değiyor?',
    canli(kutu) {
      const d = { hedef: '3,5' };
      kutu.innerHTML = `${secim('hedef', Object.entries(HEDEF), d.hedef)}<label>değer <input type="range" min="0" max="16" step="0.5" value="6" aria-label="hedefin değeri"><output></output></label><div class="r"></div><p class="n" aria-live="polite"></p>`;
      const r = kutu.querySelector('input'), X = (x) => 34 + x * 50, Y = (y) => 208 - y * 46;
      const ciz = () => {
        const [p, q] = d.hedef.split(',').map(Number), z = +r.value, deg = A.KOSE.map(([x, y]) => p * x + q * y), en = Math.max(...deg), kose = A.KOSE.filter((_, i) => deg[i] === en);
        const uc = [[z / p, 0], [0, z / q]];
        let ic = `<polygon points="${A.KOSE.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ')}" class="fc"/>` + cizgi([X(0), Y(0)], [354, Y(0)], 'ck') + cizgi([X(0), Y(0)], [X(0), 8], 'ck') + [1, 2, 3, 4, 5, 6].map((v) => yazi(X(v), 224, v, 'm')).join('') + [1, 2, 3, 4].map((v) => yazi(24, Y(v) + 4, v, 'm')).join('');
        ic += `<clipPath id="k"><rect x="34" y="8" width="320" height="200"/></clipPath><g clip-path="url(#k)">${cizgi(uc.map(([x, y]) => [X(x), Y(y)])[0], uc.map(([x, y]) => [X(x), Y(y)])[1], z > en ? 'cn' : 'cs')}</g>`;
        A.KOSE.forEach(([x, y], i) => { const son = z === en && deg[i] === en; ic += `<circle cx="${X(x)}" cy="${Y(y)}" r="${son ? 8 : 4.5}" class="${son ? 'fs' : 'fa'}"/>` + yazi(X(x) + (x ? 12 : 10), Y(y) - 10, deg[i], `sol kon ${son ? 'fs kal' : ''}`); });
        kutu.querySelector('output').textContent = tr(z, z % 1 ? 1 : 0);
        kutu.querySelector('.r').innerHTML = svg(360, 230, ic, 'Uygun bölge ve hedef doğrusu');
        const ad = HEDEF[d.hedef], v = tr(z, z % 1 ? 1 : 0);
        kutu.querySelector('.n').innerHTML = z > en ? `<b class="k">${ad} = ${v}</b> doğrusu bölgeye hiç değmiyor: bu değere ulaşılamaz. Geri çek.` : z === en ? (kose.length > 1 ? `Doğru bölgenin bir <b class="s">kenarına</b> oturdu: ${ad} = ${v} o kenarın her noktasında en iyi. Köşeler (${kose.map((k) => k.join(', ')).join(') ve (')}) yine cevapların içinde.` : `Son değdiği yer <b class="s">(${kose[0].join(', ')}) köşesi</b>: en büyük ${ad} = ${v}.`) : `Doğru hâlâ bölgenin içinden geçiyor, yani ${v}’den iyisi var. Değeri büyüt.`;
      };
      secBagla(kutu, d, ciz); r.oninput = ciz; ciz();
    },
  });
})(window.L = window.L || {});
