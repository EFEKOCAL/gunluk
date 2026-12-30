/*
 * yapay-sinir-aglari: derse özel animasyonlar (adim.js'in başındaki L.adimlar.ekle).
 * Formüller anlatımdakiyle aynıdır; ekrandaki her sayı hesaplanır.
 */
(function (L) {
  'use strict';

  const n = (x, h = 2) => { const s = Math.abs(x).toFixed(h); return (x < 0 && +s ? '−' : '') + s.replace('.', ','); };
  const sig = (x) => 1 / (1 + Math.exp(-x));
  const sinir = (x, a, b) => Math.max(a, Math.min(b, x));

  /* ---------- ortak parçalar ---------- */
  const K = (ad, yazi, min, max, adim, deger, hane = 2) => `<label><span>${yazi}</span><input type="range" data-k="${ad}" data-h="${hane}" min="${min}" max="${max}" step="${adim}" value="${deger}"><output></output></label>`;
  const D = (ad, yazi, ana) => `<button type="button" data-d="${ad}"${ana ? ' class="ana"' : ''}>${yazi}</button>`;
  const sec = (ad, liste) => `<div class="sec" role="group">${liste.map(([id, y], i) => `<button type="button" data-s="${ad}" data-v="${id}" aria-pressed="${!i}">${y}</button>`).join('')}</div>`;
  /** Kaydırıcı, seçenek ve düğmeleri bağlar. v: güncel değerler; degisti(ad) her değişimde, bas(ad) düğmede çağrılır. */
  function bagla(kutu, degisti, bas) {
    const v = {};
    const yaz = (i) => { v[i.dataset.k] = +i.value; i.parentElement.querySelector('output').textContent = n(+i.value, +i.dataset.h); };
    kutu.querySelectorAll('[data-k]').forEach(yaz);
    kutu.querySelectorAll('[data-s][aria-pressed="true"]').forEach((b) => { v[b.dataset.s] = b.dataset.v; });
    kutu.addEventListener('input', (e) => { if (e.target.dataset.k) { yaz(e.target); degisti(e.target.dataset.k); } });
    kutu.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.s) {
        kutu.querySelectorAll(`[data-s="${b.dataset.s}"]`).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        v[b.dataset.s] = b.dataset.v;
        degisti(b.dataset.s);
      } else if (b.dataset.d) bas(b.dataset.d, b);
    });
    v.kur = (ad, x) => { const i = kutu.querySelector(`[data-k="${ad}"]`); i.value = x; yaz(i); };
    return v;
  }
  /** Oynat/durdur: tik() true dönerse ya da kutu sayfadan kalkarsa durur. */
  function saat(kutu, ms, tik, durum) {
    let t = null;
    const dur = () => { clearInterval(t); t = null; durum(false); };
    return { dur, calisiyor: () => !!t, cevir() { if (t) return dur(); t = setInterval(() => { if (!kutu.isConnected || tik()) dur(); }, ms); durum(true); } };
  }
  /** Grafik alanı: veri koordinatı → svg koordinatı, eksenler. */
  function alan(x0, x1, y0, y1, w = 440, h = 250, pay = 26) {
    const X = (x) => pay + ((x - x0) / (x1 - x0)) * (w - pay - 8), Y = (y) => h - pay - ((y - y0) / (y1 - y0)) * (h - pay - 10);
    const yol = (f, k = 160) => Array.from({ length: k + 1 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / k; return `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(sinir(f(x), y0 - (y1 - y0), y1 + (y1 - y0))).toFixed(1)}`; }).join('');
    const svg = (ic, ad) => `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${ad}"><defs><clipPath id="kes"><rect x="${pay}" y="8" width="${w - pay - 8}" height="${h - pay - 8}"/></clipPath></defs>${ic}</svg>`;
    const eksen = (xs, ys) => `<path class="ek" d="M${pay} ${Y(sinir(0, y0, y1))}H${w - 8}M${X(sinir(0, x0, x1))} 8V${h - pay}"/>` + xs.map((x) => `<text class="et" x="${X(x)}" y="${h - 8}">${n(x, x % 1 ? 1 : 0)}</text>`).join('') + ys.map((y) => `<text class="et" x="${pay - 5}" y="${Y(y) + 4}" style="text-anchor:end">${n(y, y % 1 ? 1 : 0)}</text>`).join('');
    return { X, Y, yol, svg, eksen, w, h, pay };
  }
  const CSS = `
  .ek { stroke: var(--line); stroke-width: 1.4; fill: none; } .et { font-size: 13px; fill: var(--muted); }
  .c1 { stroke: var(--accent); stroke-width: 3; fill: none; } .c2 { stroke: var(--signal); stroke-width: 2.2; fill: none; stroke-dasharray: 6 5; } .c3 { stroke: var(--muted); stroke-width: 1.6; fill: none; stroke-dasharray: 3 4; }
  .n1 { fill: var(--accent); } .n0 { fill: var(--card); stroke: var(--ink); stroke-width: 2.5; } .nk { fill: var(--no); } .ns { fill: var(--signal); }
  .yz { font-size: 14px; } .durum { margin: 8px 0; min-height: 3em; padding: 8px 12px; border-left: 3px solid var(--accent-mid); border-radius: 0 8px 8px 0; background: var(--bg); }
  .durum.kotu { border-color: var(--no); background: var(--no-soft); } .durum.uyar { border-color: var(--warn); background: var(--warn-soft); }
  .iki { display: flex; flex-wrap: wrap; gap: 10px 16px; justify-content: center; align-items: flex-start; } .iki > * { flex: 1 1 230px; min-width: 0; max-width: 420px; } .bas { font-size: 14px; color: var(--muted); text-align: center; }
  .dene { margin: 6px 0 0; font-size: 14px; color: var(--muted); } label > span:first-child { min-width: 5.2em; }`;
  const ekle = (ad, baslik, canli, css = '') => L.adimlar.ekle(ad, { ad: baslik, css: CSS + css, canli });
  const dur = (kutu, metin, tur = '') => { const d = kutu.querySelector('.durum'); d.className = 'durum ' + tur; d.innerHTML = metin; };

  /* ---------- 2. bölüm: kümeleme ---------- */
  ekle('kumeleme', 'Kimse grup adı söylemeden üç grup bulmak', (kutu) => {
    let tohum = 7;
    const r = () => { tohum = (tohum * 16807) % 2147483647; return tohum / 2147483647; };
    const P = [[2.2, 7], [7.5, 7.6], [5.4, 2.2]].flatMap(([a, b]) => Array.from({ length: 12 }, () => [a + (r() + r() - 1) * 2.1, b + (r() + r() - 1) * 1.9]));
    const G = alan(0, 10, 0, 10, 440, 280, 10), R = ['--accent', '--signal', '--warn'];
    let M, at, adim;
    kutu.innerHTML = `<div class="ekran"></div><p class="durum"></p><div class="dug">${D('ileri', 'Adım ▸', 1)}${D('bas', 'Başka yerden başla')}</div>`;
    const yakin = (p) => [0, 1, 2].reduce((e, k) => (Math.hypot(p[0] - M[k][0], p[1] - M[k][1]) < Math.hypot(p[0] - M[e][0], p[1] - M[e][1]) ? k : e), 0);
    function ciz() {
      kutu.querySelector('.ekran').innerHTML = G.svg(P.map((p, i) => `<circle cx="${G.X(p[0])}" cy="${G.Y(p[1])}" r="5.5" style="fill:var(${at ? R[at[i]] : '--muted'})"/>`).join('')
        + M.map((m, k) => `<path d="M-8 -8L8 8M-8 8L8 -8" transform="translate(${G.X(m[0])} ${G.Y(m[1])})" style="stroke:var(${R[k]});stroke-width:5;stroke-linecap:round"/>`).join(''), 'Kümeleme');
    }
    function basla(ilk) { M = ilk ? [[1, 2], [3, 3.5], [8.5, 1.5]] : [0, 1, 2].map(() => [0.8 + Math.random() * 8.4, 0.8 + Math.random() * 8.4]); at = null; adim = 0; dur(kutu, 'Gri noktalar veri, çarpılar rastgele konmuş üç merkez. Sence merkezler nereye gidecek?'); ciz(); }
    bagla(kutu, () => {}, (d) => {
      if (d === 'bas') return basla(false);
      if (adim % 2 === 0) {
        const y = P.map(yakin), ayni = at && y.every((k, i) => k === at[i]);
        at = y;
        dur(kutu, ayni ? '<strong>Bitti:</strong> hiçbir nokta grup değiştirmedi. Grupları kimse söylemedi, yapı veriden çıktı.' : '<strong>Ata:</strong> her nokta en yakın merkezin rengini aldı.');
        if (ayni) { ciz(); return; }
      } else {
        M = M.map((m, k) => { const g = P.filter((_, i) => at[i] === k); return g.length ? [0, 1].map((e) => g.reduce((t, p) => t + p[e], 0) / g.length) : m; });
        dur(kutu, '<strong>Taşı:</strong> her merkez kendi grubunun ortasına gitti. Şimdi bazı noktalara başka merkez daha yakın olabilir.');
      }
      adim++; ciz();
    });
    basla(true);
  });

  /* ---------- 4. bölüm ---------- */
  ekle('dogru-wb', 'w döndürür, b kaydırır', (kutu) => {
    const G = alan(-4, 4, -4, 4, 440, 270);
    kutu.innerHTML = `<div class="ekran"></div><div class="ayar">${K('w', 'ağırlık w', -3, 3, 0.1, 1, 1)}${K('b', 'bias b', -3, 3, 0.1, 0, 1)}</div><p class="durum"></p>`;
    const v = bagla(kutu, ciz, () => {});
    function ciz() {
      kutu.querySelector('.ekran').innerHTML = G.svg(G.eksen([-4, -2, 2, 4], [-4, -2, 2, 4]) + `<g clip-path="url(#kes)"><path class="c3" d="${G.yol((x) => x)}"/><path class="c1" d="${G.yol((x) => v.w * x + v.b)}"/></g><circle class="ns" cx="${G.X(0)}" cy="${G.Y(v.b)}" r="6"/>`, 'y = w x + b doğrusu');
      dur(kutu, `y = ${n(v.w, 1)}·x ${v.b < 0 ? '−' : '+'} ${n(Math.abs(v.b), 1)}. ${v.w > 0 ? 'Doğru yukarı çıkıyor.' : v.w < 0 ? 'Eksi ağırlık doğruyu ters çevirdi.' : 'w = 0: girdinin hiç etkisi yok.'} Turuncu nokta b: girdi 0 iken çıkan değer.`);
    }
    ciz();
  });

  const FONK = {
    sigmoid: { f: sig, t: (x) => sig(x) * (1 - sig(x)), y: [-0.2, 1.2] },
    tanh: { f: Math.tanh, t: (x) => 1 - Math.tanh(x) ** 2, y: [-1.2, 1.2] },
    relu: { f: (x) => Math.max(x, 0), t: (x) => (x > 0 ? 1 : 0), y: [-1, 8] },
    adim: { f: (x) => (x >= 0 ? 1 : 0), t: () => 0, y: [-0.2, 1.2] },
  };
  ekle('aktivasyon-canli', 'Aktivasyonun çıktısı ve eğimi', (kutu) => {
    kutu.innerHTML = `${sec('f', [['sigmoid', 'Sigmoid'], ['tanh', 'Tanh'], ['relu', 'ReLU'], ['adim', 'Adım']])}<div class="ekran"></div><div class="ayar">${K('x', 'NET', -8, 8, 0.1, 0, 1)}</div><p class="durum"></p><p class="dene">Düz çizgi çıktı, kesikli çizgi türev. NET'i sağa götür: çıktı değişmeyi bıraktığında türev nerede?</p>`;
    const v = bagla(kutu, ciz, () => {});
    function ciz() {
      const F = FONK[v.f], G = alan(-8, 8, F.y[0], F.y[1]), y = F.f(v.x), t = F.t(v.x), d = 1.6;
      kutu.querySelector('.ekran').innerHTML = G.svg(G.eksen([-8, -4, 4, 8], v.f === 'relu' ? [4, 8] : v.f === 'tanh' ? [-1, 1] : [0.5, 1])
        + `<g clip-path="url(#kes)"><path class="c2" d="${G.yol(F.t)}"/><path class="c1" d="${G.yol(F.f, 640)}"/><path style="stroke:var(--no);stroke-width:4" d="M${G.X(v.x - d)} ${G.Y(y - t * d)}L${G.X(v.x + d)} ${G.Y(y + t * d)}"/></g><circle class="nk" cx="${G.X(v.x)}" cy="${G.Y(y)}" r="7"/>`, v.f + ' ve türevi');
      const olu = v.f === 'adim' ? 'Türev her yerde 0 (sıçradığı noktada yok). Geri yayılım bununla öğrenemez.' : v.f === 'relu' ? (v.x > 0 ? 'Artı tarafta türev hep 1: çarpıldıkça küçülmez.' : 'Eksi tarafta çıktı da türev de 0: hücre susuyor.')
        : t < 0.05 ? '<strong>Doygun:</strong> eğri düzleşti, türev neredeyse 0, öğrenme durur.' : 'Eğri dik: küçük bir değişiklik çıktıyı oynatıyor, hücre öğrenebilir.';
      dur(kutu, `Çıktı = <strong>${n(y, 3)}</strong> · türev = <strong>${n(t, 4)}</strong><br>${olu}`, v.f !== 'relu' && t < 0.05 ? 'uyar' : '');
    }
    ciz();
  });

  /* ---------- 5. bölüm: perceptron ---------- */
  const KAPI = { OR: [0, 1, 1, 1], AND: [0, 0, 0, 1], XOR: [0, 1, 1, 0] }, NOKTA = [[0, 0], [0, 1], [1, 0], [1, 1]];
  ekle('algilayici-cizgi', 'Perceptron doğrusunu arıyor', (kutu) => {
    const G = alan(-0.6, 1.6, -0.6, 1.6, 320, 300, 24), FI = 0.4, LA = 0.3;
    let w, i, ust, sayac;
    kutu.innerHTML = `${sec('k', [['OR', 'OR'], ['AND', 'AND'], ['XOR', 'XOR']])}<div class="ekran"></div><p class="durum"></p><div class="dug">${D('ileri', 'Sıradaki örnek ▸', 1)}${D('oynat', 'Oynat')}${D('bas', 'Baştan')}</div><p class="dene">φ = 0,4 sabit, λ = 0,3, kural NET > φ. Dolu nokta 1, boş nokta 0 olmalı; boyalı taraf ağın "1" dediği yer.</p>`;
    kutu.querySelector('.ekran').style.maxWidth = '400px'; kutu.querySelector('.ekran').style.margin = '0 auto';
    const S = saat(kutu, 700, ileri, (c) => { kutu.querySelector('[data-d="oynat"]').textContent = c ? 'Durdur' : 'Oynat'; });
    const v = bagla(kutu, basla, (d) => { if (d === 'oynat') { if (ust >= 4 || sayac >= 40) basla(); S.cevir(); } else { S.dur(); if (d === 'bas') basla(); else ileri(); } });
    function ciz(secili) {
      const B = KAPI[v.k], N = 44, a = 2.2 / N;
      let ic = '';
      for (let p = 0; p < N; p++) for (let q = 0; q < N; q++) { const x = -0.6 + (p + 0.5) * a, y = -0.6 + (q + 0.5) * a; if (w[0] * x + w[1] * y > FI) ic += `M${G.X(x - a / 2).toFixed(1)} ${G.Y(y + a / 2).toFixed(1)}h${(G.X(a) - G.X(0) + 0.4).toFixed(1)}v${(G.Y(0) - G.Y(a) + 0.4).toFixed(1)}h-${(G.X(a) - G.X(0) + 0.4).toFixed(1)}z`; }
      kutu.querySelector('.ekran').innerHTML = G.svg(`<path d="${ic}" style="fill:var(--accent-soft)"/>${G.eksen([0, 1], [0, 1])}` + NOKTA.map((p, k) => `<circle class="${B[k] ? 'n1' : 'n0'}" cx="${G.X(p[0])}" cy="${G.Y(p[1])}" r="11"/>${k === secili ? `<circle cx="${G.X(p[0])}" cy="${G.Y(p[1])}" r="18" style="fill:none;stroke:var(--warn);stroke-width:3"/>` : ''}`).join(''), v.k + ' noktaları');
    }
    function basla() { S.dur(); w = [0, 0]; i = 0; ust = 0; sayac = 0; ciz(-1); dur(kutu, 'W = (0; 0). NET hep 0, ağ her şeye 0 diyor.'); }
    function ileri() {
      if (ust >= 4) return true;
      const p = NOKTA[i], B = KAPI[v.k][i], net = w[0] * p[0] + w[1] * p[1], C = net > FI + 1e-9 ? 1 : 0;
      if (C !== B) { w = w.map((a, e) => a + LA * (B - C) * p[e]); ust = 0; } else ust++;
      sayac++;
      ciz(i);
      const ek = ust >= 4 ? '<br><strong>Öğrendi:</strong> bir tur boyunca hiç yanlış yok.' : sayac >= 40 ? '<br><strong>10 tur geçti, hâlâ bitmedi.</strong> Tek doğru XOR’u ayıramaz; istediğin kadar sürdür.' : '';
      dur(kutu, `(${p[0]}, ${p[1]}): NET = ${n(net, 1)}, Ç = ${C}, B = ${B} ${C === B ? '✓ dokunma' : '✗ düzelt'} → W = (${n(w[0], 1)}; ${n(w[1], 1)})${ek}`, ust >= 4 ? '' : sayac >= 40 ? 'kotu' : C === B ? '' : 'uyar');
      i = (i + 1) % 4;
      return ust >= 4 || sayac === 40;
    }
    basla();
  });

  /* ---------- 8. bölüm: iniş ---------- */
  const EG = (w) => (w * w - 4) ** 2 / 16 + 0.3 * w + 1, TU = (w) => (w * (w * w - 4)) / 4 + 0.3;
  ekle('inis-canli', 'η ve α ile oyna: top nereye iner?', (kutu) => {
    const G = alan(-4, 4, 0, 9);
    let w, dw, iz, son;
    kutu.innerHTML = `<div class="ekran"></div><div class="ayar">${K('e', 'öğrenme η', 0.01, 0.8, 0.01, 0.05)}${K('a', 'momentum α', 0, 0.95, 0.05, 0)}</div><p class="durum"></p><div class="dug">${D('ileri', 'Tek adım ▸', 1)}${D('oynat', 'Oynat')}${D('bas', 'Baştan')}</div><p class="dene">Dene: η = 0,05 ile bırak, sonra α’yı 0,8 yap, sonra α’yı 0’a alıp η’yı 0,6’ya, en son 0,8’e çıkar. Her seferinde önce tahmin et.</p>`;
    const S = saat(kutu, 260, ileri, (c) => { kutu.querySelector('[data-d="oynat"]').textContent = c ? 'Durdur' : 'Oynat'; });
    const v = bagla(kutu, basla, (d) => { if (d === 'oynat') { if (son) basla(); S.cevir(); } else { S.dur(); if (d === 'bas') basla(); else ileri(); } });
    function ciz() {
      kutu.querySelector('.ekran').innerHTML = G.svg(`${G.eksen([-4, -2, 0, 2, 4], [])}<text class="et" x="34" y="20" style="text-anchor:start">hata</text><text class="et" x="428" y="${G.h - 30}" style="text-anchor:end">ağırlık w</text><g clip-path="url(#kes)"><path class="c1" style="stroke:var(--muted)" d="${G.yol(EG)}"/>${iz.length > 1 ? `<path class="c2" d="${iz.map((x, k) => `${k ? 'L' : 'M'}${G.X(x)} ${G.Y(Math.min(EG(x), 9))}`).join('')}"/>` : ''}${iz.slice(0, -1).map((x) => `<circle cx="${G.X(x)}" cy="${G.Y(Math.min(EG(x), 9))}" r="3.5" class="ns"/>`).join('')}<circle class="nk" cx="${G.X(w)}" cy="${G.Y(Math.min(EG(w), 9))}" r="8"/></g>`, 'Hata eğrisi');
    }
    function basla() { S.dur(); w = 3.8; dw = 0; iz = [w]; son = false; ciz(); dur(kutu, `Başlangıç w = 3,8. Sağdaki çukur yerel, soldaki daha derin.`); }
    function ileri() {
      if (son) return true;
      dw = -v.e * TU(w) + v.a * dw; w += dw; iz.push(w); if (iz.length > 60) iz.shift();
      const k = iz.length - 1;
      if (Math.abs(w) > 8) { son = true; w = sinir(w, -8, 8); dur(kutu, '<strong>Iraksadı:</strong> adımlar büyüdü, top eğriden çıktı. η çok büyük.', 'kotu'); } else if (Math.abs(dw) < 0.002 && Math.abs(TU(w)) < 0.02) {
        son = true;
        dur(kutu, w < 0 ? '<strong>En derin çukur (global minimum).</strong> ' + (v.a ? 'Biriken hız tepeyi aşmaya yetti.' : 'Büyük adım tepenin üstünden atladı; bu kez şans yardım etti.') : '<strong>Yerel minimumda kaldı.</strong> Eğim 0, algoritma bitti sanıyor.', w < 0 ? '' : 'uyar');
      } else dur(kutu, `eğim ${n(TU(iz[k - 1]))} → Δw = −η·eğim + α·önceki = <strong>${n(dw, 3)}</strong> → w = <strong>${n(w, 3)}</strong>, hata ${n(EG(w))}`);
      ciz();
      return son;
    }
    basla();
  });

  /* ---------- 10. bölüm: XOR eğitimi (P4 s.79'un başlangıç ağırlıkları) ---------- */
  function xorAgi() {
    const A = [[0.129952, 0.570345], [-0.923123, 0.328932]], ba = [0.341232, -0.115223], V = [0.164732, 0.752621], b = [-0.993423];
    const o = { A: [[0, 0], [0, 0]], ba: [0, 0], V: [0, 0], b: [0] };
    const ileri = (g) => { const c = [0, 1].map((j) => sig(g[0] * A[0][j] + g[1] * A[1][j] + ba[j])); return [c, sig(c[0] * V[0] + c[1] * V[1] + b[0])]; };
    const ag = { epoch: 0, A, ba, V, b, ileri, cikti: () => NOKTA.map((g) => ileri(g)[1]) };
    ag.th = () => ag.cikti().reduce((t, c, k) => t + (KAPI.XOR[k] - c) ** 2 / 2, 0);
    ag.bitti = () => ag.cikti().every((c, k) => Math.abs(KAPI.XOR[k] - c) < 0.02);
    ag.egit = (la, al) => {
      NOKTA.forEach((g, k) => {
        const [c, C] = ileri(g), d = C * (1 - C) * (KAPI.XOR[k] - C), dj = [0, 1].map((j) => c[j] * (1 - c[j]) * V[j] * d);
        const yaz = (dizi, on, j, t) => { on[j] = la * t + al * on[j]; dizi[j] += on[j]; };
        [0, 1].forEach((j) => { yaz(V, o.V, j, d * c[j]); yaz(ba, o.ba, j, dj[j]); [0, 1].forEach((i) => yaz(A[i], o.A[i], j, dj[j] * g[i])); });
        yaz(b, o.b, 0, d);
      });
      ag.epoch++;
    };
    return ag;
  }
  ekle('xor-egitim', 'XOR ağını kendin eğit', (kutu) => {
    const H = 40, G = alan(-0.3, 1.3, -0.3, 1.3, 300, 300, 22);
    let ag, iz, son;
    kutu.innerHTML = `<div class="iki"><div><div class="harita"></div><p class="bas">Ağın dört köşeye ve aralarına verdiği cevap</p></div><div><div class="egri"></div><p class="bas">Toplam hata TH (dikey eksen 10’ar kat)</p></div></div>
      <div class="ayar">${K('l', 'öğrenme λ', 0.1, 2, 0.1, 0.5, 1)}${K('a', 'momentum α', 0, 0.9, 0.1, 0.8, 1)}</div><p class="durum"></p><div class="dug">${D('oynat', 'Eğit', 1)}${D('yuz', '+100 epoch')}${D('bas', 'Baştan')}</div>
      <p class="dene">Kitabın başlangıç ağırlıkları. Kesikli çizgiler iki ara hücrenin çizdiği doğrular. Plato boyunca haritaya bak: hangi anda ikiye ayrılıyor?</p>`;
    const S = saat(kutu, 50, () => kos(10), (c) => { kutu.querySelector('[data-d="oynat"]').textContent = c ? 'Durdur' : 'Eğit'; });
    const v = bagla(kutu, basla, (d) => { if (d === 'oynat') { if (son) basla(); S.cevir(); } else { S.dur(); if (d === 'bas') basla(); else kos(100); } });
    const cizgi = (a, b, c) => { const p = []; for (const x of [-0.3, 1.3]) { const y = -(a * x + c) / b; p.push([x, y]); } return Math.abs(b) < 1e-6 ? '' : `<path class="c3" style="stroke:var(--ink);stroke-width:2" d="M${G.X(p[0][0])} ${G.Y(p[0][1])}L${G.X(p[1][0])} ${G.Y(p[1][1])}"/>`; };
    function ciz() {
      const a = 1.6 / H, w = G.X(a) - G.X(0) + 0.5, h = G.Y(0) - G.Y(a) + 0.5;
      let ic = '';
      for (let p = 0; p < H; p++) for (let q = 0; q < H; q++) { const x = -0.3 + p * a, y = -0.3 + q * a, c = ag.ileri([x + a / 2, y + a / 2])[1]; if (c > 0.04) ic += `<rect x="${G.X(x).toFixed(1)}" y="${G.Y(y + a).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" style="fill:var(--accent);fill-opacity:${(c * 0.75).toFixed(2)}"/>`; }
      const C = ag.cikti();
      kutu.querySelector('.harita').innerHTML = G.svg(`<g clip-path="url(#kes)">${ic}${[0, 1].map((j) => cizgi(ag.A[0][j], ag.A[1][j], ag.ba[j])).join('')}</g>` + NOKTA.map((p, k) => `<circle class="${KAPI.XOR[k] ? 'n1' : 'n0'}" style="stroke:var(--ink);stroke-width:2.5" cx="${G.X(p[0])}" cy="${G.Y(p[1])}" r="9"/><text class="yz" style="font-weight:700;paint-order:stroke;stroke:var(--card);stroke-width:4px" x="${G.X(p[0])}" y="${G.Y(p[1]) + (p[1] ? -16 : 28)}">${n(C[k])}</text>`).join(''), 'Karar haritası');
      const E = alan(0, Math.max(500, ag.epoch), -4, 0.3, 300, 300, 40), lg = (t) => Math.log10(Math.max(t, 1e-4));
      kutu.querySelector('.egri').innerHTML = E.svg([[0, '1'], [-1, '0,1'], [-2, '0,01'], [-3, '0,001']].map(([y, t]) => `<path class="ek" d="M40 ${E.Y(y)}H292"/><text class="et" x="36" y="${E.Y(y) + 4}" style="text-anchor:end">${t}</text>`).join('') + `<path class="c1" d="${iz.map(([e, t], k) => `${k ? 'L' : 'M'}${E.X(e).toFixed(1)} ${E.Y(lg(t)).toFixed(1)}`).join('')}"/><text class="et" x="290" y="290" style="text-anchor:end">${ag.epoch} epoch</text>`, 'Hata eğrisi');
      const th = ag.th(), dogru = C.every((c, k) => (c > 0.5) === !!KAPI.XOR[k]);
      dur(kutu, `Epoch <strong>${ag.epoch}</strong>, TH = <strong>${n(th, 4)}</strong>. ` + (ag.bitti() ? 'Dört çıktının da hatası 0,02’nin altında: eğitim bitti.' : ag.epoch >= 20000 ? '20.000 epoch geçti, bitmedi. Bu ayarla ağ takıldı ya da çok yavaş.' : dogru ? 'Dördü de doğru tarafta, artık yalnız keskinleşiyor.' : ag.epoch && th > 0.45 ? 'Plato: ağ hepsine 0,5 civarı diyor.' : ag.epoch ? 'Ağ ayrımı kurmaya başladı.' : 'Henüz hiçbir şey öğrenmedi.'), ag.epoch >= 20000 && !ag.bitti() ? 'uyar' : '');
    }
    function kos(k) {
      for (let i = 0; i < k && !son; i++) { ag.egit(v.l, v.a); son = ag.bitti() || ag.epoch >= 20000; }
      iz.push([ag.epoch, ag.th()]);
      if (iz.length > 600) iz = iz.filter((_, i) => i % 2 === 0 || i === iz.length - 1);
      ciz();
      return son;
    }
    function basla() { S.dur(); ag = xorAgi(); iz = [[0, ag.th()]]; son = false; ciz(); }
    basla();
  });

  /* ---------- 15. bölüm ---------- */
  const EX = [-0.95, -0.72, -0.5, -0.25, 0, 0.22, 0.48, 0.74, 0.96], EN = [0.1, -0.16, 0.14, -0.1, 0.17, -0.15, 0.12, -0.17, 0.09], TX = [-0.85, -0.62, -0.38, -0.12, 0.1, 0.35, 0.6, 0.85], TN = [-0.08, 0.1, -0.12, 0.08, -0.09, 0.11, -0.07, 0.1];
  const gercek = (x) => 0.75 * Math.sin(2.6 * x), EY = EX.map((x, i) => gercek(x) + EN[i]), TY = TX.map((x, i) => gercek(x) + TN[i]);
  const taban = (x, m) => { const t = [1, x]; for (let k = 2; k <= m; k++) t.push(2 * x * t[k - 1] - t[k - 2]); return t.slice(0, m + 1); };   // Chebyshev: hesap kararlı
  function uydur(m) {
    const F = EX.map((x) => taban(x, m)), N = m + 1, M = Array.from({ length: N }, (_, i) => [...Array.from({ length: N }, (_, j) => F.reduce((t, f) => t + f[i] * f[j], 0)), F.reduce((t, f, k) => t + f[i] * EY[k], 0)]);
    for (let i = 0; i < N; i++) {
      let p = i; for (let r = i + 1; r < N; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
      [M[i], M[p]] = [M[p], M[i]];
      for (let r = 0; r < N; r++) if (r !== i) { const c = M[r][i] / M[i][i]; for (let k = i; k <= N; k++) M[r][k] -= c * M[i][k]; }
    }
    const a = M.map((s, i) => s[N] / s[i]);
    return (x) => taban(x, m).reduce((t, f, k) => t + f * a[k], 0);
  }
  const mse = (f, X, Y) => X.reduce((t, x, i) => t + (f(x) - Y[i]) ** 2, 0) / X.length;
  ekle('egri-uydurma', 'Underfit’ten overfit’e: karmaşıklığı artır', (kutu) => {
    const G = alan(-1, 1, -1.5, 1.5, 440, 260), HE = Array.from({ length: 8 }, (_, i) => { const f = uydur(i + 1); return [mse(f, EX, EY), mse(f, TX, TY)]; });
    kutu.innerHTML = `<div class="ekran"></div><div class="ayar">${K('m', 'karmaşıklık', 1, 8, 1, 1, 0)}</div><p class="durum"></p><div class="hata"></div><p class="dene">Dolu noktalar eğitim, boş noktalar test verisi. Altta her karmaşıklık için iki hata yan yana. Test hatası en düşük nerede?</p>`;
    const v = bagla(kutu, ciz, () => {});
    function ciz() {
      const f = uydur(v.m), [e, t] = HE[v.m - 1], en = HE.reduce((b, h, i) => (h[1] < HE[b][1] ? i : b), 0) + 1;
      kutu.querySelector('.ekran').innerHTML = G.svg(`<g clip-path="url(#kes)"><path class="c1" d="${G.yol(f, 300)}"/></g>` + EX.map((x, i) => `<circle class="ns" cx="${G.X(x)}" cy="${G.Y(EY[i])}" r="6"/>`).join('') + TX.map((x, i) => `<circle class="n0" cx="${G.X(x)}" cy="${G.Y(TY[i])}" r="5"/>`).join(''), 'Eğri uydurma');
      const B = alan(0.5, 8.5, 0, 0.12, 440, 130, 24), c = (x, h, r, s) => `<rect x="${B.X(x)}" y="${B.Y(Math.min(h, 0.12))}" width="17" height="${B.Y(0) - B.Y(Math.min(h, 0.12))}" style="fill:var(${r});opacity:${s ? 1 : 0.4}"/>`;
      kutu.querySelector('.hata').innerHTML = B.svg(HE.map(([a, b], i) => c(i + 0.64, a, '--signal', i + 1 === v.m) + c(i + 1.02, b, '--accent', i + 1 === v.m) + `<text class="et" x="${B.X(i + 1)}" y="124">${i + 1}</text>`).join(''), 'Eğitim ve test hatası');
      dur(kutu, `Eğitim hatası (turuncu) <strong>${n(e, 4)}</strong> · test hatası (yeşil) <strong>${n(t, 4)}</strong><br>` + (v.m < en - 0 && e > 0.04 ? '<strong>Underfit:</strong> çizgi iki veride de kaçırıyor.' : v.m > en + 1 ? '<strong>Overfit:</strong> eğitim noktalarına yapışıyor, aralarda savruluyor.' : 'Denge civarı: iki hata da düşük.'), v.m > en + 1 ? 'uyar' : '');
    }
    ciz();
  });

  ekle('dropout-canli', 'Dropout: her adımda başka hücreler kapalı', (kutu) => {
    const KAT = [4, 7, 7, 1], X = (k) => 40 + k * 120, Y = (k, i) => 130 + (i - (KAT[k] - 1) / 2) * 34;
    let kapali = new Set(), adim = 0;
    kutu.innerHTML = `<div class="ekran"></div><div class="ayar">${K('p', 'oran', 0, 0.6, 0.1, 0.1, 1)}</div><p class="durum"></p><div class="dug">${D('ileri', 'Yeni eğitim adımı ▸', 1)}${D('test', 'Tahmin yap')}</div>`;
    const v = bagla(kutu, () => ileri(), (d) => { if (d === 'ileri') return ileri(); kapali = new Set(); ciz(); dur(kutu, '<strong>Tahmin:</strong> bütün hücreler açık. Dropout yalnız eğitimde çalışır.'); });
    function ileri() {
      kapali = new Set(); adim++;
      for (const k of [1, 2]) for (let i = 0; i < KAT[k]; i++) if (Math.random() < v.p) kapali.add(k + '-' + i);
      ciz();
      dur(kutu, `Eğitim adımı ${adim}: 14 ara hücreden <strong>${kapali.size}</strong> tanesi kapalı. ${v.p > 0.5 ? 'Çok fazla: ağ öğrenecek hücre bulamaz (underfit).' : kapali.size ? 'Bağları da yok; kalanlar işi onlarsız yapmak zorunda.' : 'Bu adımda şans eseri hepsi açık kaldı; bir daha bas.'}`, v.p > 0.5 ? 'uyar' : '');
    }
    function ciz() {
      let b = '', h = '';
      KAT.forEach((s, k) => { for (let i = 0; i < s; i++) {
        const o = kapali.has(k + '-' + i);
        if (k < 3 && !o) for (let j = 0; j < KAT[k + 1]; j++) if (!kapali.has(k + 1 + '-' + j)) b += `M${X(k)} ${Y(k, i)}L${X(k + 1)} ${Y(k + 1, j)}`;
        h += o ? `<circle cx="${X(k)}" cy="${Y(k, i)}" r="13" style="fill:var(--bg);stroke:var(--no);stroke-width:1.5;stroke-dasharray:3 3"/><path d="M-6 -6L6 6M-6 6L6 -6" transform="translate(${X(k)} ${Y(k, i)})" style="stroke:var(--no);stroke-width:2.5"/>` : `<circle cx="${X(k)}" cy="${Y(k, i)}" r="13" style="fill:var(--accent-soft);stroke:var(--accent);stroke-width:2"/>`;
      } });
      kutu.querySelector('.ekran').innerHTML = `<svg viewBox="0 0 440 262" role="img" aria-label="Dropout uygulanan ağ"><path d="${b}" style="stroke:var(--muted);stroke-opacity:.45"/>${h}</svg>`;
    }
    ciz(); dur(kutu, 'Bütün hücreler açık. Bir eğitim adımı başlat.');
  });

  /* ---------- 16. bölüm: evrişim ---------- */
  const SUZ = {
    dikey: ['Dikey kenar', [[-1, 0, 1], [-1, 0, 1], [-1, 0, 1]]], yatay: ['Yatay kenar', [[-1, -1, -1], [0, 0, 0], [1, 1, 1]]], kenar: ['Kenar bul', [[0, 1, 0], [1, -4, 1], [0, 1, 0]]],
    capraz: ['Çapraz çizgi', [[2, -1, -1], [-1, 2, -1], [-1, -1, 2]]], ayni: ['Aynısı', [[0, 0, 0], [0, 1, 0], [0, 0, 0]]],
  };
  ekle('evrisim-canli', 'Kendi resmini süz', (kutu) => {
    const N = 12, C = 22, KARE = ['............', '.########...', '.#......#...', '.#......#...', '.#......#...', '.#......#...', '.########...', '............', '.......#....', '........#...', '.........#..', '..........#.'];
    let R = KARE.map((s) => [...s].map((c) => (c === '#' ? 1 : 0))), at = [0, 6];
    kutu.innerHTML = `${sec('f', Object.entries(SUZ).map(([k, [a]]) => [k, a]))}<div class="iki"><div><svg class="gir" viewBox="0 0 ${N * C} ${N * C}" role="img" aria-label="Girdi resmi, karelere dokunarak çiz"></svg><p class="bas">Resim: karelere dokun, çiz ya da sil</p></div><div><svg class="cik" viewBox="0 0 ${N * C} ${N * C}" role="img" aria-label="Özellik haritası"></svg><p class="bas">Harita: bir kareye dokun, hesabını gör</p></div></div><p class="durum"></p>
      <div class="dug">${D('relu', 'ReLU: kapalı')}${D('sil', 'Resmi temizle')}${D('geri', 'Kareyi geri getir')}</div><p class="dene">Yeşil artı, kırmızı eksi değer. Süzgeci değiştirmeden önce tahmin et: karenin hangi kenarları yanacak, çapraz çizgi görünecek mi?</p>`;
    let relu = false;
    const v = bagla(kutu, ciz, (d, b) => { if (d === 'relu') { relu = !relu; b.textContent = 'ReLU: ' + (relu ? 'açık' : 'kapalı'); b.setAttribute('aria-pressed', String(relu)); } else R = d === 'sil' ? R.map((s) => s.map(() => 0)) : KARE.map((s) => [...s].map((c) => (c === '#' ? 1 : 0))); ciz(); });
    const hesap = (y, x) => { const F = SUZ[v.f][1]; let t = 0; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) t += F[i][j] * R[y + i][x + j]; return t; };
    const tik = (sel, is) => kutu.querySelector(sel).addEventListener('click', (e) => { const p = e.target.dataset.p; if (p) { is(...p.split(',').map(Number)); ciz(); } });
    tik('.gir', (y, x) => { R[y][x] = 1 - R[y][x]; });
    tik('.cik', (y, x) => { at = [y, x]; });
    function ciz() {
      const F = SUZ[v.f][1], enb = Math.max(...[1, -1].map((s) => F.flat().reduce((t, a) => t + Math.max(0, s * a), 0)));
      kutu.querySelector('.gir').innerHTML = R.map((s, y) => s.map((a, x) => `<rect data-p="${y},${x}" x="${x * C}" y="${y * C}" width="${C}" height="${C}" style="cursor:pointer;stroke:var(--line);fill:var(${a ? '--ink' : '--bg'})"/>`).join('')).join('') + `<rect x="${at[1] * C}" y="${at[0] * C}" width="${3 * C}" height="${3 * C}" style="fill:none;stroke:var(--warn);stroke-width:3.5;pointer-events:none"/>`;
      let ic = '';
      for (let y = 0; y < N - 2; y++) for (let x = 0; x < N - 2; x++) { let t = hesap(y, x); if (relu) t = Math.max(0, t); ic += `<rect data-p="${y},${x}" x="${(x + 1) * C}" y="${(y + 1) * C}" width="${C}" height="${C}" style="cursor:pointer;stroke:var(--line);fill:var(--bg)"/>${t ? `<rect x="${(x + 1) * C}" y="${(y + 1) * C}" width="${C}" height="${C}" style="pointer-events:none;fill:var(${t > 0 ? '--accent' : '--no'});fill-opacity:${(0.2 + 0.8 * Math.min(1, Math.abs(t) / enb)).toFixed(2)}"/>` : ''}`; }
      kutu.querySelector('.cik').innerHTML = ic + `<rect x="${(at[1] + 1) * C}" y="${(at[0] + 1) * C}" width="${C}" height="${C}" style="fill:none;stroke:var(--warn);stroke-width:3.5;pointer-events:none"/>`;
      const t = hesap(...at), ter = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (R[at[0] + i][at[1] + j] && F[i][j]) ter.push(n(F[i][j], 0));
      dur(kutu, `Süzgeç: ${F.map((s) => s.map((a) => n(a, 0)).join(' ')).join(' / ')}<br>Sarı çerçevede dolu karelere denk gelenler: ${ter.length ? ter.join(' + ').replace(/\+ −/g, '− ') : 'yok'} = <strong>${n(t, 0)}</strong>${relu && t < 0 ? ' → ReLU → <strong>0</strong>' : ''}. Resim 12×12, harita 10×10.`);
    }
    ciz();
  });

  /* ---------- 17. bölüm: softmax ve çapraz entropi ---------- */
  ekle('softmax-canli', 'Softmax ve kayıp', (kutu) => {
    const AD = ['köpek', 'kedi', 'kuş'];
    kutu.innerHTML = `<div class="ekran"></div><div class="ayar">${AD.map((a, i) => K('z' + i, `z ${a}`, -4, 5, 0.1, [3, 1, 0.2][i], 1)).join('')}</div><div class="bas" style="text-align:left">Resimde gerçekte ne var?</div>${sec('g', AD.map((a, i) => [i, a]))}<p class="durum"></p><p class="dene">Bir z’yi artırınca ötekilerin payı neden düşüyor? Sonra gerçek sınıfı ağın en az inandığına çevir, kayba bak.</p>`;
    const v = bagla(kutu, ciz, () => {});
    function ciz() {
      const e = AD.map((_, i) => Math.exp(v['z' + i])), T = e[0] + e[1] + e[2], q = e.map((x) => x / T), g = +v.g, H = -Math.log(q[g]);
      kutu.querySelector('.ekran').innerHTML = `<svg viewBox="0 0 440 132" role="img" aria-label="Olasılıklar">${q.map((x, i) => `<text class="yz" x="8" y="${30 + i * 42}" style="text-anchor:start">${AD[i]}${i === g ? ' ✓' : ''}</text><rect x="76" y="${12 + i * 42}" width="290" height="26" rx="5" style="fill:var(--bg);stroke:var(--line)"/><rect x="76" y="${12 + i * 42}" width="${(290 * x).toFixed(1)}" height="26" rx="5" style="fill:var(${i === g ? '--accent' : '--muted'})"/><text class="yz" x="376" y="${30 + i * 42}" style="text-anchor:start;font-weight:700">${n(x, 3)}</text>`).join('')}</svg>`;
      dur(kutu, `e üzeri: ${e.map((x) => n(x)).join(' + ')} = ${n(T)} · payların toplamı 1<br>Kayıp = −ln ${n(q[g], 3)} = <strong>${n(H, 3)}</strong>. ${H < 0.3 ? 'Doğru sınıftan emin: ceza küçük.' : H > 2 ? 'Emin ve yanlış: ceza çok büyük.' : 'Kararsız: orta ceza.'}`, H > 2 ? 'kotu' : '');
    }
    ciz();
  });

  /* ---------- 18. bölüm ---------- */
  ekle('gradyan-carpim', 'Aynı sayıyla çarpa çarpa geriye', (kutu) => {
    kutu.innerHTML = `<div class="ekran"></div><div class="ayar">${K('w', 'Wrec', 0.5, 1.3, 0.01, 0.8)}${K('a', 'kaç adım geri', 5, 50, 1, 20, 0)}</div><p class="durum"></p><p class="dene">En sağdaki sütun hatanın ölçüldüğü an, sola gittikçe geçmiş. Wrec = 0,99 ile 1,01 arasında gidip gel, sonra 50 adıma çık.</p>`;
    const v = bagla(kutu, ciz, () => {});
    function ciz() {
      const N = v.a, d = Array.from({ length: N + 1 }, (_, k) => v.w ** k), en = Math.max(1, ...d), g = 420 / (N + 1);
      kutu.querySelector('.ekran').innerHTML = `<svg viewBox="0 0 440 190" role="img" aria-label="Geriye giden gradyan">${d.map((x, k) => { const h = Math.max(1, (150 * x) / en); return `<rect x="${(430 - (k + 1) * g).toFixed(1)}" y="${(160 - h).toFixed(1)}" width="${Math.max(g - 2, 1).toFixed(1)}" height="${h.toFixed(1)}" rx="2" style="fill:var(${v.w > 1 ? '--no' : '--accent'});fill-opacity:${x < 0.01 ? 0.5 : 1}"/>`; }).join('')}<text class="et" x="430" y="182" style="text-anchor:end">şimdi (t)</text><text class="et" x="10" y="182" style="text-anchor:start">t − ${N}</text></svg>`;
      const s = d[N];
      dur(kutu, `${n(v.w)}<sup>${N}</sup> = <strong>${s >= 100 ? n(s, 0) : s >= 0.001 ? n(s, 3) : s.toExponential(1).replace('.', ',').replace('e-', '·10⁻').replace(/⁻(\d+)$/, (_, r) => '⁻' + [...r].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]).join(''))}</strong>. ` + (v.w === 1 ? 'Tam 1: ne kaybolur ne patlar. LSTM’in bellek hattı bunu hedefler.' : s < 0.05 ? '<strong>Kayboldu:</strong> uzak geçmiş ağırlıkları neredeyse hiç değiştiremiyor.' : s > 10 ? '<strong>Patladı:</strong> güncelleme kontrolden çıkar, kırpma gerekir.' : 'Henüz elle tutulur bir değer; adım sayısını artır.'), s > 10 ? 'kotu' : s < 0.05 ? 'uyar' : '');
    }
    ciz();
  });

  ekle('lstm-vana', 'LSTM vanalarını sen çevir', (kutu) => {
    kutu.innerHTML = `<div class="ekran"></div><div class="sec">${D('ornek', 'Anlatımdaki örnek')}${D('koru', 'Belleği koru')}${D('yenile', 'Tamamen yenile')}</div>
      <div class="ayar">${K('C', 'eski C', -3, 3, 0.1, 2, 1)}${K('f', 'unut f', 0, 1, 0.05, 0.5)}${K('y', 'aday C̃', -1, 1, 0.05, 0.4)}${K('i', 'ekle i', 0, 1, 0.05, 1)}${K('o', 'çıkar o', 0, 1, 0.05, 1)}</div><p class="durum"></p>`;
    const v = bagla(kutu, ciz, (d) => { const [C, f, y, i, o] = { ornek: [2, 0.5, 0.4, 1, 1], koru: [2, 1, 0.4, 0, 1], yenile: [2, 0, 0.4, 1, 1] }[d]; Object.entries({ C, f, y, i, o }).forEach(([k, x]) => v.kur(k, x)); ciz(); });
    /** Boru: kalınlık değerin büyüklüğü, renk işareti. */
    const boru = (d, x) => `<path d="${d}" style="fill:none;stroke:var(--line);stroke-width:18;stroke-linejoin:round"/><path d="${d}" style="fill:none;stroke:var(${x < 0 ? '--no' : '--accent'});stroke-width:${Math.min(16, Math.abs(x) * 6).toFixed(1)};stroke-linejoin:round"/>`;
    const vana = (x, y, a, ad) => `<circle cx="${x}" cy="${y}" r="19" style="fill:var(--card);stroke:var(--warn);stroke-width:2.5"/><path d="M-13 0H13" transform="translate(${x} ${y}) rotate(${90 - 90 * a})" style="stroke:var(--warn);stroke-width:6;stroke-linecap:round"/><text class="yz" x="${x}" y="${y - 27}">${ad} = ${n(a)}</text>`;
    function ciz() {
      const a = v.f * v.C, b = v.i * v.y, Ct = a + b, h = v.o * Math.tanh(Ct);
      kutu.querySelector('.ekran').innerHTML = `<svg viewBox="0 0 440 232" role="img" aria-label="LSTM bellek hattı">${boru('M50 60H118', v.C)}${boru('M118 60H222', a)}${boru('M222 60H392', Ct)}${boru('M222 200V136', v.y)}${boru('M222 136V60', b)}${boru('M318 60V136', Math.tanh(Ct))}${boru('M318 136V200', h)}
        ${vana(118, 60, v.f, 'f')}<circle cx="222" cy="60" r="13" style="fill:var(--card);stroke:var(--ink);stroke-width:2"/><path d="M215 60H229M222 53V67" style="stroke:var(--ink);stroke-width:2.5"/>
        <g>${vana(222, 136, v.i, '').replace(/<text.*<\/text>/, '')}<text class="yz" x="196" y="141" style="text-anchor:end">i = ${n(v.i)}</text></g><g>${vana(318, 136, v.o, '').replace(/<text.*<\/text>/, '')}<text class="yz" x="344" y="141" style="text-anchor:start">o = ${n(v.o)}</text></g>
        <text class="yz" x="24" y="65" style="font-weight:700">${n(v.C, 1)}</text><text class="et" x="24" y="38">eski C</text><text class="yz" x="416" y="65" style="font-weight:700">${n(Ct)}</text><text class="et" x="412" y="38">yeni C</text>
        <text class="yz" x="222" y="224" style="font-weight:700">C̃ = ${n(v.y)}</text><text class="yz" x="318" y="224" style="font-weight:700">h = ${n(h, 3)}</text><text class="et" x="344" y="104" style="text-anchor:start">tanh</text></svg>`;
      dur(kutu, `C = f·C(eski) + i·C̃ = ${n(v.f)}·${v.C < 0 ? `(${n(v.C, 1)})` : n(v.C, 1)} + ${n(v.i)}·${v.y < 0 ? `(${n(v.y)})` : n(v.y)} = <strong>${n(Ct)}</strong><br>h = o·tanh(C) = <strong>${n(h, 3)}</strong>. ${v.f > 0.95 && v.i < 0.05 ? 'Bellek olduğu gibi geçti.' : v.f < 0.05 && v.i > 0.5 ? 'Eskisi silindi, yenisi yazıldı.' : v.f < 0.05 ? 'Eskisi silindi.' : 'Eskinin bir kısmı kaldı, üstüne yenisi eklendi.'}`);
    }
    ciz();
  });

  L.adimlar.ic.ysa = { xorAgi, uydur, mse, EG, TU };   // sınama için
})(window.L = window.L || {});
