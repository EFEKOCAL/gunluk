/*
 * sinyaller-ve-sistemler: derse özel animasyonlar. Kullanım: adim.js'in başı, L.adimlar.ekle.
 * Çizimler SVG'dir, viewBox eni 360: telefonda yaklaşık 1:1 görünür. Hareket yalnız düğmeyle başlar.
 * Hesaplar (HESAP) çizimden ayrıdır; sınama için L.adimlar.ic.sinyal'dedir.
 */
(function (L) {
  'use strict';

  const PI = Math.PI;
  const s = (v, b = 2) => { const t = String(+(+v).toFixed(b)); return (t === '-0' ? '0' : t).replace('.', ',').replace('-', '−'); };
  const ara = (t, a, b) => (t > a && t < b ? 1 : 0);
  const u = (t) => (t > 0 ? 1 : 0);

  /* ---------- hesaplar ---------- */
  const KONV = [
    { ad: 'Hocanın örneği', x: u, h: (t) => (t > -2 && t <= 0 ? 2 + t : t > 0 && t < 2 ? 2 : 0), xl: [-4, 4], ust: 2.4, alt: 6.8, xt: [-2, 2],
      y: (t) => (t < -2 ? 0 : t < 0 ? 0.5 * t * t + 2 * t + 2 : Math.min(2 * t + 2, 6)) },
    { ad: 'İki darbe', x: (t) => ara(t, 0, 1), h: (t) => ara(t, 0, 2), xl: [-1.5, 4], ust: 1.25, alt: 1.25, xt: [-1, 1, 2, 3],
      y: (t) => Math.max(0, Math.min(t, 1, 3 - t)) },
    { ad: 't² ve pencere', x: (t) => (t > 0 && t < 1 ? t * t : 0), h: (t) => ara(t, -1, 1), xl: [-2.5, 3], ust: 1.25, alt: 0.4, xt: [-1, 1, 2],
      y: (t) => (t < -1 || t > 2 ? 0 : t < 0 ? (t + 1) ** 3 / 3 : t < 1 ? 1 / 3 : (1 - (t - 1) ** 3) / 3) },
    { ad: 'Üstel ve basamak', x: (t) => (t > 0 ? Math.exp(-t) : 0), h: u, xl: [-2, 5], ust: 1.25, alt: 1.25, xt: [-1, 1, 2, 3, 4],
      y: (t) => (t > 0 ? 1 - Math.exp(-t) : 0) },
  ];
  /** Ayrık konvolüsyon: x, h = { bas, d: [..] }. */
  const ayrikY = (x, h, n) => x.d.reduce((t, v, i) => t + v * (h.d[n - (x.bas + i) - h.bas] || 0), 0);
  /** y[n] − a·y[n−1] = x[n] */
  function fark(a, y1, giris, N) {
    const y = []; let e = y1;
    for (let n = 0; n <= N; n++) y.push(e = a * e + (giris === 'δ' ? +(n === 0) : giris === 'u' ? 1 : 0));
    return y;
  }
  /** Sarma: z(ω) = ∫ x(t)e^(−jωt) dt / bol, orta nokta kuralıyla. */
  const SAR = [
    { ad: '2cos(t) + cos(5t)', x: (t) => 2 * Math.cos(t) + Math.cos(5 * t), t0: 0, t1: 4 * PI, bol: 4 * PI, yl: [-3.3, 3.3], top: 1.2, r: 3 },
    { ad: 'e⁻ᵗu(t)', x: (t) => Math.exp(-t), t0: 0, t1: 9, bol: 1, yl: [0, 1.2], top: 1.2, r: 1.1 },
    { ad: 'Darbe, |t| < 1', x: () => 1, t0: -1, t1: 1, bol: 1, yl: [0, 1.4], top: 2.2, r: 2 },
  ];
  function sar(S, w, N = 1200) {
    let re = 0, im = 0; const d = (S.t1 - S.t0) / N;
    for (let i = 0; i < N; i++) { const t = S.t0 + (i + 0.5) * d, v = S.x(t); re += v * Math.cos(w * t); im -= v * Math.sin(w * t); }
    return [re * d / S.bol, im * d / S.bol];
  }
  /** Si(x) = ∫₀ˣ sin(v)/v dv, tablodan. */
  let SI = null;
  function Si(x) {
    if (!SI) { SI = new Float64Array(14001); const sc = (v) => (v ? Math.sin(v) / v : 1); for (let i = 1; i < SI.length; i++) { const a = (i - 1) / 100; SI[i] = SI[i - 1] + (sc(a) + 4 * sc(a + 0.005) + sc(a + 0.01)) / 600; } }
    const m = Math.min(Math.abs(x) * 100, SI.length - 2), i = Math.floor(m), v = SI[i] + (SI[i + 1] - SI[i]) * (m - i);
    return x < 0 ? -v : v;
  }
  /** |t| < 1 darbesinin yalnız |ω| < W frekanslarıyla kurulmuş hâli. */
  const darbeW = (t, W) => (Si(W * (t + 1)) - Si(W * (t - 1))) / PI;
  const NOKTA = [0, 1, 2];                                   // 4. anlatımdaki yamuğun kritik noktaları
  const yamuk = (t) => (t > 0 && t <= 1 ? 3 * t : t > 1 && t < 2 ? 3 : 0);
  const DALGA = [{ w: 0, A: 1 }, { w: 2, A: 2 }, { w: 10, A: 1 }];   // 1 + 2cos(2t) + cos(10t)
  const gecer = (tip, w, w1, w2) => ({ alcak: w < w1, yuksek: w > w1, bant: w > w1 && w < w2, durduran: w < w1 || w > w2 })[tip];

  /* ---------- çizim ---------- */
  const EN = 360, A = 10, B = 350;
  const st = (r, k = 2.4, ek = '') => `style="fill:none;stroke:var(--${r});stroke-width:${k};${ek}"`;
  function pano(ust, boy, xl, yl) {
    const X = (t) => A + (t - xl[0]) / (xl[1] - xl[0]) * (B - A), Y = (v) => ust + boy - (v - yl[0]) / (yl[1] - yl[0]) * boy;
    const sik = (v) => Math.max(ust - 4, Math.min(ust + boy + 4, Y(v)));
    const nok = (f, a, b, n = 420) => { const p = []; for (let i = 0; i <= n; i++) { const t = a + (b - a) * i / n; p.push(X(t).toFixed(1) + ' ' + sik(f(t)).toFixed(1)); } return p; };
    return {
      X, Y,
      eksen: (ad, xt, birim, yt = []) => `<line x1="${A}" x2="${B}" y1="${Y(0)}" y2="${Y(0)}" ${st('muted', 1)}/>${xl[0] <= 0 && xl[1] >= 0 ? `<line x1="${X(0)}" x2="${X(0)}" y1="${ust}" y2="${ust + boy}" ${st('line', 1.2)}/>` : ''}
        ${xt.map((t) => { const [v, y] = Array.isArray(t) ? t : [t, s(t)]; return `<line x1="${X(v)}" x2="${X(v)}" y1="${Y(0)}" y2="${Y(0) + 4}" ${st('muted', 1)}/><text class="ek" x="${X(v)}" y="${Y(0) + 15}">${y}</text>`; }).join('')}
        ${yt.map((v) => `<line x1="${X(0) - 3}" x2="${X(0) + 3}" y1="${Y(v)}" y2="${Y(v)}" ${st('muted', 1)}/><text class="ek" x="${X(0) - 6}" y="${Y(v) + 4}" style="text-anchor:end">${s(v)}</text>`).join('')}
        <text class="ek" x="${B}" y="${Y(0) - 5}" style="text-anchor:end;font-style:italic">${birim}</text><text class="ba" x="${A}" y="${ust - 8}">${ad}</text>`,
      egri: (f, r, a = xl[0], b = xl[1], ek = '', k = 2.4, n = 420) => (b > a ? `<polyline points="${nok(f, a, b, n).join(',')}" ${st(r, k, ek)}/>` : ''),
      alan: (f, r, a = xl[0], b = xl[1]) => (b > a ? `<polygon points="${X(a)} ${Y(0)},${nok(f, a, b).join(',')},${X(b)} ${Y(0)}" style="fill:var(--${r});fill-opacity:.3"/>` : ''),
      cubuk: (n, v, r, yazi, soluk) => `<g style="opacity:${soluk ? 0.35 : 1}"><line x1="${X(n)}" x2="${X(n)}" y1="${Y(0)}" y2="${sik(v)}" ${st(r, 2.6)}/><circle cx="${X(n)}" cy="${sik(v)}" r="4" style="fill:var(--${r})"/>${yazi ? `<text class="ek de2" x="${X(n)}" y="${sik(v) + (v < 0 ? 16 : -8)}">${yazi}</text>` : ''}</g>`,
      ok: (w, v, r, yazi, soluk) => `<g style="opacity:${soluk ? 0.3 : 1}"><line x1="${X(w)}" x2="${X(w)}" y1="${Y(0)}" y2="${Y(v) + 7}" ${st(r, 2.6)}/><path d="M${X(w) - 5} ${Y(v) + 9}L${X(w)} ${Y(v)}L${X(w) + 5} ${Y(v) + 9}z" style="fill:var(--${r})"/>${yazi ? `<text class="ek de2" x="${X(w)}" y="${Y(v) - 4}">${yazi}</text>` : ''}</g>`,
      dik: (t, r) => `<line x1="${X(t)}" x2="${X(t)}" y1="${ust}" y2="${ust + boy}" ${st(r, 1.2, 'stroke-dasharray:3 3')}/>`,
      nokta: (t, v, r) => `<circle cx="${X(t)}" cy="${sik(v)}" r="5" style="fill:var(--${r})"/>`,
      serit: (a, b, r) => `<rect x="${X(Math.max(a, xl[0]))}" y="${ust}" width="${Math.max(0, X(Math.min(b, xl[1])) - X(Math.max(a, xl[0])))}" height="${boy}" style="fill:var(--${r});fill-opacity:.16"/>`,
    };
  }
  const svg = (boy, ic, ad) => `<svg viewBox="0 0 ${EN} ${boy}" role="img" aria-label="${ad}">${ic}</svg>`;
  const CSS = `.ek { font-size: 12px; fill: var(--muted); paint-order: stroke; stroke: var(--card); stroke-width: 3px; } .de2 { fill: var(--ink); } .ba { font-size: 13px; text-anchor: start; }
    .msg { min-height: 0; font-variant-numeric: tabular-nums; } .fikir { margin-top: 6px; font-size: 13px; color: var(--muted); } .r1 { color: var(--accent); } .r2 { color: var(--signal); } .r3 { color: var(--no); }
    input[type=text] { font: inherit; width: 100%; min-width: 0; min-height: 40px; padding: 4px 10px; color: var(--ink); background: var(--bg); border: 1px solid var(--line); border-radius: 8px; }`;

  /**
   * Ortak iskelet. o: { ekran(d) → svg, metin(d) → html, sec: [{ ad, deger, secenek: [[değer, yazı]] }],
   *   ayar: [{ ad, etiket, min, max, adim, deger, yaz, gizle(d) }], oyna: { ad: ayar adı, sure: sn, adim: hareketi azaltanlarda bir basış }, fikir, degis(d, ad) }
   */
  function kur(o) {
    return (kutu, kok) => {
      const d = {}, az = matchMedia('(prefers-reduced-motion: reduce)').matches; let kare = 0;
      for (const x of [...(o.sec || []), ...o.ayar]) d[x.ad] = x.deger;
      kutu.innerHTML = `${(o.sec || []).map((x) => `<div class="sec" role="group" aria-label="${x.etiket}">${x.secenek.map(([v, y]) => `<button type="button" data-sec="${x.ad}" data-v="${v}">${y}</button>`).join('')}</div>`).join('')}${o.ek || ''}
        <div class="cizim"></div><div class="ayar">${o.ayar.map((x) => `<label data-l="${x.ad}"><span>${x.etiket}</span><input type="range" data-a="${x.ad}" min="${x.min}" max="${x.max}" step="${x.adim}"><output></output></label>`).join('')}</div>
        ${o.oyna ? `<div class="sec"><button type="button" class="ana" data-oyna></button></div>` : ''}<div class="msg"></div>${o.fikir ? `<p class="fikir">${o.fikir}</p>` : ''}`;
      const q = (x) => kutu.querySelector(x), dug = q('[data-oyna]'), oa = o.oyna && o.ayar.find((x) => x.ad === o.oyna.ad);
      const sinir = (x) => (x.sinir ? x.sinir(d) : [x.min, x.max]);
      function ciz() {
        for (const x of o.ayar) {
          const l = q(`[data-l="${x.ad}"]`), i = l.querySelector('input'), [a, b] = sinir(x);
          l.style.display = x.gizle && x.gizle(d) ? 'none' : ''; i.min = a; i.max = b; i.value = d[x.ad]; l.querySelector('output').textContent = (x.yaz || s)(d[x.ad]);
        }
        kutu.querySelectorAll('[data-sec]').forEach((b) => b.setAttribute('aria-pressed', String(String(d[b.dataset.sec]) === b.dataset.v)));
        q('.cizim').innerHTML = o.ekran(d); q('.msg').innerHTML = o.metin(d);
        if (dug) dug.textContent = kare ? 'Durdur' : az ? 'Bir adım ▸' : 'Oynat ▸';
      }
      const dur = () => { cancelAnimationFrame(kare); kare = 0; };
      function basla() {
        const [a, b] = sinir(oa); let son = 0, v = d[oa.ad] >= b ? a : d[oa.ad];
        if (az) { d[oa.ad] = d[oa.ad] >= b ? a : Math.min(b, d[oa.ad] + o.oyna.adim); return ciz(); }
        const don = (z) => {
          if (!kutu.isConnected) return dur();
          if (son) v += Math.min(z - son, 60) / 1000 * (b - a) / o.oyna.sure;
          son = z;
          const bitti = v >= b, m = Math.round((bitti ? b : v) / oa.adim) * oa.adim, yeni = Math.min(b, +m.toFixed(4));
          kare = bitti ? 0 : requestAnimationFrame(don);
          if (yeni !== d[oa.ad] || bitti) { d[oa.ad] = yeni; ciz(); }
        };
        kare = requestAnimationFrame(don); ciz();
      }
      kutu.addEventListener('input', (e) => {
        const a = e.target.dataset.a; dur();
        if (a) d[a] = +e.target.value; else if (o.girdi) o.girdi(d, kutu); else return;
        ciz();
      });
      kutu.addEventListener('keydown', (e) => { if (e.target.type === 'text') e.stopPropagation(); });   // harfler sayfanın kısayolu sanılmasın
      kutu.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b === dug) { if (kare) { dur(); ciz(); } else basla(); return; }
        const x = o.sec.find((y) => y.ad === b.dataset.sec); dur();
        d[x.ad] = x.secenek.find(([v]) => String(v) === b.dataset.v)[0];
        if (o.degis) o.degis(d, x.ad, kutu);
        ciz();
      });
      if (o.degis) o.degis(d, null, kutu);
      ciz();
    };
  }
  const ekle = (ad, baslik, o) => L.adimlar.ekle(ad, { ad: baslik, css: CSS, canli: kur(o) });

  /* ---------- 2.1 sürekli konvolüsyon ---------- */
  ekle('konv-surekli', 'Kaydır ve alanı izle', {
    sec: [{ ad: 'i', etiket: 'Sinyaller', deger: 0, secenek: KONV.map((k, i) => [i, k.ad]) }, { ad: 'ters', etiket: 'Hangisi katlansın', deger: 0, secenek: [[0, 'x’i katla'], [1, 'h’yi katla']] }],
    ayar: [{ ad: 't', etiket: 't', min: -4, max: 5, adim: 0.05, deger: -3, sinir: (d) => KONV[d.i].xl }],
    oyna: { ad: 't', sure: 9, adim: 0.5 },
    degis: (d, ad) => { if (ad === 'i') d.t = KONV[d.i].xl[0] + 0.5; },
    ekran(d) {
      const K = KONV[d.i], sab = d.ters ? K.x : K.h, kay = d.ters ? K.h : K.x, k = (v) => kay(d.t - v), P = pano(26, 96, K.xl, [0, K.ust]), Q = pano(172, 88, K.xl, [0, K.alt]);
      const [a, b] = d.ters ? ['x', 'h'] : ['h', 'x'];
      return svg(284, P.alan((v) => sab(v) * k(v), 'warn') + P.eksen(`${a}(τ) yerinde, ${b}(t − τ) kayıyor`, K.xt, 'τ', [1]) + P.dik(d.t, 'muted') + P.egri(sab, 'signal') + P.egri(k, 'accent')
        + Q.eksen('y(t): her an için boyalı alan', K.xt, 't', [K.alt > 6 ? 6 : K.alt > 1 ? 1 : 0.33]) + Q.egri(K.y, 'line', K.xl[0], K.xl[1], 'stroke-dasharray:4 4', 1.6) + Q.dik(d.t, 'muted') + Q.egri(K.y, 'ink', K.xl[0], d.t) + Q.nokta(d.t, K.y(d.t), 'warn'), 'Konvolüsyon: kayan sinyal ve biriken çıkış');
    },
    metin(d) { const K = KONV[d.i], y = K.y(d.t); return `<strong>y(${s(d.t)}) = boyalı alan = ${s(y, 3)}</strong><br>${d.ters ? 'Bu kez h katlandı. Boyalı şekil değişir, alanı değişmez: x * h = h * x.' : y < 1e-6 ? 'Üst üste gelen yer yok. Kaydır.' : 'Oynat’a basmadan önce y’nin nerede hızlı artacağını tahmin et.'}`; },
    fikir: 'Kesikli çizgi y’nin tamamı. Fikir: BetterExplained ve 3Blue1Brown, “katla, kaydır, topla”.',
  });

  /* ---------- 2.2 ayrık konvolüsyon ---------- */
  const kuvvet = (r) => ({ bas: 0, d: Array.from({ length: 9 }, (_, i) => r ** i) });
  const AYR = { ders: [{ bas: 1, d: [1, 1, 1] }, { bas: 0, d: [1, 1, 1] }], uu: [kuvvet(1), kuvvet(1)], ustel: [kuvvet(0.7), kuvvet(0.2)] };
  /** "3 2 1" → [3, 2, 1]; virgül ondalık ayırıcıdır. */
  const oku = (m) => { const p = m.trim().split(/[\s;]+/).map((x) => +x.replace('−', '-').replace(',', '.')); return m.trim() && p.length <= 5 && p.every((v) => isFinite(v) && Math.abs(v) <= 9) ? p : null; };
  ekle('konv-ayrik', 'Çubukları üst üste getir', {
    sec: [{ ad: 'tip', etiket: 'Diziler', deger: 'ders', secenek: [['ders', 'Ders örneği'], ['uu', 'u * u'], ['ustel', '0,7ⁿu * 0,2ⁿu'], ['kendi', 'Kendin yaz']] }],
    ek: '<div class="ayar kendi"><label><span>x</span><input type="text" data-m="x" value="1 1" inputmode="text"></label><label><span>h</span><input type="text" data-m="h" value="3 2 1" inputmode="text"></label></div>',
    ayar: [{ ad: 'n', etiket: 'n', min: -1, max: 8, adim: 1, deger: -1 }],
    oyna: { ad: 'n', sure: 9, adim: 1 },
    girdi(d, k) { d.x = oku(k.querySelector('[data-m=x]').value); d.h = oku(k.querySelector('[data-m=h]').value); },
    degis(d, ad, k) { k.querySelector('.kendi').style.display = d.tip === 'kendi' ? '' : 'none'; if (ad) d.n = -1; this.girdi(d, k); },
    cift(d) { return d.tip !== 'kendi' ? AYR[d.tip] : d.x && d.h ? [{ bas: 0, d: d.x }, { bas: 0, d: d.h }] : null; },
    ekran(d) {
      const c = this.cift(d); if (!c) return '';
      const [x, h] = c, xl = [-4.6, 8.7], tk = [-4, -2, 0, 2, 4, 6, 8], enb = (a) => Math.max(1, ...a.map(Math.abs)) * 1.35, ys = [];
      for (let n = -1; n <= 8; n++) ys.push(ayrikY(x, h, n));
      const eks = (a) => (a.some((v) => v < 0) ? -enb(a) : 0), P = pano(24, 60, xl, [eks(x.d), enb(x.d)]), R = pano(124, 60, xl, [eks(h.d), enb(h.d)]), Q = pano(228, 84, xl, [eks(ys), enb(ys)]);
      let p = '';
      x.d.forEach((v, i) => { const k = x.bas + i, j = d.n - k - h.bas; if (j >= 0 && j < h.d.length) p += `<rect x="${P.X(k) - 10}" y="20" width="20" height="166" rx="5" style="fill:var(--warn);fill-opacity:.18"/>`; });
      p += P.eksen('x[k]', tk, 'k') + x.d.map((v, i) => P.cubuk(x.bas + i, v, 'signal')).join('') + R.eksen(`h[${s(d.n)} − k]: ters dönmüş h`, tk, 'k') + h.d.map((v, i) => [d.n - h.bas - i, v]).filter(([k]) => k >= -4.5).map(([k, v]) => R.cubuk(k, v, 'accent')).join('');
      p += Q.eksen('y[n]', tk, 'n'); for (let n = -1; n <= d.n; n++) p += Q.cubuk(n, ys[n + 1], n === d.n ? 'warn' : 'ink', s(ys[n + 1]));
      return svg(330, p, 'Ayrık konvolüsyon');
    },
    metin(d) {
      const c = this.cift(d); if (!c) return 'Sayıları boşlukla ayır, en çok 5 sayı: <strong>3 2 1</strong>. Ondalık için virgül: 0,5.';
      const [x, h] = c, t = []; x.d.forEach((v, i) => { const j = d.n - x.bas - i - h.bas; if (j >= 0 && j < h.d.length) t.push(`${v < 0 ? `(${s(v)})` : s(v)}·${h.d[j] < 0 ? `(${s(h.d[j])})` : s(h.d[j])}`); });
      return `<strong>y[${s(d.n)}] = ${t.length ? (t.length > 5 ? t.slice(0, 2).join(' + ') + ' + … + ' + t[t.length - 1] : t.join(' + ')) + ' = ' : ''}${s(ayrikY(x, h, d.n), 3)}</strong><br>${t.length ? `${t.length} ortak çubuk.` : 'Ortak çubuk yok.'}${d.tip === 'kendi' ? ' İki dizi de n = 0’dan başlar. Ödevi önce kâğıtta çöz, burada denetle.' : ''}`;
    },
  });

  /* ---------- 2.3 fark denklemi ---------- */
  ekle('geri-besleme', 'y[n] = a·y[n − 1] + x[n]: a’yı değiştir', {
    sec: [{ ad: 'g', etiket: 'Giriş', deger: 'δ', secenek: [['δ', 'x = δ[n]'], ['u', 'x = u[n]'], ['0', 'giriş yok']] }],
    ayar: [{ ad: 'a', etiket: 'a', min: -1.2, max: 1.2, adim: 0.1, deger: 0.5 }, { ad: 'y1', etiket: 'y[−1]', min: 0, max: 4, adim: 1, deger: 0 }, { ad: 'n', etiket: 'n', min: 0, max: 12, adim: 1, deger: 3 }],
    oyna: { ad: 'n', sure: 8, adim: 1 },
    degis(d, ad) { if (ad === 'g' && d.g === '0' && !d.y1) d.y1 = 4; },
    ekran(d) {
      const y = fark(d.a, d.y1, d.g, 12), m = Math.max(1, ...y.map(Math.abs)) * 1.3, P = pano(26, 170, [-1.7, 12.6], [Math.min(...y) < 0 ? -m : 0, m]);
      return svg(224, P.eksen('y[n]', [0, 2, 4, 6, 8, 10, 12], 'n') + P.cubuk(-1, d.y1, 'signal', d.y1 ? s(d.y1) : '') + y.map((v, n) => (n > d.n ? '' : P.cubuk(n, v, n === d.n ? 'warn' : 'accent', n < 4 || n === d.n ? s(v) : ''))).join(''), 'Fark denkleminin çıkışı');
    },
    metin(d) {
      const y = fark(d.a, d.y1, d.g, 12), e = d.n ? y[d.n - 1] : d.y1, x = d.g === 'δ' ? +(d.n === 0) : d.g === 'u' ? 1 : 0, k = Math.abs(d.a) < 0.999;
      const p = (v) => (v < 0 ? `(${s(v, 3)})` : s(v, 3));
      return `<strong>y[${d.n}] = ${p(d.a)}·${p(e)} + ${x} = ${s(y[d.n], 3)}</strong><br>${k ? (d.g === 'u' ? `|a| < 1: çıkış 1/(1 − a) = ${s(1 / (1 - d.a), 3)} değerine oturur.` : '|a| < 1: söner, sistem kararlı.') : Math.abs(d.a) < 1.001 ? '|a| = 1: h sönmez, mutlak toplamı sonsuz. Kararsız.' : '|a| > 1: her adımda büyür, kararsız.'}${d.a < 0 ? ' a eksi: işaret her adımda değişir.' : ''}`;
    },
    fikir: 'Turuncu çubuk başlangıç değeri. Fikir: MIT 6.003, geri besleme döngüsünde dolaşan sinyal.',
  });

  /* ---------- 3.1 sarma ---------- */
  ekle('fourier-sarma', 'Sinyali çembere sar, frekansını bul', {
    sec: [{ ad: 'i', etiket: 'Sinyal', deger: 0, secenek: SAR.map((k, i) => [i, k.ad]) }],
    ayar: [{ ad: 'w', etiket: 'ω', min: 0, max: 7, adim: 0.05, deger: 0.4 }],
    oyna: { ad: 'w', sure: 14, adim: 0.5 },
    degis: (d, ad) => { if (ad) d.w = 0; },
    ekran(d) {
      const S = SAR[d.i], T = pano(26, 60, [Math.min(0, S.t0) - (S.t0 < 0 ? 0.6 : 0), S.t0 < 0 ? 1.6 : S.t1], S.yl), Q = pano(302, 76, [0, 7], [0, S.top]), cx = 180, cy = 196, k = 74 / S.r, z = sar(S, d.w), p = [];
      for (let i = 0; i <= 900; i++) { const t = S.t0 + (S.t1 - S.t0) * i / 900, v = S.x(t) * k; p.push((cx + v * Math.cos(d.w * t)).toFixed(1) + ' ' + (cy + v * Math.sin(d.w * t)).toFixed(1)); }
      const ux = cx + z[0] * k, uy = cy - z[1] * k;
      return svg(396, T.eksen('x(t)', [], 't') + T.egri(S.x, 'accent', S.t0, S.t1)
        + `<text class="ba" x="${A}" y="116">x(t)·e^(−jωt): sarılmış hâli</text><line x1="${cx - 84}" x2="${cx + 84}" y1="${cy}" y2="${cy}" ${st('line', 1)}/><line x1="${cx}" x2="${cx}" y1="${cy - 78}" y2="${cy + 78}" ${st('line', 1)}/><polyline points="${p.join(',')}" ${st('accent', 1.5)}/><line x1="${cx}" y1="${cy}" x2="${ux}" y2="${uy}" ${st('no', 3)}/><circle cx="${ux}" cy="${uy}" r="5" style="fill:var(--no)"/>`
        + Q.eksen(S.bol === 1 ? '|X(ω)|: kırmızı okun boyu' : 'kırmızı okun boyu', [1, 2, 3, 4, 5, 6], 'ω') + Q.egri((w) => Math.hypot(...sar(S, w, 300)), 'no', 0, d.w, '', 2.4, Math.max(2, Math.round(d.w * 24))) + Q.nokta(d.w, Math.hypot(...z), 'no'), 'Sinyalin çembere sarılması');
    },
    metin(d) {
      const S = SAR[d.i], z = sar(S, d.w), m = Math.hypot(...z), tut = d.i === 0 && [1, 5].find((w) => Math.abs(d.w - w) < 0.03);
      return `<strong>ω = ${s(d.w)}: okun boyu ${s(m, 3)}</strong><br>${d.i === 0 ? (tut ? `ω sinyalin içindeki ${tut}’e denk geldi. Sarım bir yana yığıldı, ok uzadı.` : 'Uçlar her yana dağılınca birbirini götürür, ok kısalır. Hangi ω’larda uzayacak?') : `Ok, ∫ x(t)e^(−jωt)dt integralinin kendisi: X(ω) = ${s(z[0], 3)} ${z[1] < -5e-4 ? '−' : '+'} j${s(Math.abs(z[1]), 3)}${d.i === 1 ? ' = 1/(1 + jω)' : ' = 2sinω/ω'}.`}`;
    },
    fikir: 'Kosinüslerde integral sinyalin süresine bölünmüştür; süre sonsuza giderse tepeler impuls olur. Fikir: 3Blue1Brown, sarma makinesi.',
  });

  /* ---------- 3.1 frekanslardan geri kurma ---------- */
  ekle('frekans-ekle', 'Frekansları ekledikçe darbe geri gelir', {
    ayar: [{ ad: 'W', etiket: 'W', min: 1, max: 40, adim: 0.5, deger: 3 }],
    oyna: { ad: 'W', sure: 10, adim: 4 },
    ekran(d) {
      const f = (w) => (w ? 2 * Math.sin(w) / w : 2), P = pano(26, 92, [-42, 42], [-0.55, 2.1]), Q = pano(170, 100, [-3, 3], [-0.25, 1.35]);
      return svg(290, P.serit(-d.W, d.W, 'accent') + P.eksen('X(ω) = 2sinω/ω, kullanılan kısım |ω| < W', [-40, -20, 20, 40], 'ω') + P.egri(f, 'line', -42, 42, '', 1.6, 700) + P.egri(f, 'signal', -d.W, d.W, '', 2.2, 700)
        + Q.eksen('geri dönülen x(t)', [-2, -1, 1, 2], 't', [1]) + Q.egri((t) => ara(t, -1, 1), 'muted', -3, 3, 'stroke-dasharray:4 4', 1.6) + Q.egri((t) => darbeW(t, d.W), 'accent', -3, 3, '', 2.4, 600), 'Sınırlı frekansla geri kurulan darbe');
    },
    metin: (d) => `<strong>Yalnız |ω| < ${s(d.W)} frekansları kullanıldı.</strong><br>${d.W < 5 ? 'Alçak frekanslar kaba şekli verir: yumuşak bir tepe.' : d.W < 20 ? 'Yüksek frekanslar geldikçe kenarlar dikleşiyor.' : 'Keskin köşe yüksek frekans ister. Kenardaki küçük taşma incelir ama yüksekliği hep yaklaşık aynı kalır.'}`,
    fikir: 'Ters Fourier integralinin sınırları −W ile W alınmıştır. Fikir: Jez Swanson, dalgaları tek tek ekleme.',
  });

  /* ---------- 3.2 modülasyon ---------- */
  ekle('modulasyon', 'Kosinüsle çarp, spektrum taşınsın', {
    ayar: [{ ad: 'm', etiket: 'ses ωₘ', min: 1, max: 3, adim: 0.5, deger: 1 }, { ad: 'c', etiket: 'taşıyıcı ω₀', min: 0, max: 14, adim: 1, deger: 0 }],
    oyna: { ad: 'c', sure: 6, adim: 2 },
    ekran(d) {
      const P = pano(26, 92, [0, 2 * PI], [-1.25, 1.25]), Q = pano(172, 86, [-18.5, 18.5], [0, d.c ? 2.1 : 4]), w = [d.c - d.m, d.c + d.m], h = d.c ? PI / 2 : PI;
      const ok = d.c === 0 ? [-d.m, d.m] : [...new Set([w[0], w[1], -w[0], -w[1]].map((v) => (Object.is(v, -0) ? 0 : v)))];
      return svg(280, P.eksen('cos(ωₘt)·cos(ω₀t)', [], 't') + P.egri((t) => Math.cos(d.m * t), 'signal', 0, 2 * PI, 'stroke-dasharray:4 4', 1.6) + P.egri((t) => -Math.cos(d.m * t), 'signal', 0, 2 * PI, 'stroke-dasharray:4 4', 1.6) + P.egri((t) => Math.cos(d.m * t) * Math.cos(d.c * t), 'accent')
        + Q.eksen('spektrum', [-15, -10, -5, 5, 10, 15], 'ω') + (d.c ? Q.dik(d.c, 'signal') + Q.dik(-d.c, 'signal') : '') + ok.map((v) => Q.ok(v, d.c && v === 0 ? 2 * h : h, 'accent')).join(''), 'Modülasyon');
    },
    metin: (d) => (d.c === 0 ? `<strong>ω₀ = 0: çarpan 1, yalnız ses var.</strong><br>Oklar ±${s(d.m)}’de, boyları π. Taşıyıcıyı büyütünce nereye giderler?` : `<strong>Oklar ±${s(Math.abs(d.c - d.m))} ve ±${s(d.c + d.m)}’de, boyları π/2.</strong><br>Sesin iki oku olduğu gibi ±${s(d.c)} çevresine taşındı, boyları yarıya indi.`),
    fikir: 'Turuncu kesikli çizgi sesin kendisi, dalganın dış sınırıdır.',
  });

  /* ---------- 3.3 süzgeç ---------- */
  ekle('suzgec', 'Süzgeci gezdir, çıkışı izle', {
    sec: [{ ad: 'tip', etiket: 'Süzgeç', deger: 'alcak', secenek: [['alcak', 'Alçak geçiren'], ['yuksek', 'Yüksek geçiren'], ['bant', 'Band geçiren'], ['durduran', 'Band durduran']] }],
    ayar: [{ ad: 'w1', etiket: 'ω₁ (kesim)', min: 0.5, max: 12.5, adim: 1, deger: 5.5 }, { ad: 'w2', etiket: 'ω₂', min: 0.5, max: 12.5, adim: 1, deger: 11.5, gizle: (d) => d.tip === 'alcak' || d.tip === 'yuksek' }],
    ekran(d) {
      const g = DALGA.filter((c) => gecer(d.tip, c.w, d.w1, d.w2)), yaz = (v) => ({ 1: 'π', 2: '2π' })[v], P = pano(30, 86, [-14, 14], [0, 2.9]), Q = pano(166, 100, [0, 2 * PI], [-3.4, 4.6]), f = (l) => (t) => l.reduce((a, c) => a + c.A * Math.cos(c.w * t), 0);
      const { w1, w2 } = d, ser = { alcak: [[-w1, w1]], yuksek: [[-14, -w1], [w1, 14]], bant: w2 > w1 ? [[-w2, -w1], [w1, w2]] : [], durduran: w2 > w1 ? [[-14, -w2], [-w1, w1], [w2, 14]] : [[-14, 14]] }[d.tip];
      return svg(278, ser.map(([a, b]) => P.serit(a, b, 'accent')).join('') + P.eksen('spektrum: boyalı yer geçer', [-10, -5, 5, 10], 'ω') + DALGA.flatMap((c) => (c.w ? [-c.w, c.w] : [0]).map((w) => P.ok(w, c.w ? c.A : 2, g.includes(c) ? 'accent' : 'muted', yaz(c.w ? c.A : 2), !g.includes(c)))).join('')
        + Q.eksen('kesikli: giriş, düz: çıkış', [], 't') + Q.egri(f(DALGA), 'muted', 0, 2 * PI, 'stroke-dasharray:3 4', 1.4) + Q.egri(f(g), 'accent', 0, 2 * PI, '', 2.6), 'İdeal süzgeç');
    },
    metin(d) {
      const g = DALGA.filter((c) => gecer(d.tip, c.w, d.w1, d.w2)), t = g.map((c) => (c.w ? `${c.A > 1 ? c.A : ''}cos(${c.w}t)` : '1')).join(' + ') || '0';
      return `Giriş: x(t) = 1 + 2cos(2t) + cos(10t)<br><strong>Çıkış: y(t) = ${t}</strong><br>${(d.tip === 'bant' || d.tip === 'durduran') && d.w2 <= d.w1 ? 'ω₂, ω₁’den büyük olmalı.' : 'Sabit 1’in frekansı 0’dır: ortası kesilirse dalga aşağı iner.'}`;
    },
  });

  /* ---------- 1.4 x(at + b) ---------- */
  ekle('kaydir-olcekle', 'x(at + b): kaydırıcılarla dene', {
    ayar: [{ ad: 'a', etiket: 'a', min: -2, max: 2, adim: 0.5, deger: 1 }, { ad: 'b', etiket: 'b', min: -6, max: 6, adim: 1, deger: 0 }],
    ekran(d) {
      const a = d.a || 0.5, P = pano(26, 110, [-8, 8], [0, 3.6]);
      return svg(166, P.eksen('gri: x(t), kesikli: x(at), renkli: x(at + b)', [-6, -4, -2, 2, 4, 6], 't', [3]) + P.egri(yamuk, 'muted', -8, 8, '', 1.6, 900) + P.egri((t) => yamuk(a * t), 'signal', -8, 8, 'stroke-dasharray:4 4', 1.8, 900) + P.egri((t) => yamuk(a * t + d.b), 'accent', -8, 8, '', 2.8, 900), 'Kaydırma ve ölçekleme');
    },
    metin(d) {
      if (!d.a) return '<strong>a = 0 olmaz:</strong> x(b) tek bir sayı olur, sinyal kalmaz. Çizim a = 0,5 için.';
      const y = NOKTA.map((p) => (p - d.b) / d.a), k = -d.b / d.a, ic = `${d.a === 1 ? '' : d.a === -1 ? '−' : s(d.a)}t${d.b ? (d.b > 0 ? ' + ' : ' − ') + Math.abs(d.b) : ''}`;
      return `<strong>x(${ic}): 0, 1, 2 noktaları ${y.map((v) => s(v)).join('; ')} oldu.</strong><br>${d.a < 0 ? 'a eksi: önce ayna. ' : ''}${Math.abs(d.a) > 1 ? 'Sıkıştı. ' : Math.abs(d.a) < 1 ? 'Genişledi. ' : ''}${k ? `Kesikli şekilden ${s(Math.abs(k))} ${k > 0 ? 'sağa' : 'sola'} kaydı (−b/a).` : 'Kayma yok.'}${y.some((v) => Math.abs(v) > 8) ? ' Şeklin bir kısmı çizimin dışında.' : ''}${d.a === 2 && d.b === -6 ? '<br>b = −6 ama kayma 3: bölen 2 olduğu için.' : '<br>a = 2, b = −6 yap. Kaç birim kayacak?'}`;
    },
  });

  /* ---------- 1.3 dönen nokta ---------- */
  ekle('donen-nokta', 'e^(jωt): dön, gölgesini izle', {
    ayar: [{ ad: 't', etiket: 't', min: 0, max: 6.28, adim: 0.02, deger: 0.8 }, { ad: 'w', etiket: 'ω', min: -3, max: 3, adim: 1, deger: 1 }],
    oyna: { ad: 't', sure: 8, adim: 0.39 },
    ekran(d) {
      const cx = 72, cy = 92, r = 56, q = d.w * d.t, x = cx + r * Math.cos(q), y = cy - r * Math.sin(q), X = (t) => 152 + t / (2 * PI) * 196, Yp = (v) => cy - r * v;
      const eg = (f, c) => { const p = []; for (let i = 0; i <= 200; i++) { const t = d.t * i / 200; p.push(X(t).toFixed(1) + ' ' + Yp(f(d.w * t)).toFixed(1)); } return `<polyline points="${p.join(',')}" ${st(c)}/>`; };
      return svg(176, `<circle cx="${cx}" cy="${cy}" r="${r}" ${st('line', 1.6)}/><line x1="10" x2="134" y1="${cy}" y2="${cy}" ${st('muted', 1)}/><line x1="${cx}" x2="${cx}" y1="28" y2="156" ${st('muted', 1)}/><line x1="152" x2="350" y1="${cy}" y2="${cy}" ${st('muted', 1)}/><line x1="152" x2="152" y1="${cy - r}" y2="${cy + r}" ${st('line', 1.2)}/>
        <line x1="${x}" y1="${y}" x2="${X(d.t)}" y2="${y}" ${st('signal', 1, 'stroke-dasharray:3 3')}/><line x1="${cx}" y1="${cy}" x2="${x}" y2="${cy}" ${st('accent', 5)}/><line x1="${x}" y1="${cy}" x2="${x}" y2="${y}" ${st('signal', 5)}/><line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" ${st('ink', 2)}/><circle cx="${x}" cy="${y}" r="6" style="fill:var(--ink)"/>
        ${eg(Math.cos, 'accent')}${eg(Math.sin, 'signal')}<circle cx="${X(d.t)}" cy="${Yp(Math.cos(q))}" r="4.5" style="fill:var(--accent)"/><circle cx="${X(d.t)}" cy="${Yp(Math.sin(q))}" r="4.5" style="fill:var(--signal)"/>
        <text class="ba" x="10" y="16">karmaşık düzlem</text><text class="ba" x="152" y="16">zaman, 0 ile 2π arası</text><text class="ek" x="${X(PI)}" y="${cy + r + 18}">π</text><text class="ek" x="344" y="${cy + r + 18}">2π</text>`, 'Birim çemberde dönen nokta');
    },
    metin: (d) => `<strong><span class="r1">cos(ωt) = ${s(Math.cos(d.w * d.t))}</span>, <span class="r2">sin(ωt) = ${s(Math.sin(d.w * d.t))}</span></strong><br>${d.w === 0 ? 'ω = 0: nokta durur, sinyal sabit 1.' : d.w < 0 ? 'ω eksi: ters yöne döner. cos aynı kalır, sin işaret değiştirir. Negatif frekans budur.' : `2π saniyede ${d.w} tur atar, T = 2π/ω.`}`,
    fikir: 'Fikir: 3Blue1Brown ve BetterExplained, dönen ok ve gölgesi.',
  });

  L.adimlar.ic.sinyal = { KONV, ayrikY, AYR, fark, SAR, sar, Si, darbeW, yamuk, oku, gecer, DALGA };   // sınama için
})(window.L = window.L || {});
