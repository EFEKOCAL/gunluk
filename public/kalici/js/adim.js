/*
 * adim.js — Tek sayfada adım adım ilerleyen görseller (gorsel.js'in L.gorsel'i buraya sorar).
 *
 * data-gorsel="adimlar": okuma-uret.py'nin ```adimlar bloğu; adımlar slayt resimleridir.
 * data-gorsel="video": ```video bloğu; YouTube videosu ancak "Burada izle"ye basınca yüklenir.
 * Derse özel çizim ve animasyonlar js/ders/<ders kimliği>.js dosyasında durur, L.adimlar.ekle(ad, tanim) ile eklenir:
 *   { ad, adim: () => [adım], basi }  adım adım oynatıcı; basi: ilk adım yalnız kurulumdur
 *   { ad, css, canli(kutu, kok) }     serbest animasyon; kutu'nun içi ona aittir
 * AG'deki adlar: burada çizilen sinir ağları. Sayılar elle yazılmaz, başlangıç ağırlıklarından hesaplanır.
 * Adım { ciz(acik), metin, soru }: soru varsa önce o görünür, cevap (yeni çizim ve metin) istenince açılır.
 */
(function (L) {
  'use strict';

  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  /* ---------- oynatıcı ---------- */
  const CSS = `
  :host { display: block; margin: 0 0 16px; container-type: inline-size; }
  * { box-sizing: border-box; }
  .g { border: 1px solid var(--line); border-radius: 12px; padding: 12px; font-size: 16px; line-height: 1.5; color: var(--ink); background: var(--card); outline: none; }
  h4 { margin: 0 0 8px; font-size: 16px; font-weight: 600; }
  p { margin: 0; }
  .res { display: block; max-width: 100%; max-height: 420px; width: auto; height: auto; margin: 0 auto; padding: 6px; background: #fff; border-radius: 10px; filter: var(--resim-isik); }
  .msg { margin: 10px 0; padding: 8px 12px; min-height: 68px; border-left: 3px solid var(--accent-mid); border-radius: 0 8px 8px 0; background: var(--bg); overflow-x: auto; }
  .msg.soru { border-color: var(--warn); background: var(--warn-soft); }
  .msg .f { display: block; margin: 2px 0; font-size: 18px; white-space: nowrap; }
  @container (max-width: 480px) { .g { padding: 10px 8px; } .msg .f { font-size: 15.5px; white-space: normal; } }
  .msg .not { display: block; margin-top: 4px; font-size: 14px; color: var(--muted); }
  .kes { display: inline-block; vertical-align: middle; text-align: center; font-size: .85em; line-height: 1.2; margin: 0 2px; }
  .kes i { display: block; font-style: normal; border-bottom: 1px solid currentColor; padding: 0 2px; }
  .dug { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; position: sticky; bottom: 0; padding: 6px 0; background: var(--card); z-index: 2; }
  button { font: inherit; font-size: 15px; color: var(--ink); background: none; border: 1px solid var(--line); border-radius: 99px; padding: 5px 14px; min-height: 40px; cursor: pointer; }
  button:hover:not(:disabled) { border-color: var(--accent); }
  button:disabled { opacity: .4; cursor: default; }
  button:focus-visible, .g:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .ana { background: var(--accent); border-color: var(--accent); color: var(--accent-ink, #fff); }
  .say { margin-left: auto; color: var(--muted); font-size: 13px; }
  label { display: flex; align-items: center; gap: 8px; font-size: 15px; } input[type=range] { flex: 1; min-width: 90px; height: 32px; accent-color: var(--accent); } output { min-width: 3.2em; text-align: right; font-variant-numeric: tabular-nums; }
  .ayar { display: grid; gap: 4px 18px; margin: 8px 0; } @container (min-width: 560px) { .ayar { grid-template-columns: 1fr 1fr; } }
  .sec { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; } button[aria-pressed="true"] { background: var(--accent-soft); border-color: var(--accent); }
  canvas { display: block; max-width: 100%; margin: 0 auto; touch-action: manipulation; }
  svg { display: block; width: 100%; max-width: 580px; margin: 0 auto; height: auto; }
  text { font-family: system-ui, sans-serif; fill: var(--ink); text-anchor: middle; }
  .bag { stroke: var(--muted); stroke-opacity: .55; stroke-width: 1.4; fill: none; } .bag:is(.on, .geri, .yeni) { stroke-opacity: 1; }
  .bag.on { stroke: var(--accent); stroke-width: 3; } .bag.geri { stroke: var(--no); stroke-width: 3; stroke-dasharray: 6 5; } .bag.yeni { stroke: var(--signal); stroke-width: 3; }
  .hu { fill: var(--card); stroke: var(--muted); stroke-width: 1.6; }
  .hu.dolu { fill: var(--accent-soft); stroke: var(--accent-mid); } .hu.on { stroke: var(--accent); stroke-width: 4; fill: var(--accent-soft); } .hu.sor { stroke: var(--warn); stroke-width: 3; stroke-dasharray: 5 4; fill: var(--warn-soft); }
  .de { fill: var(--no-soft); stroke: var(--no); stroke-width: 1.4; } .de.on { stroke-width: 3.5; }
  .ha { font-size: 16px; font-weight: 600; } .hd { font-size: 14px; } .dt { font-size: 14px; font-weight: 600; } .kt { font-size: 13.5px; fill: var(--muted); }
  .wa { font-size: 14px; paint-order: stroke; stroke: var(--card); stroke-width: 5px; stroke-linejoin: round; }
  .wa.on { fill: var(--accent); font-weight: 700; } .wa.geri { fill: var(--no); font-weight: 700; } .wa.yeni { fill: var(--signal); font-weight: 700; }
  .oa { fill: var(--accent); } .og { fill: var(--no); } .oy { fill: var(--signal); } .od { fill: var(--muted); }`;

  /** basi: ilk adım yalnız kurulumdur, sayılmaz. */
  function oynat(kap, ad, adim, basi) {
    const kok = kap.attachShadow({ mode: 'open' }), sorulu = adim.some((a) => a.soru);
    kok.innerHTML = `<style>${CSS}</style><div class="g" tabindex="-1"><h4>${esc(ad)}</h4><div class="ekran"></div><div class="msg" aria-live="polite"></div>
      <div class="dug"><button type="button" class="ana" data-ileri></button><button type="button" data-geri>◂ Geri</button><button type="button" data-bas>Baştan</button>${sorulu ? '<button type="button" data-kip aria-pressed="true"></button>' : ''}<span class="say"></span></div></div>`;
    const q = (x) => kok.querySelector(x);
    let k = 0, sor = sorulu, acik = !(sor && adim[0].soru);
    function ciz() {
      const a = adim[k], son = k === adim.length - 1 && acik;
      q('.ekran').innerHTML = a.ciz(acik, adim[k - 1]);
      q('.msg').className = 'msg' + (acik ? '' : ' soru');
      q('.msg').innerHTML = acik ? a.metin : `<strong>Önce tahmin et:</strong> ${a.soru}`;
      const i = q('[data-ileri]');
      i.textContent = acik ? 'İleri ▸' : 'Cevabı göster ▸';
      i.disabled = son;
      q('[data-geri]').disabled = q('[data-bas]').disabled = !k && acik === !(sor && adim[0].soru);
      if (sorulu) { q('[data-kip]').textContent = sor ? 'Tahmin: açık' : 'Tahmin: kapalı'; q('[data-kip]').setAttribute('aria-pressed', String(sor)); }
      q('.say').textContent = !basi ? `adım ${k + 1} / ${adim.length}` : k ? `adım ${k} / ${adim.length - 1}` : 'başlangıç';
    }
    const git = (n) => { k = n; acik = !(sor && adim[k].soru); };
    function ileri() { if (!acik) acik = true; else if (k < adim.length - 1) git(k + 1); ciz(); }
    function geri() {
      if (acik && sor && adim[k].soru) acik = false; else if (k) { k--; acik = true; }
      ciz();
    }
    kok.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-ileri')) ileri();
      else if (b.hasAttribute('data-geri')) geri();
      else { if (b.hasAttribute('data-kip')) { sor = !sor; acik = acik || !sor; } else git(0); ciz(); }
      if (b.disabled) q('.g').focus({ preventScroll: true });
    });
    // Odak buradayken ok tuşları sayfayı değil adımı değiştirir.
    kok.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'ArrowRight') ileri(); else geri();
    });
    ciz();
  }

  /* ---------- slayt resimleri ---------- */
  function resimAdim(kap) {
    const ham = JSON.parse(kap.dataset.adim);
    const im = ([src, w, h, metin]) => `<img class="res" src="${src}" width="${w}" height="${h}" alt="${esc(metin.replace(/<[^>]+>/g, ''))}">`;
    ham.forEach(([src]) => { new Image().src = src; });   // adım değişince resim beklenmesin
    return ham.map((a, i) => ({ soru: a[4], metin: a[3], ciz: (acik) => (acik ? im(a) : i ? im(ham[i - 1]) : `<div style="aspect-ratio:${a[1]}/${a[2]};max-height:420px"></div>`) }));
  }

  /* ---------- ağ çizimi ---------- */
  const OK = ['muted', 'accent', 'no', 'signal'];
  const UC = { '': 0, on: 1, geri: 2, yeni: 3 };
  /** D: { boy, r, hucre: { id: [x, y, ad] }, bag: { 'a-b': yazının bağdaki yeri } }
   *  d: { dolu, delta: { id: yazı }, alt: { id: hücre altı yazı }, ic: { id: hücre içi değer }, et: { bağ: yazı }, hedef, bag: [bağ], tip, sor } */
  function agCiz(D, d) {
    const p = [], ust = [], r = D.r;
    for (const [ad, t] of Object.entries(D.bag)) {
      const [a, b] = ad.split('-'), var_ = d.bag && d.bag.includes(ad) && !d.sor, tip = var_ ? d.tip : '';
      const [x1, y1] = D.hucre[a], [x2, y2] = D.hucre[b], ra = a[0] === 'x' ? 16 : r, L_ = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L_, uy = (y2 - y1) / L_;
      const u1 = [x1 + ux * ra, y1 + uy * ra], u2 = [x2 - ux * (r + 6), y2 - uy * (r + 6)], g = tip === 'geri';
      const s = g ? [x2 - ux * r, y2 - uy * r] : u1, e = g ? [x1 + ux * (ra + 6), y1 + uy * (ra + 6)] : u2;
      (tip ? ust : p).push(`<line class="bag ${tip}" x1="${s[0]}" y1="${s[1]}" x2="${e[0]}" y2="${e[1]}" marker-end="url(#ok${UC[tip]})"/>`);
      const yazi = d.et && d.et[ad];
      if (yazi && (D.hepEt || tip)) ust.push(`<text class="wa ${tip}" x="${x1 + (x2 - x1) * t}" y="${y1 + (y2 - y1) * t + 4}">${yazi}</text>`);
    }
    for (const [id, [x, y, ad]] of Object.entries(D.hucre)) {
      const h = id === d.hedef, ic = d.ic && d.ic[id];
      if (id[0] === 'x') ust.push(`<text class="ha" x="${x}" y="${y + (ic ? -3 : 5)}">${ad}</text>${ic ? `<text class="hd" x="${x}" y="${y + 14}">${ic}</text>` : ''}`);
      else ust.push(`<circle class="hu ${h ? (d.sor ? 'sor' : 'on') : d.dolu.includes(id) ? 'dolu' : ''}" cx="${x}" cy="${y}" r="${r}"/><text class="ha" x="${x}" y="${y + (ic ? -3 : 5)}">${ad}</text>${ic ? `<text class="hd" x="${x}" y="${y + 14}">${ic}</text>` : ''}`);
      if (d.alt && d.alt[id]) ust.push(`<text class="kt" x="${x}" y="${y + r + 17}">${d.alt[id]}</text>`);
      if (d.delta[id]) {
        const w = D.deltaEn;
        ust.push(`<rect class="de ${h && d.tip === 'geri' ? 'on' : ''}" x="${x + D.dx - w / 2}" y="${y + D.dy - 12}" width="${w}" height="24" rx="12"/><text class="dt" x="${x + D.dx}" y="${y + D.dy + 5}">${d.delta[id]}</text>`);
      }
    }
    const cy = D.hucre[D.son];
    ust.push(`<line class="bag" x1="${cy[0] + r}" y1="${cy[1]}" x2="${cy[0] + r + 16}" y2="${cy[1]}" marker-end="url(#ok0)"/><text class="ha" x="${cy[0] + r + 32}" y="${cy[1] + 6}">${D.cikis}</text>${d.beklenen ? `<text class="kt" x="${cy[0] + r + 28}" y="${cy[1] + 28}">${d.beklenen}</text>` : ''}`);
    return `<svg viewBox="0 0 450 ${D.boy}" role="img" aria-label="Sinir ağı çizimi"><defs>${OK.map((c, i) => `<marker id="ok${i}" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="${i ? 9 : 7}" markerHeight="${i ? 9 : 7}" markerUnits="userSpaceOnUse" orient="auto"><path class="${['od', 'oa', 'og', 'oy'][i]}" d="M0 0L8 4L0 8z"/></marker>`).join('')}</defs>${p.join('')}${ust.join('')}</svg>`;
  }
  const F = (...x) => x.map((s) => `<span class="f">${s}</span>`).join('');
  const not = (s) => `<span class="not">${s}</span>`;
  const alt = (h, i) => `${h}<sub>${i}</sub>`;
  const tsp = (h, i) => `${h}<tspan dy="4" font-size="11">${i}</tspan>`;   // SVG'de alt simge

  /* ---------- hocanın 2–3–2–1 ağı (P4 s.31–50): 18 adım ---------- */
  function geriYayilim() {
    const D = { boy: 296, r: 27, son: '6', cikis: 'y', dx: 27, dy: -29, deltaEn: 34,
      hucre: { x1: [18, 95, tsp('x', 1)], x2: [18, 215, tsp('x', 2)], 1: [135, 55, tsp('f', 1)], 2: [135, 155, tsp('f', 2)], 3: [135, 255, tsp('f', 3)], 4: [260, 105, tsp('f', 4)], 5: [260, 205, tsp('f', 5)], 6: [370, 155, tsp('f', 6)] },
      bag: {} };
    const giren = { 1: ['x1', 'x2'], 2: ['x1', 'x2'], 3: ['x1', 'x2'], 4: ['1', '2', '3'], 5: ['1', '2', '3'], 6: ['4', '5'] };
    const cikan = { 1: ['4', '5'], 2: ['4', '5'], 3: ['4', '5'], 4: ['6'], 5: ['6'] };
    const wi = (a, b) => (a[0] === 'x' ? `(${a})${b}` : a + b);            // hocanın alt simgeleri: w(x1)1, w14
    const gir = (a) => (a[0] === 'x' ? alt('x', a[1]) : alt('y', a));       // bağdan gelen değer
    const del = (n) => (n === '6' ? 'δ' : alt('δ', n));
    const cik = (n) => (n === '6' ? 'y' : alt('y', n));
    const et = {};
    for (const b of Object.keys(giren)) for (const a of giren[b]) { D.bag[a + '-' + b] = a[0] === 'x' ? 0.45 : 0.42; et[a + '-' + b] = tsp('w', wi(a, b)); }
    const adim = [], dolu = [], delta = {};
    const ekle = (soru, metin, d) => { const s = { dolu: [...dolu], delta: { ...delta }, et, ...d }, once = { ...s, delta: { ...s.delta } }; adim.push({ soru, metin, once, ciz: (acik) => agCiz(D, acik ? s : { ...once, sor: true }) }); return once; };
    ekle('', '2 girdi, 3 + 2 ara hücre, 1 çıktı. Her hücre iki iş yapar: girdilerini ağırlıklarıyla toplar, sonucu f fonksiyonundan geçirir. Eşikler sadelik için çizilmemiş.', {});
    // İleri: 6 adım
    const ileriNot = { 1: 'İleri hesaplama başladı.', 4: 'İkinci ara katmanın girdisi artık x değil, birinci katmanın çıktılarıdır.', 6: 'İleri hesaplama bitti: ağın cevabı y.' };
    const ileriSor = { 1: `${alt('y', 1)} için hangi bağlar girer? Formülünü yaz.`, 2: `${alt('y', 2)}?`, 3: `${alt('y', 3)}?`, 4: `Sıra ${alt('f', 4)}'te. Girdileri artık kim?`, 5: `${alt('y', 5)}?`, 6: 'Çıktı hücresi y\'yi nasıl bulur?' };
    for (const n of Object.keys(giren)) {
      ekle(ileriSor[n], F(`${cik(n)} = ${alt('f', n)}( ${giren[n].map((a) => `${alt('w', wi(a, n))}·${gir(a)}`).join(' + ')} )`) + (ileriNot[n] ? not(ileriNot[n]) : ''),
        { hedef: n, tip: 'on', bag: giren[n].map((a) => a + '-' + n) });
      dolu.push(n);
    }
    // Hata ve geri: δ eklenince çizimde görünür, soru anında görünmez
    const geri = (n, soru, metin, bag) => { delta[n] = n === '6' ? 'δ' : tsp('δ', n); const o = ekle(soru, metin, { hedef: n, tip: 'geri', bag }); delete o.delta[n]; };
    geri('6', 'Ağ y dedi, doğrusu z. Çıktının hatası nasıl bulunur?', F('δ = z − y') + not('z: beklenen değer. Hatası doğrudan bilinen tek hücre budur.'), []);
    const geriNot = { 4: 'Hata, geldiği bağın ağırlığı kadar geri taşınır.', 1: `${alt('f', 1)} iki hücreyi besliyor, o yüzden hatası iki yerden toplanır.`, 3: 'Bütün hücrelerin hatası belli oldu. Şimdi sıra ağırlıklarda.' };
    const geriSor = { 4: `${alt('f', 4)}'ün doğru cevabını kimse söylemedi. ${alt('δ', 4)} nereden gelir?`, 5: `${alt('δ', 5)}?`, 1: `${alt('f', 1)} hem ${alt('f', 4)}'e hem ${alt('f', 5)}'e bağlı. ${alt('δ', 1)} nasıl bulunur?`, 2: `${alt('δ', 2)}?`, 3: `${alt('δ', 3)}?` };
    for (const n of ['4', '5', '1', '2', '3']) geri(n, geriSor[n], F(`${del(n)} = ${cikan[n].map((b) => `${alt('w', wi(n, b))}·${del(b)}`).join(' + ')}`) + (geriNot[n] ? not(geriNot[n]) : ''), cikan[n].map((b) => n + '-' + b));
    // Güncelleme: 6 adım, hocanın sırasıyla (girdi tarafından çıktıya)
    const yeniNot = { 1: 'Kalıp hep aynı: eski ağırlık + η · bağın ucundaki δ · o hücrenin türevi · bağdan gelen değer. Kitap türevi δ\'nın içine yazar; hesap sorusunda kitabınkini kullan.', 4: `Bağdan gelen değer artık x değil ${alt('y', 1)}, ${alt('y', 2)}, ${alt('y', 3)}.`, 6: 'Bir örnek bitti. Sıradaki örnekle ileri hesaplamaya dönülür.' };
    const yeniSor = { 1: `${alt('f', 1)}'e giren iki ağırlık nasıl değişir?`, 2: `${alt('f', 2)}'ye giren ağırlıklar?`, 3: `${alt('f', 3)}'e giren ağırlıklar?`, 4: `${alt('f', 4)}'e giren üç ağırlık? Bu kez bağdan ne geliyor?`, 5: `${alt('f', 5)}'e giren ağırlıklar?`, 6: 'Son iki ağırlık?' };
    for (const n of Object.keys(giren)) {
      ekle(yeniSor[n], F(...giren[n].map((a) => `${alt("w'", wi(a, n))} = ${alt('w', wi(a, n))} + η·${del(n)}·<span class="kes"><i>d${alt('f', n)}(e)</i>de</span>·${gir(a)}`)) + (yeniNot[n] ? not(yeniNot[n]) : ''),
        { hedef: n, tip: 'yeni', bag: giren[n].map((a) => a + '-' + n) });
    }
    return adim;
  }

  /* ---------- sayılarla 2–2–1 ağı ---------- */
  const sig = (x) => 1 / (1 + Math.exp(-x));
  /** Bir örneğin ileri ve geri hesabı (kitabın formülleri, önceki değişim yok). A[k][j]: girdi k → ara j. */
  function hesap({ G, B, A, ba, V, bc, lam }) {
    const net = [0, 1].map((j) => G[0] * A[0][j] + G[1] * A[1][j] + ba[j]), c = net.map(sig);
    const NET = c[0] * V[0] + c[1] * V[1] + bc, C = sig(NET), E = B - C, d = C * (1 - C) * E;
    const dj = [0, 1].map((j) => c[j] * (1 - c[j]) * V[j] * d);
    const y = { G, B, lam, A: A.map((s, k) => s.map((w, j) => w + lam * dj[j] * G[k])), ba: ba.map((b, j) => b + lam * dj[j]), V: V.map((v, j) => v + lam * d * c[j]), bc: bc + lam * d };
    return { net, c, NET, C, E, d, dj, y };
  }
  function sayili(P, hane) {
    const f = (x, h = hane) => { const s = Math.abs(x).toFixed(h); return (x < 0 && +s ? '−' : '') + s.replace('.', ','); };
    const kisa = (x) => (Math.round(x * 1e6) / 1e6).toString().replace('.', ',').replace('-', '−');   // verilen sayılar: olduğu gibi
    const par = (s) => (s[0] === '−' ? `(${s})` : s);
    const h = hesap(P), son = hesap(h.y), { G, B, A, ba, V, bc, lam } = P, y = h.y;
    const D = { boy: 322, r: hane > 4 ? 37 : 34, son: 'c', cikis: 'Ç', dx: 0, dy: hane > 4 ? -53 : -50, deltaEn: hane > 4 ? 104 : 86, hepEt: true,
      hucre: { x1: [14, 85, tsp('G', 1)], x2: [14, 240, tsp('G', 2)], a1: [195, 85, tsp('Ç', 1)], a2: [195, 240, tsp('Ç', 2)], c: [365, 162, 'Ç'] },
      bag: { 'x1-a1': 0.46, 'x1-a2': 0.3, 'x2-a1': 0.3, 'x2-a2': 0.46, 'a1-c': 0.5, 'a2-c': 0.5 } };
    const et = { 'x1-a1': kisa(A[0][0]), 'x1-a2': kisa(A[0][1]), 'x2-a1': kisa(A[1][0]), 'x2-a2': kisa(A[1][1]), 'a1-c': kisa(V[0]), 'a2-c': kisa(V[1]) };
    const altY = { a1: 'eşik ' + kisa(ba[0]), a2: 'eşik ' + kisa(ba[1]), c: 'eşik ' + kisa(bc) };
    const ic = { x1: kisa(G[0]), x2: kisa(G[1]) }, delta = {}, dolu = [], adim = [];
    let once = null;
    const foto = () => ({ dolu: [...dolu], delta: { ...delta }, ic: { ...ic }, et: { ...et }, alt: { ...altY }, beklenen: 'B = ' + kisa(B) });
    /** degis: bu adımın çizime yazdığı değerler; soru anında önceki hal görünür. */
    function ekle(soru, metin, d, degis) {
      once = foto();
      if (degis) degis();
      const s = { ...foto(), ...d }, o = { ...once, hedef: d.hedef, sor: true };
      if (d.hedef && d.tip === 'on') dolu.push(d.hedef);
      adim.push({ soru, metin, ciz: (acik) => agCiz(D, acik ? s : o) });
    }
    ekle('', `Verilenler: G = (${kisa(G[0])}; ${kisa(G[1])}), beklenen B = ${kisa(B)}, λ = ${kisa(lam)}, önceki değişim yok. Bağların üstünde ağırlıklar, hücrelerin altında eşikler yazıyor. Kâğıdını al, her adımı önce kendin hesapla.`, {});
    [0, 1].forEach((j) => ekle(`${alt('Ç', j + 1)} kaç? Önce ${alt('NET', j + 1)}, sonra sigmoid.`,
      F(`${alt('NET', j + 1)} = ${kisa(G[0])}·${par(kisa(A[0][j]))} + ${kisa(G[1])}·${par(kisa(A[1][j]))} + ${par(kisa(ba[j]))} = ${f(h.net[j])}`, `${alt('Ç', j + 1)} = 1 / (1 + e<sup>${f(-h.net[j])}</sup>) = <strong>${f(h.c[j])}</strong>`),
      { hedef: 'a' + (j + 1), tip: 'on', bag: [`x1-a${j + 1}`, `x2-a${j + 1}`] }, () => { ic['a' + (j + 1)] = f(h.c[j]); }));
    ekle(`Ağın çıktısı Ç kaç? Girdileri ${alt('Ç', 1)} ve ${alt('Ç', 2)}.`,
      F(`NET = ${f(h.c[0])}·${par(kisa(V[0]))} + ${f(h.c[1])}·${par(kisa(V[1]))} + ${par(kisa(bc))} = ${f(h.NET)}`, `Ç = <strong>${f(h.C)}</strong>`) + not('İleri hesaplama bitti.'),
      { hedef: 'c', tip: 'on', bag: ['a1-c', 'a2-c'] }, () => { ic.c = f(h.C); });
    ekle('Hata E kaç?', F(`E = B − Ç = ${kisa(B)} − ${f(h.C)} = <strong>${f(h.E)}</strong>`) + not(h.E > 0 ? 'Artı: çıktı büyümeli.' : 'Eksi: çıktı küçülmeli.'), { hedef: 'c', tip: 'geri', bag: [] });
    ekle('Çıktı hücresinin δ’sı?', F('δ = Ç·(1 − Ç)·E', `= ${f(h.C)}·${f(1 - h.C)}·${par(f(h.E))} = <strong>${f(h.d)}</strong>`), { hedef: 'c', tip: 'geri', bag: [] }, () => { delta.c = 'δ ' + f(h.d); });
    [0, 1].forEach((j) => ekle(j ? `${alt('δ', 2)}? Kendi türevini kullan.` : `${alt('Ç', 1)}’in hatasını kimse söylemedi. ${alt('δ', 1)} nasıl bulunur?`,
      F(`${alt('δ', j + 1)} = ${alt('Ç', j + 1)}·(1 − ${alt('Ç', j + 1)})·bağ·δ`, `= ${f(h.c[j])}·${f(1 - h.c[j])}·${par(kisa(V[j]))}·${par(f(h.d))} = <strong>${f(h.dj[j])}</strong>`) + (j ? '' : not('Bağın eski ağırlığı kullanılır; bu yüzden bütün δ’lar bitmeden ağırlık değiştirmiyoruz.')),
      { hedef: 'a' + (j + 1), tip: 'geri', bag: [`a${j + 1}-c`] }, () => { delta['a' + (j + 1)] = 'δ ' + f(h.dj[j]); }));
    const yaz = (ad, eski, dl, gel, yeni) => `${ad} = ${kisa(eski)} + ${kisa(lam)}·${par(f(dl))}${gel == null ? '' : `·${gel}`} = <strong>${f(yeni)}</strong>`;
    ekle('Çıktıya giren iki ağırlık ve çıktı eşiği? Kalıp: eski + λ · δ · bağdan gelen değer.',
      F(yaz('ara₁→çıktı', V[0], h.d, f(h.c[0]), y.V[0]), yaz('ara₂→çıktı', V[1], h.d, f(h.c[1]), y.V[1]), yaz('eşik', bc, h.d, null, y.bc)) + not('Eşiğin girdisi hep 1’dir.'),
      { hedef: 'c', tip: 'yeni', bag: ['a1-c', 'a2-c'] }, () => { et['a1-c'] = f(y.V[0]); et['a2-c'] = f(y.V[1]); altY.c = 'eşik ' + f(y.bc); });
    [0, 1].forEach((j) => ekle(`ara ${j ? '2’ye' : '1’e'} giren ağırlıklar ve eşiği?`,
      F(...[0, 1].map((k) => (G[k] ? yaz(`G${'₁₂'[k]}→ara${'₁₂'[j]}`, A[k][j], h.dj[j], kisa(G[k]), y.A[k][j]) : `G${'₁₂'[k]}→ara${'₁₂'[j]}: girdi 0, değişmez`)), yaz('eşik', ba[j], h.dj[j], null, y.ba[j])),
      { hedef: 'a' + (j + 1), tip: 'yeni', bag: [0, 1].filter((k) => G[k]).map((k) => `x${k + 1}-a${j + 1}`) },
      () => { [0, 1].forEach((k) => { if (G[k]) et[`x${k + 1}-a${j + 1}`] = f(y.A[k][j]); }); altY['a' + (j + 1)] = 'eşik ' + f(y.ba[j]); }));
    ekle(`Aynı girdiyi yeni ağırlıklarla verirsek çıktı (şimdi ${f(h.C)}) hangi yöne gider?`, F(`Ç = <strong>${f(son.C)}</strong>`) + not(`${f(h.C)} → ${f(son.C)}: beklenen ${kisa(B)} değerine yaklaştı. Eğitim bu turu binlerce kez tekrarlar.`),
      { hedef: 'c', tip: 'on', bag: [] }, () => { ic.a1 = f(son.c[0]); ic.a2 = f(son.c[1]); ic.c = f(son.C); for (const k of Object.keys(delta)) delete delta[k]; });
    return adim;
  }

  // ad → { ad, adim() }
  const AG = {
    'geri-yayilim': { basi: true, ad: 'Geri yayılım adım adım: hocanın 2–3–2–1 ağı', adim: geriYayilim },
    'geri-yayilim-sayi': { basi: true, ad: 'Sayılarla geri yayılım: 2–2–1 ağı', adim: () => sayili({ G: [1, 0], B: 1, lam: 0.5, A: [[0.5, -0.5], [0.3, 0.8]], ba: [0.1, -0.2], V: [0.4, -0.6], bc: 0.2 }, 4) },
    'xor-ilk-ornek': { basi: true, ad: 'XOR, birinci örnek (0, 0): ileri ve geri', adim: () => sayili({ G: [0, 0], B: 0, lam: 0.5, A: [[0.129952, 0.570345], [-0.923123, 0.328932]], ba: [0.341232, -0.115223], V: [0.164732, 0.752621], bc: -0.993423 }, 6) },
  };

  /* ---------- video ---------- */
  function video(kap) {
    const { yt, bas, ad, kanal, not } = kap.dataset, kok = kap.attachShadow({ mode: 'open' }), t = +bas || 0;
    kok.innerHTML = `<style>${CSS} .v { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; } .v div { flex: 1 1 220px; min-width: 0; } .v small { display: block; font-size: 14px; color: var(--muted); }
      a { color: var(--accent); font-size: 14px; } iframe { display: block; width: 100%; aspect-ratio: 16 / 9; margin-top: 10px; border: 0; border-radius: 10px; }</style>
      <div class="g"><div class="v"><div><strong>${esc(ad)}</strong><small>${esc(kanal)}</small>${not ? `<small>${esc(not)}</small>` : ''}</div>
      <button type="button">Burada izle</button><a href="https://www.youtube.com/watch?v=${yt}${t ? `&t=${t}s` : ''}" target="_blank" rel="noopener">YouTube'da aç</a></div></div>`;
    const b = kok.querySelector('button');
    b.onclick = () => {
      const v = kok.querySelector('iframe');
      if (v) v.remove(); else kok.querySelector('.g').insertAdjacentHTML('beforeend', `<iframe src="https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0${t ? `&start=${t}` : ''}" title="${esc(ad)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`);
      b.textContent = v ? 'Burada izle' : 'Videoyu kapat';
    };
  }
  function canli(kap, t) {
    const kok = kap.attachShadow({ mode: 'open' });
    kok.innerHTML = `<style>${CSS} ${t.css || ''}</style><div class="g"><h4>${esc(t.ad)}</h4><div class="canli"></div></div>`;
    // Ok tuşları (kaydırıcı) alttaki sayfayı değiştirmesin.
    kok.addEventListener('keydown', (e) => { if (e.key.startsWith('Arrow')) e.stopPropagation(); });
    t.canli(kok.querySelector('.canli'), kok);
  }

  L.adimlar = function (kap) {
    const ad = kap.dataset.gorsel, t = AG[ad];
    if (ad !== 'adimlar' && ad !== 'video' && !t) return false;
    if (kap.shadowRoot) return true;
    if (ad === 'adimlar') oynat(kap, kap.dataset.ad, resimAdim(kap));
    else if (ad === 'video') video(kap);
    else if (t.canli) canli(kap, t);
    else oynat(kap, t.ad, t.adim(), t.basi);
    return true;
  };
  L.adimlar.ekle = (ad, tanim) => { AG[ad] = tanim; };
  L.adimlar.ic = { AG, esc };
})(window.L = window.L || {});
