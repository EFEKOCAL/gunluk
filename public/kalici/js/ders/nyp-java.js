/*
 * nyp-java: derse özel animasyonlar. Kullanım: adim.js'in başı, L.adimlar.ekle.
 * Java'nın davranışını hesaplayan kısımlar M'de, çizimden ayrı durur; her seçenek gerçek Java ile karşılaştırıldı.
 */
(function (L) {
  'use strict';

  const ekle = L.adimlar.ekle, esc = L.adimlar.ic.esc;
  const azHareket = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const c = (s) => `<code>${esc(s)}</code>`;

  /* ---------- Java'nın kuralları ---------- */
  const SINIF = ['Hayvan', 'Kopek', 'Yavru'];   // her biri bir öncekini genişletir
  const DA = ['Hayvan’da', 'Kopek’te', 'Yavru’da'];
  const DEN = { A: 'A’dan', B: 'B’den', C: 'C’den' }, YE = { A: 'A’ya', B: 'B’ye', C: 'C’ye' };
  const UYE = [{ 'ses()': '...', 'tur()': 'hayvan' }, { 'ses()': 'hav', 'tur()': 'köpek', 'havla()': 'HAV HAV' }, {}];
  const bul = (i, m) => { while (i >= 0 && !(m in UYE[i])) i--; return i; };
  const M = {
    /** v: değişkenin sınıfı, n: nesnenin sınıfı (sıra). */
    metot(v, n, m) {
      if (n < v) return { hata: 'atama' };
      const d = bul(v, m);
      if (d < 0) return { hata: 'yok' };
      const s = m === 'tur()' ? d : bul(n, m);
      return { derleyici: d, jvm: s, cikti: UYE[s][m] };
    },
    /** yer: catch'in olduğu metot (0 main … 2 m2, -1 yok). m3 ArithmeticException atar. */
    istisna(yer, tip) {
      const uyar = tip !== 'NullPointerException', out = [];
      for (let i = 2; i >= 0; i--) if (i === yer && uyar) { out.push('yakalandı'); for (let j = i; j >= 0; j--) out.push(['main', 'm1', 'm2'][j] + ' sonu'); return { yakalayan: i, out }; }
      return { yakalayan: -1, out };
    },
    /** durum: 0 hata yok, 1 Exception1, 2 Exception2, 3 yakalanmayan. Öğe: [ne, satır] */
    yol: (durum) => [['s1', 's2', 's3', 'f', 'sonraki'], ['s1', 's2', 'h1', 'f', 'sonraki'], ['s1', 's2', 'h2', 'throw ex', 'f'], ['s1', 's2', 'f']][durum],
    buyu: (k) => k + (k >> 1),   // ArrayList.grow: yarısı kadar büyür
    /** List<X> l = new ArrayList<Y>(): [atama, l.add(5), Number n = l.get(0)] */
    joker(x, y) {
      const at = { 'Number': y === 'Number', '? extends Number': y !== 'Object', '? super Integer': true, '?': true }[x];
      return [at, x === 'Number' || x === '? super Integer', x === 'Number' || x === '? extends Number'];
    },
    fib(n) { const d = []; const f = (k, ata) => { const i = d.push({ k, ata }) - 1; if (k > 1) { f(k - 1, i); f(k - 2, i); } }; f(n, -1); return d; },
    hanoi(n) {
      const o = [], f = (k, a, b, y) => {
        o.push({ t: 'gir', k, a, b, y });
        if (k === 1) o.push({ t: 'tasi', k, a, b });
        else { f(k - 1, a, y, b); o.push({ t: 'tasi', k, a, b }); f(k - 1, y, b, a); }
        o.push({ t: 'cik' });
      };
      f(n, 'A', 'B', 'C'); return o;
    },
  };

  /* ---------- ortak parçalar ---------- */
  const CSS = `
    svg { max-width: 460px; }
    code { font-family: ui-monospace, Consolas, monospace; font-size: .92em; }
    .b { fill: var(--bg); stroke: var(--muted); stroke-opacity: .6; stroke-width: 1.4; } .b.a { fill: var(--accent-soft); stroke: var(--accent); stroke-opacity: 1; }
    .b.s { fill: var(--warn-soft); stroke: var(--warn); stroke-opacity: 1; } .b.n { fill: var(--no-soft); stroke: var(--no); stroke-opacity: 1; } .b.y { fill: var(--ok-soft); stroke: var(--ok); stroke-opacity: 1; }
    .b.d { fill: none; stroke-dasharray: 5 4; }
    .t { font-size: 13.5px; } .m { font-family: ui-monospace, Consolas, monospace; font-size: 13px; } .k { font-size: 12.5px; fill: var(--muted); } .sol { text-anchor: start; } .sag { text-anchor: end; } .kalin { font-weight: 700; }
    .c { fill: none; stroke: var(--muted); stroke-width: 1.6; } .c.a { stroke: var(--accent); stroke-width: 2.4; } .c.s { stroke: var(--warn); stroke-width: 2.4; } .c.n { stroke: var(--no); stroke-width: 2.4; } .c.y { stroke: var(--signal); stroke-width: 2.4; }
    .u { fill: var(--muted); } .u.a { fill: var(--accent); } .u.s { fill: var(--warn); } .u.n { fill: var(--no); } .u.y { fill: var(--signal); }
    .grup { margin: 8px 0; } .grup > span { display: block; font-size: 14px; color: var(--muted); margin-bottom: 4px; } .grup .sec { margin: 0; }
    .sec button { font-size: 14px; padding: 5px 11px; } .sec button.kod { font-family: ui-monospace, Consolas, monospace; font-size: 13px; }
    .cik { margin: 8px 0; padding: 6px 10px; border: 1px solid var(--line); border-radius: 8px; font: 13.5px/1.5 ui-monospace, Consolas, monospace; min-height: 34px; overflow-wrap: anywhere; }
    .yigin { margin: 8px 0; font: 13px/1.5 ui-monospace, Consolas, monospace; min-height: var(--boy, 0); } .yigin div { padding: 3px 9px; margin-top: 3px; border: 1px solid var(--line); border-radius: 6px; } .yigin div.on { background: var(--accent-soft); border-color: var(--accent); }
    .msg { overflow-wrap: anywhere; }`;
  const R = (x, y, w, h, k = '', r = 6) => `<rect class="b ${k}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
  const Y = (x, y, s, k = 't') => `<text class="${k}" x="${x}" y="${y}">${esc(s)}</text>`;
  /** Ok: düz çizgi ve ucu. */
  function ok(x1, y1, x2, y2, k = '', kesik) {
    const u = Math.hypot(x2 - x1, y2 - y1) || 1, a = (x2 - x1) / u, b = (y2 - y1) / u, gx = x2 - a * 9, gy = y2 - b * 9;
    return `<path class="c ${k}" ${kesik ? 'stroke-dasharray="5 4"' : ''} d="M${x1} ${y1}L${gx} ${gy}"/><path class="u ${k}" d="M${x2} ${y2}L${gx - b * 5} ${gy + a * 5}L${gx + b * 5} ${gy - a * 5}z"/>`;
  }
  const svg = (boy, ic, ad) => `<svg viewBox="0 0 360 ${boy}" role="img" aria-label="${esc(ad)}">${ic}</svg>`;

  const DUR = {};
  /** Tek seferde bir gösteri: yenisi başlayınca ya da öğe sayfadan kalkınca eskisi durur. */
  function kosucu(kutu) {
    let no = 0;
    return {
      dur() { no++; },
      async bas(is) {
        const ben = ++no, bak = () => { if (ben !== no || !kutu.isConnected) throw DUR; };
        const bekle = (ms) => new Promise((r) => setTimeout(r, ms)).then(bak);
        const kay = (ms, f) => new Promise((tamam, red) => {
          if (azHareket()) { f(1); setTimeout(tamam, ms); return; }
          const bas0 = performance.now(), kare = (t) => {
            try { bak(); } catch (e) { red(e); return; }
            const u = Math.min(Math.max((t - bas0) / ms, 0), 1);
            f(u < .5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u));
            if (u < 1) requestAnimationFrame(kare); else tamam();
          };
          requestAnimationFrame(kare);
        }).then(bak);
        try { await is({ bekle, kay }); } catch (e) { if (e !== DUR) throw e; }
      },
    };
  }
  /** Seçenek düğmeleri; seçilen i cb'ye gider. */
  function grup(kap, baslik, sec, i, cb, kod) {
    const d = document.createElement('div');
    d.className = 'grup';
    d.innerHTML = `${baslik ? `<span>${baslik}</span>` : ''}<div class="sec" role="group">${sec.map((s, j) => `<button type="button" class="${kod ? 'kod' : ''}" aria-pressed="${j === i}">${esc(s)}</button>`).join('')}</div>`;
    d.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const hep = [...d.querySelectorAll('button')], j = hep.indexOf(b);
      hep.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      cb(j);
    };
    kap.append(d);
  }
  /** İskelet: <div data-x> parçaları q('x') ile bulunur. */
  function kur(kutu, html) { kutu.innerHTML = html; return (x) => kutu.querySelector(`[data-${x}]`); }
  const HTML = { ekran: '<div data-ekran></div>', msg: '<div class="msg" data-msg aria-live="polite"></div>', sec: '<div data-sec></div>', cik: '<div class="cik" data-cik></div>' };
  const canli = (ad, baslik, f, css = '') => ekle(ad, { ad: baslik, css: CSS + css, canli: f });

  /* ---------- Bölüm 1: referans oyun alanı ---------- */
  canli('referans-oyun', 'Oklarla oyna: hangi satır neyi değiştirir?', (kutu) => {
    const q = kur(kutu, HTML.ekran + HTML.msg + HTML.sec + '<div class="dug"><button type="button" data-bas>Baştan</button></div>'), k = kosucu(kutu);
    const SY = [6, 66, 126], VY = { c1: 13, c2: 73 };
    let yer, v;                                    // yer[i]: nesnenin yarıçapı ya da null; v: değişken → yer
    const canliMi = (i) => v.c1 === i || v.c2 === i;
    function ciz(uc = {}, vurgu = -1) {
      let s = Object.keys(VY).map((a) => {
        const y = VY[a], h = v[a], u = uc[a] || (h < 0 ? null : SY[h] + 25);
        return Y(34, y + 23, a, 'm kalin') + R(52, y, 62, 36, h < 0 ? 'd' : 's') + Y(83, y + 23, h < 0 ? 'null' : 'adres', 'm') + (u === null ? '' : ok(114, y + 18, 222, u, 's'));
      }).join('');
      yer.forEach((r, i) => {
        if (r === null) return;
        const l = canliMi(i);
        s += R(226, SY[i], 130, 50, !l ? 'd' : i === vurgu ? 'y' : 'a') + Y(291, SY[i] + 20, l ? ': Circle' : 'gösteren yok', l ? 't kalin' : 'k') + Y(291, SY[i] + 39, 'radius ' + r, l ? 'm' : 'k');
      });
      q('ekran').innerHTML = svg(180, s, 'c1 ve c2 değişkenleri ile gösterdikleri daireler');
    }
    const oku = (a) => (v[a] < 0 ? 'null' : yer[v[a]]);
    const son = (m) => { q('msg').innerHTML = `${m}<span class="not">Şimdi: ${c('c1.radius')} ${oku('c1')} · ${c('c2.radius')} ${oku('c2')} · ${c('c1 == c2')} ${v.c1 === v.c2}</span>`; };
    function sifir() { k.dur(); yer = [5, 9, null]; v = { c1: 0, c2: 1 }; ciz(); son('Bir satır seç. Basmadan önce okun nereye gideceğini söyle.'); }
    const kaydir = (a, hedef, m) => k.bas(async (o) => {
      const once = v[a] < 0 ? VY[a] + 18 : SY[v[a]] + 25, eski = v[a];
      v[a] = hedef;
      if (hedef >= 0) await o.kay(600, (u) => ciz({ [a]: once + (SY[hedef] + 25 - once) * u }));
      ciz();
      son(m + (eski >= 0 && eski !== hedef && !canliMi(eski) ? ' Eski daireyi gösteren kalmadı, JVM onu toplar.' : ''));
    });
    const alan = (a, r) => {
      if (v[a] < 0) { k.dur(); ciz(); son(`<strong>NullPointerException:</strong> ${c(a)} hiçbir nesneyi göstermiyor, değiştirecek yarıçap yok.`); return; }
      k.dur(); yer[v[a]] = r; ciz({}, v[a]);
      son(v.c1 === v.c2 ? 'Ok değişmedi, dairenin içi değişti. İki değişken de aynı daireyi gösterdiği için ikisinden de yeni değer okunur.' : 'Ok değişmedi, yalnız o dairenin içi değişti. Öteki daire aynı.');
    };
    const yeni = () => {
      let i = yer.indexOf(null);
      if (i < 0) { yer = yer.map((r, j) => (canliMi(j) ? r : null)); i = yer.indexOf(null); }   // çöp toplama
      yer[i] = 1; kaydir('c1', i, 'Yeni bir daire doğdu, ok ona döndü. Eski dairenin içi değişmedi.');
    };
    const IS = [['c1 = c2;', () => kaydir('c1', v.c2, 'Kopyalanan şey adres: ok kaydı, daire kopyalanmadı.')], ['c2 = c1;', () => kaydir('c2', v.c1, 'Kopyalanan şey adres: ok kaydı, daire kopyalanmadı.')],
      ['c1 = new Circle(1);', yeni], ['c1.radius = 100;', () => alan('c1', 100)], ['c2.radius = 7;', () => alan('c2', 7)], ['c2 = null;', () => kaydir('c2', -1, 'Ok silindi. Dairenin kendisine dokunulmadı.')]];
    q('sec').innerHTML = `<div class="sec">${IS.map(([s], i) => `<button type="button" class="kod" data-is="${i}">${esc(s)}</button>`).join('')}</div>`;
    q('sec').onclick = (e) => { const b = e.target.closest('[data-is]'); if (b) IS[b.dataset.is][1](); };
    q('bas').onclick = sifir;
    sifir();
  });

  /* ---------- Bölüm 1: metoda geçirme ---------- */
  canli('metoda-gecir', 'Metodun içinde ne yaparsan main görür?', (kutu) => {
    const q = kur(kutu, `<p>${c('dene(n, daire)')} çağrılıyor. Gövdeye hangi satır yazılsın?</p>` + HTML.sec + HTML.ekran + HTML.msg + '<div class="dug"><button type="button" class="ana" data-oyna>Çağır ▸</button></div>'), k = kosucu(kutu);
    const G = ['times = 0;', 'c.radius = 100;', 'c = new Circle(99);'];
    const SON = ['Yalnız kopya sıfırlandı. <code>n</code> hâlâ <strong>5</strong>.',
      '<code>c</code> de <code>daire</code> de aynı nesneyi gösteriyor. <code>daire.radius</code> <strong>100</strong> oldu.',
      '<code>c</code>’nin oku yeni daireye döndü, <code>daire</code>’ninki yerinde kaldı. <code>daire.radius</code> hâlâ <strong>1</strong>. Metot, main’in okunu değiştiremez.'];
    let g = 0;
    /** d: { ac: çerçeve açık mı, t, r: asıl daire, y2: yeni daire var, uc: c okunun ucu, uc0: kopya uçuşu 0–1 } */
    function ciz(d) {
      const cer = (y, ad, k2) => R(4, y, 176, 96, k2) + Y(14, y + 18, ad, 'm kalin sol');
      const dg = (y, ad, s, k2) => Y(72, y + 20, ad, 'm sag') + R(80, y, 84, 28, k2) + Y(122, y + 19, s, 'm');
      let s = cer(118, 'main', '') + dg(140, 'n', '5', '') + dg(176, 'daire', 'adres', 's') + ok(164, 190, 236, 176, 's') + R(240, 142, 116, 50, d.r === 100 ? 'y' : 'a') + Y(298, 162, ': Circle', 't kalin') + Y(298, 181, 'radius ' + d.r, 'm');
      if (d.ac) {
        s += cer(8, 'dene', 'a') + dg(30, 'times', d.t, d.t ? '' : 'y') + dg(66, 'c', 'adres', 's') + ok(164, 80, 236, d.uc, 's');
        if (d.y2) s += R(240, 40, 116, 50, 'y') + Y(298, 60, ': Circle', 't kalin') + Y(298, 79, 'radius 99', 'm');
      }
      if (!d.ac) s += R(4, 8, 176, 96, 'd') + (d.uc0 == null ? Y(92, 60, d.son ? 'dene: silindi' : 'dene: henüz çağrılmadı', 'k') : '');
      if (d.uc0 != null) s += [[140, 30, '5'], [176, 66, 'adres']].map(([a, b, y]) => { const yy = a + (b - a) * d.uc0; return R(80, yy, 84, 28, 'y') + Y(122, yy + 19, y, 'm'); }).join('');
      q('ekran').innerHTML = svg(222, s, 'main ve dene çerçeveleri ile bellekteki daire');
    }
    const bos = () => { k.dur(); ciz({ r: 1 }); q('msg').className = 'msg soru'; q('msg').innerHTML = `<strong>Önce tahmin et:</strong> metot bitince main’de ${g ? c('daire.radius') : c('n')} kaç olur?`; };
    grup(q('sec'), '', G, 0, (i) => { g = i; bos(); }, true);
    q('oyna').onclick = () => k.bas(async (o) => {
      const m = q('msg'); m.className = 'msg';
      m.innerHTML = 'Değerler kopyalanıyor: sayının kendisi ve adres.';
      await o.kay(900, (u) => ciz({ r: 1, uc0: u }));
      ciz({ ac: 1, t: 5, r: 1, uc: 158 });
      await o.bekle(1100);
      m.innerHTML = `Gövde çalışıyor: ${c(G[g])}`;
      const d = { ac: 1, t: g ? 5 : 0, r: g === 1 ? 100 : 1, y2: g === 2, uc: 158 };
      if (g === 2) await o.kay(800, (u) => ciz({ ...d, uc: 158 - 92 * u })); else ciz(d);
      if (g === 2) d.uc = 66;
      await o.bekle(1500);
      ciz({ r: d.r, son: 1 });
      m.innerHTML = `<code>dene</code> bitti, çerçevesi silindi. ${SON[g]}`;
    });
    bos();
  });

  /* ---------- Bölüm 1: ArrayList büyümesi ---------- */
  canli('liste-buyur', 'ArrayList dolunca ne yapar?', (kutu) => {
    const q = kur(kutu, HTML.ekran + HTML.msg + '<div class="dug"><button type="button" class="ana" data-ek>add(...)</button><button type="button" data-bas>Baştan</button></div>'), k = kosucu(kutu);
    let kap, n, kopya, mesgul;
    const X = (i) => 6 + (i % 9) * 39, yer = (i, y0) => y0 + Math.floor(i / 9) * 32;
    const hucre = (i, y0, dolu, k2) => R(X(i), yer(i, y0), 36, 29, dolu ? k2 : 'd', 3) + (dolu ? Y(X(i) + 18, yer(i, y0) + 20, String(i + 1), 'm') : '');
    /** eski: { kap, u } büyüme anı; ilk u eleman yeni diziye geçti. */
    function ciz(eski, yeniEl = -1) {
      let s = '';
      if (eski) {
        s += Y(6, 134, `eski dizi: ${eski.kap} yer`, 'k sol');
        for (let i = 0; i < eski.kap; i++) s += hucre(i, 140, true, i < eski.u ? 'd' : 's');
      }
      s += Y(6, 14, `${eski ? 'yeni dizi' : 'içerideki dizi'}: ${kap} yer`, 'k sol');
      for (let i = 0; i < kap; i++) s += hucre(i, 20, i < (eski ? eski.u : n), i === yeniEl ? 'y' : 'a');
      q('ekran').innerHTML = svg(210, s, 'ArrayList içindeki dizi');
    }
    const say = (m) => { q('msg').innerHTML = `${m}<span class="not">size() ${n} · yer ${kap} · bugüne kadar taşınan eleman ${kopya}</span>`; };
    function sifir() { k.dur(); mesgul = false; kap = 4; n = 0; kopya = 0; q('ek').disabled = false; ciz(); say(`${c('new ArrayList<>(4)')}: dört yerlik dizi, içi boş. Ekle, dolduğu anı bekle.`); }
    q('bas').onclick = sifir;
    q('ek').onclick = () => {
      if (mesgul) return;
      if (n < kap) { n++; ciz(null, n - 1); say(n === kap ? 'Eklendi. Dizi tam doldu; sıradaki <code>add</code> ne yapacak?' : 'Boş yer vardı, sona yazıldı. Hiçbir eleman kımıldamadı.'); return; }
      mesgul = true;
      k.bas(async (o) => {
        const eski = kap;
        kap = M.buyu(kap);
        say('Yer yok. Java daha büyük yeni bir dizi açıyor ve hepsini oraya taşıyor.');
        for (let u = 0; u <= eski; u++) { ciz({ kap: eski, u }); await o.bekle(u ? 260 : 700); }
        kopya += eski; n++;
        ciz({ kap: eski, u: eski }); await o.bekle(400);
        ciz(null, n - 1); mesgul = false;
        const bitti = kap >= 19;
        q('ek').disabled = bitti;
        say(`${eski} yer → ${kap} yer (yarısı kadar arttı). Eski dizi çöpe gitti.${bitti ? ' Yer arttıkça taşıma seyrekleşiyor.' : ''}`);
      });
    };
    sifir();
  });

  /* ---------- Bölüm 2: hangi metot? ---------- */
  canli('hangi-metot', 'Hangi metot çalışır? Tipleri sen seç', (kutu) => {
    const q = kur(kutu, HTML.sec + HTML.ekran + HTML.msg + '<div class="dug"><button type="button" class="ana" data-oyna>Çalıştır ▸</button></div>'), k = kosucu(kutu);
    const CAG = ['ses()', 'tur()', 'havla()'], YZ = ['ses() · static tur()', 'ses() · static tur() · havla()', '(kendi metodu yok)'], SY = [6, 78, 150];
    let v = 0, n = 2, m = 0;
    /** d: { derle: bakılan sıra, jvm: bakılan sıra, sec: çalışan, red } */
    function ciz(d = {}) {
      let s = '';
      for (let i = 0; i < 3; i++) {
        s += R(76, SY[i], 208, 50, d.red === i ? 'n' : d.sec === i ? 'y' : d.derle === i || d.jvm === i ? 'a' : '') + Y(180, SY[i] + 20, SINIF[i], 't kalin') + Y(180, SY[i] + 39, YZ[i], 'k');
        if (i) s += `<path class="c" d="M180 ${SY[i]}V${SY[i] - 12}"/><path class="c" d="M180 ${SY[i] - 22}l-7 10h14z"/>`;
      }
      const el = (x, i, u1, u2, k2) => Y(x < 180 ? 4 : 356, SY[i] + 18, u1, 'k ' + (x < 180 ? 'sol' : 'sag')) + Y(x < 180 ? 4 : 356, SY[i] + 34, u2, 'k ' + (x < 180 ? 'sol' : 'sag')) + (x < 180 ? ok(58, SY[i] + 42, 74, SY[i] + 42, k2) : ok(302, SY[i] + 42, 286, SY[i] + 42, k2));
      s += el(0, d.derle ?? v, 'değişken', 'derleyici', 's') + el(360, d.jvm ?? n, 'nesne', 'JVM', 'a');
      q('ekran').innerHTML = svg(206, s, 'Hayvan, Kopek, Yavru kalıtım ağacı');
    }
    const kod = () => `${c(`${SINIF[v]} x = new ${SINIF[n]}();`)} ${c(`x.${CAG[m]};`)}`;
    const bos = () => { k.dur(); ciz(); q('msg').className = 'msg soru'; q('msg').innerHTML = `${kod()}<br><strong>Önce tahmin et:</strong> derlenir mi, hangi sınıfınki çalışır?`; };
    grup(q('sec'), 'Değişkenin tipi (solda)', SINIF, v, (i) => { v = i; bos(); });
    grup(q('sec'), 'Nesnenin gerçek tipi (new ...)', SINIF, n, (i) => { n = i; bos(); });
    grup(q('sec'), 'Çağrı', ['x.ses()', 'x.tur()  static', 'x.havla()'], m, (i) => { m = i; bos(); }, true);
    q('oyna').onclick = () => k.bas(async (o) => {
      const s = M.metot(v, n, CAG[m]), g = q('msg');
      const yaz = (h) => { g.innerHTML = `${kod()}<br>${h}`; };
      g.className = 'msg';
      if (s.hata === 'atama') { ciz({ red: n }); yaz(`<strong>Derlenmez.</strong> ${SINIF[n]}, bir ${SINIF[v]} değildir. Üst tipten alta kendiliğinden inilmez.`); return; }
      for (let i = v; i >= 0; i--) {
        ciz({ derle: i }); yaz(`1. Derleyici: ${DA[i]} ${c(CAG[m])} var mı?`); await o.bekle(1000);
        if (i === s.derleyici) break;
      }
      if (s.hata) { ciz({ derle: v, red: v }); yaz(`<strong>Derlenmez.</strong> Derleyici yalnız değişkenin tipine (${SINIF[v]}) ve üstüne bakar, orada ${c(CAG[m])} yok.${n ? ' Nesnenin aslında ne olduğunu bilmez; cast gerekir.' : ''}`); return; }
      if (m === 1) { ciz({ derle: s.derleyici, sec: s.jvm }); yaz(`Metot <strong>static</strong>: seçim burada bitti, nesneye hiç bakılmadı. Yazılan: <strong>${s.cikti}</strong> (${SINIF[s.jvm]}).`); return; }
      for (let i = n; i >= s.jvm; i--) { ciz({ derle: s.derleyici, jvm: i }); yaz(`2. JVM: nesne bir ${SINIF[n]}. ${DA[i]} ${c(CAG[m])} var mı?`); await o.bekle(1000); }
      ciz({ derle: s.derleyici, jvm: s.jvm, sec: s.jvm });
      yaz(`${DA[s.jvm]}ki çalıştı: <strong>${s.cikti}</strong>. İzin değişkenin tipinden, gövde nesnenin tipinden geldi.`);
    });
    bos();
  });

  /* ---------- Bölüm 3: istisna tırmanıyor ---------- */
  canli('istisna-tirman', 'catch’i sen yerleştir, istisna onu arasın', (kutu) => {
    const q = kur(kutu, HTML.sec + HTML.ekran + HTML.cik + HTML.msg + '<div class="dug"><button type="button" class="ana" data-oyna>Çalıştır ▸</button></div>'), k = kosucu(kutu);
    const AD = ['main', 'm1', 'm2', 'm3'], TIP = ['ArithmeticException', 'Exception', 'NullPointerException'], SY = [146, 102, 58, 14];
    let yer = 1, tip = 0;
    /** d: { top: istisnanın y'si, sil: yığından atılan sayısı, red, sec, simdi } */
    function ciz(d = {}) {
      let s = '';
      AD.forEach((a, i) => {
        const g = 3 - i < (d.sil || 0);
        s += R(4, SY[i], 96, 36, g ? 'd' : d.red === i ? 'n' : d.sec === i ? 'y' : d.simdi === i ? 'a' : '') + Y(52, SY[i] + 23, a + '()', g ? 'k' : 'm kalin');
        if (i === yer) s += R(136, SY[i] + 3, 220, 30, d.sec === i ? 'y' : 's') + Y(246, SY[i] + 22, `catch (${TIP[tip]})`, 'k');
        else if (i === 3) s += Y(136, SY[i] + 23, '5 / 0  →  ArithmeticException', 'k sol');
      });
      s += `<path class="c" d="M0 188H360"/>` + Y(4, 206, d.dustu ? 'yığın bitti: program durdu' : 'yığının dibi', 'k sol');
      if (d.top != null) s += `<circle class="b n" cx="118" cy="${d.top}" r="11"/>` + Y(118, d.top + 5, '!', 't kalin');
      q('ekran').innerHTML = svg(214, s, 'Çağrı yığını: m3 en üstte');
    }
    const bos = () => { k.dur(); ciz(); q('cik').textContent = 'çıktı:'; q('msg').className = 'msg soru'; q('msg').innerHTML = `<strong>Önce tahmin et:</strong> ${c('main → m1 → m2 → m3')}. Kim yakalar, hangi ${c('... sonu')} satırları yazılır?`; };
    grup(q('sec'), 'try–catch hangi metotta?', ['main', 'm1', 'm2', 'hiçbiri'], yer, (i) => { yer = i > 2 ? -1 : i; bos(); });
    grup(q('sec'), 'catch neyi yakalıyor?', TIP, tip, (i) => { tip = i; bos(); });
    q('oyna').onclick = () => k.bas(async (o) => {
      const s = M.istisna(yer, TIP[tip]), g = q('msg'), out = [];
      const yaz = (x) => { out.push(x); q('cik').textContent = 'çıktı: ' + out.join(' · '); };
      q('cik').textContent = 'çıktı:'; g.className = 'msg';
      g.innerHTML = `${c('m3')} sıfıra böldü, istisna nesnesi doğdu. ${c('m3')}’te catch yok.`;
      ciz({ top: SY[3] + 18, red: 3 }); await o.bekle(1300);
      for (let i = 2; i >= 0; i--) {
        const a = SY[i + 1] + 18, b = SY[i] + 18;
        await o.kay(600, (u) => ciz({ top: a + (b - a) * u, sil: 3 - i }));
        if (i === s.yakalayan) break;
        ciz({ top: b, sil: 3 - i, red: i });
        g.innerHTML = i === yer ? `${c(AD[i])}’de catch var ama ${c(TIP[tip])} bekliyor, bu ${c('ArithmeticException')}. <strong>Tip uymadı</strong>, çıkmaya devam.` : `${c(AD[i])}’de catch yok. Kalan satırları atlandı, yığından siliniyor.`;
        await o.bekle(i === yer ? 2200 : 1300);
      }
      if (s.yakalayan < 0) {
        await o.kay(600, (u) => ciz({ top: SY[0] + 18 + 24 * u, sil: 4 }));
        ciz({ sil: 4, dustu: 1 });
        q('cik').textContent = 'çıktı: Exception in thread "main" java.lang.ArithmeticException: / by zero';
        g.innerHTML = 'Yakalayan çıkmadı. Program durdu, hiçbir <code>... sonu</code> satırı yazılmadı.'; return;
      }
      const y = s.yakalayan;
      ciz({ top: SY[y] + 18, sil: 3 - y, sec: y }); yaz(s.out[0]);
      g.innerHTML = `${c(AD[y])} yakaladı${tip === 1 ? ` (${c('ArithmeticException')} de bir ${c('Exception')}’dır)` : ''}. Program buradan normal sürer.`;
      await o.bekle(1500);
      for (let i = y; i >= 0; i--) { ciz({ sil: 3 - i, simdi: i }); yaz(s.out[1 + y - i]); await o.bekle(700); }
      g.innerHTML += y < 2 ? ` Atlananlar: ${AD.slice(y + 1, 3).reverse().map((a) => c(a + ' sonu')).join(', ')}.` : ' Hiçbir metodun sonu atlanmadı, yalnız <code>m3</code> yarıda kaldı.';
    });
    bos();
  });

  /* ---------- Bölüm 3: try / catch / finally yolu ---------- */
  canli('try-yolu', 'Hatayı sen seç, yolu izle', (kutu) => {
    const q = kur(kutu, HTML.sec + '<div class="tk" data-ekran></div>' + HTML.cik + HTML.msg + `<div class="dug" data-tah><span>${c('sonraki')} çalışır mı?</span><button type="button" data-t="1">Evet</button><button type="button" data-t="0">Hayır</button></div>`), k = kosucu(kutu);
    const SATIR = [['try {'], ['  ', 's1'], ['  ', 's2'], ['  ', 's3'], ['} catch (Exception1 ex) {'], ['  ', 'h1'], ['} catch (Exception2 ex) {'], ['  ', 'h2'], ['  ', 'throw ex'], ['} finally {'], ['  ', 'f'], ['}'], ['', 'sonraki']];
    const DUR_ = ['Hata yok', 'Exception1', 'Exception2', 'yakalanmayan'];
    const ACIK = { s1: 'Sıradan satır.', s2: ['Hata çıkmadı.', 'Exception1 atıldı. <code>s3</code> atlanıyor, uygun catch aranıyor.', 'Exception2 atıldı. <code>s3</code> atlanıyor, ilk catch uymaz.', 'Başka bir istisna atıldı. <code>s3</code> atlanıyor, iki catch de uymuyor.'],
      s3: '<code>try</code> sorunsuz bitti, catch’lere girilmez.', h1: 'İlk catch uydu.', h2: 'İkinci catch uydu.', 'throw ex': 'Yeniden atıldı. Ama çıkmadan önce uğranacak bir yer var.', f: '<code>finally</code> her durumda çalışır.', sonraki: 'İstisna kalmadı, metot kaldığı yerden sürdü.' };
    let d = 1;
    function ciz(gec = [], simdi = '', bitti) {
      q('ekran').innerHTML = SATIR.map(([g, s]) => `<div class="${!s ? 'cer' : s === simdi ? 'on' : gec.includes(s) ? 'ok' : bitti || (simdi && s === 's3' && d && gec.includes('s2')) ? 'yok' : ''}">${esc(g)}${s ? `<span>${s};</span>` : ''}${s === 's2' && d ? '<i>  ← hata burada</i>' : ''}</div>`).join('');
    }
    const bos = () => { k.dur(); ciz(); q('cik').textContent = 'çalışanlar:'; q('msg').className = 'msg soru'; q('msg').innerHTML = `<strong>Önce tahmin et:</strong> ${d ? `${c('s2')} satırında ${d === 3 ? 'hiçbir catch’e uymayan bir istisna' : c(DUR_[d])} çıkıyor.` : 'Hiç hata çıkmıyor.'} Hangi satırlar çalışır? Aşağıdan cevap ver, yol yürünsün.`; };
    grup(q('sec'), `${c('s2')} ne yapsın?`, DUR_, d, (i) => { d = i; bos(); });
    q('tah').onclick = (e) => {
      const b = e.target.closest('[data-t]');
      if (!b) return;
      k.bas(async (o) => {
        const y = M.yol(d), gec = [], g = q('msg');
        g.className = 'msg';
        for (const s of y) {
          ciz(gec, s); gec.push(s);
          q('cik').textContent = 'çalışanlar: ' + gec.join(' → ');
          g.innerHTML = s === 's2' ? ACIK.s2[d] : s === 'f' && d > 1 ? 'Çıkmadan önce <code>finally</code>. Her durumda çalışır.' : ACIK[s];
          await o.bekle(s === 's2' || s === 'throw ex' ? 1700 : 1000);
        }
        ciz(gec, '', true);
        const var_ = y.includes('sonraki');
        g.innerHTML = `<strong>${(b.dataset.t === '1') === var_ ? 'Doğru.' : 'Tahmin tutmadı.'}</strong> ${var_ ? `${c('sonraki')} çalıştı, çünkü ${d ? 'istisna yakalanıp bitti' : 'hata hiç çıkmadı'}.` : `${c('sonraki')} çalışmadı: istisna hâlâ ortada, ${c('finally')}’den sonra çağırana gitti.`}`;
      });
    };
    bos();
  }, `.tk { font: 14px/1.75 ui-monospace, Consolas, monospace; white-space: pre; border: 1px solid var(--line); border-radius: 8px; padding: 6px 0; overflow-x: auto; } .tk div { padding: 0 10px; border-left: 3px solid transparent; } .tk .cer { color: var(--muted); } .tk i { font-style: normal; color: var(--no); font-size: 12.5px; }
     .tk .ok { background: var(--accent-soft); border-color: var(--accent-mid); } .tk .on { background: var(--warn-soft); border-color: var(--warn); font-weight: 700; } .tk .yok { color: var(--muted); } .tk .yok span { text-decoration: line-through; } .dug > span { font-size: 15px; }`);

  /* ---------- Bölüm 4: yüzeysel ve derin kopya ---------- */
  canli('kopya-oyun', 'Kopyayı değiştir, asıl ev de değişiyor mu?', (kutu) => {
    const q = kur(kutu, HTML.sec + HTML.ekran + HTML.msg + '<div class="sec"><button type="button" class="kod" data-is="id">h2.id = 2;</button><button type="button" class="kod" data-is="yil">h2.whenBuilt.setYear(2030);</button><button type="button" data-is="bas">Baştan</button></div>'), k = kosucu(kutu);
    let derin = false, id2, yil;               // yil: [h1'in tarihi, h2'nin tarihi]; yüzeyselde ikisi aynı nesne
    function ciz(v = '', u = 1) {
      const ev = (y, ad, id, kid) => R(4, y, 170, 88, '') + Y(89, y + 18, ad + ': House', 't kalin') + Y(14, y + 44, 'id', 'm sol') + R(98, y + 28, 68, 23, kid) + Y(132, y + 44, id, 'm') + Y(14, y + 72, 'whenBuilt', 'm sol') + R(98, y + 56, 68, 23, 's') + Y(132, y + 72, 'adres', 'm');
      const tarih = (y, s, vur) => R(244, y, 112, 48, vur ? 'y' : 'a') + Y(300, y + 19, ': Date', 't kalin') + Y(300, y + 38, 'yıl ' + s, 'm');
      const uc = derin ? 24 + (150 - 24) * u : 24;
      q('ekran').innerHTML = svg(204, ev(4, 'h1', '1', '') + ev(108, 'h2', id2, v === 'id' ? 'y' : '') + ok(166, 72, 240, 48, 's') + ok(166, 176, 240, derin ? uc + 24 : 58, 's')
        + (derin ? tarih(uc, yil[1], v === 'yil') : '') + tarih(24, yil[0], v === 'yil' && !derin) + (derin ? '' : Y(300, 92, 'ikisi aynı nesne', 'k')), `İki ev, ${derin ? 'iki ayrı tarih' : 'tek ortak tarih'}`);
    }
    function bas() {
      k.dur(); id2 = '1'; yil = [2010, 2010];
      q('msg').innerHTML = derin ? `<strong>Derin:</strong> ${c('super.clone()')} sonra ${c('whenBuilt.clone()')}. Tarihin de kopyası çıktı.` : `<strong>Yüzeysel:</strong> yalnız ${c('super.clone()')}. Alanlar olduğu gibi kopyalandı, adres de.`;
      if (derin) k.bas((o) => o.kay(700, (u) => ciz('', u))); else ciz();
    }
    grup(q('sec'), 'h2 nasıl kopyalandı?', ['Yüzeysel', 'Derin'], 0, (i) => { derin = !!i; bas(); });
    kutu.addEventListener('click', (e) => {
      const b = e.target.closest('[data-is]');
      if (!b) return;
      if (b.dataset.is === 'bas') { bas(); return; }
      k.dur();
      if (b.dataset.is === 'id') { id2 = '2'; ciz('id'); q('msg').innerHTML = `${c('h1.id')} hâlâ 1. Sayı kutunun içinde durur, iki kopyada da ayrıdır.`; return; }
      yil = derin ? [yil[0], 2030] : [2030, 2030]; ciz('yil');
      q('msg').innerHTML = derin ? `${c('h1')}’in tarihi <strong>2010</strong> kaldı. Her evin kendi tarihi var.` : `${c('h1')}’in tarihi de <strong>2030</strong> oldu! İki ok aynı tarihe gidiyordu.`;
    });
    bas();
  });

  /* ---------- Bölüm 6: dikey yön ---------- */
  canli('dikey-yon-canli', 'Tutamağı indir: hangisinin değeri artar?', (kutu) => {
    const q = kur(kutu, HTML.ekran + '<div class="ayar"><label>Tutamağın yeri: üst <input type="range" min="0" max="100" value="25" data-p aria-label="Tutamağın üstten uzaklığı, yüzde"> alt</label></div>' + HTML.msg);
    const ciz = () => {
      const p = +q('p').value, y = 34 + p * 1.3;
      q('ekran').innerHTML = svg(210, Y(90, 16, 'ScrollBar', 't kalin') + R(78, 26, 24, 176, '', 3) + `<path class="u" d="M90 30l-6 7h12zM90 198l-6 -7h12z"/>` + R(80, y + 6, 20, 26, 'a', 4) + Y(68, 46, 'min 0', 'k sag') + Y(68, 194, 'max 100', 'k sag') + Y(112, y + 24, String(p), 'm kalin sol')
        + Y(270, 16, 'Slider', 't kalin') + R(265, 30, 10, 168, '', 5) + `<circle class="b a" cx="270" cy="${y + 19}" r="12"/>` + Y(248, 46, 'max 100', 'k sag') + Y(248, 194, 'min 0', 'k sag') + Y(290, y + 24, String(100 - p), 'm kalin sol'), 'Dikey ScrollBar ve dikey Slider yan yana');
      q('msg').innerHTML = `Aynı yerde ScrollBar <strong>${p}</strong>, Slider <strong>${100 - p}</strong>. Aşağı indikçe ScrollBar’ınki artar, Slider’ınki azalır.`;
    };
    q('p').oninput = ciz; ciz();
  });

  /* ---------- Bölüm 7: Fibonacci ağacı ---------- */
  canli('fib-canli', 'fib(n) kaç çağrı yapıyor?', (kutu) => {
    const q = kur(kutu, '<div class="ayar"><label>n <input type="range" min="2" max="6" value="4" data-n aria-label="n"> <output data-no></output></label></div>' + HTML.ekran + HTML.msg + '<div class="dug"><button type="button" class="ana" data-oyna>Çağır ▸</button><button type="button" data-hep>Hepsini göster</button></div>'), k = kosucu(kutu);
    let n = 4, D;
    function yerles() {
      D = M.fib(n); let yap = 0; const top = D.filter((x) => x.k < 2).length, ara = 344 / top;
      const der = (i) => (i < 0 ? 0 : der(D[i].ata) + 1), gor = new Set();
      D.forEach((x, i) => { x.y = 20 + (der(i) - 1) * 40; x.cocuk = D.map((_, j) => j).filter((j) => D[j].ata === i); x.tekrar = gor.has(x.k); gor.add(x.k); });
      const xs = (i) => { const x = D[i]; x.x = x.cocuk.length ? x.cocuk.reduce((t, j) => t + xs(j), 0) / 2 : 8 + ara * (yap++ + .5); return x.x; };
      xs(0);
    }
    function ciz(u) {
      let a = '', b = '';
      D.forEach((x, i) => {
        if (i >= u) return;
        if (x.ata >= 0) a += `<path class="c" d="M${D[x.ata].x} ${D[x.ata].y}L${x.x} ${x.y}"/>`;
        b += `<circle class="b ${i === u - 1 && u < D.length ? 'y' : x.tekrar ? 's' : 'a'}" cx="${x.x}" cy="${x.y}" r="12.5"/>` + Y(x.x, x.y + 5, String(x.k), 'm kalin');
      });
      q('ekran').innerHTML = svg(20 + n * 40, a + b, `fib(${n}) çağrı ağacı`);
      const t = D.slice(0, u).filter((x) => x.tekrar).length;
      q('msg').innerHTML = u ? `Çağrı: <strong>${u}</strong> · bunun <strong>${t}</strong> tanesi daha önce yapılmış bir hesap (sarı).${u === D.length ? `<span class="not">Döngü aynı sonucu ${n} turda bulur. Sayılar: dairedeki 3, fib(3) demek.</span>` : ''}` : `<strong>Önce tahmin et:</strong> fib(${n}) kaç çağrı yapar?`;
      q('msg').className = 'msg' + (u ? '' : ' soru');
    }
    const bas = () => { k.dur(); n = +q('n').value; q('no').textContent = n; yerles(); ciz(0); };
    q('n').oninput = bas;
    q('hep').onclick = () => { k.dur(); ciz(D.length); };
    q('oyna').onclick = () => k.bas(async (o) => { for (let u = 1; u <= D.length; u++) { ciz(u); await o.bekle(n > 4 ? 280 : 500); } });
    bas();
  });

  /* ---------- Bölüm 7: Hanoi ve çağrı yığını ---------- */
  canli('hanoi-canli', 'Diskler ve çağrı yığını birlikte', (kutu) => {
    const q = kur(kutu, '<div class="ayar"><label>Disk <input type="range" min="1" max="5" value="3" data-n aria-label="Disk sayısı"> <output data-no></output></label></div>' + HTML.ekran + '<div class="yigin" data-y></div>' + HTML.msg + '<div class="dug"><button type="button" class="ana" data-oyna></button><button type="button" data-bir>Tek adım</button><button type="button" data-bas>Baştan</button></div>'), k = kosucu(kutu);
    const PX = { A: 62, B: 180, C: 298 };
    let n, O, i, kule, yig, hamle, oynuyor;
    function ciz(uc) {
      let s = `<path class="c" d="M4 132H356"/>`;
      for (const a of 'ABC') { s += `<path class="c" d="M${PX[a]} 34V132"/>` + Y(PX[a], 150, a, 't kalin'); }
      const disk = (d, x, y, k2) => R(x - 14 - d * 7, y, 28 + d * 14, 17, k2, 5) + Y(x, y + 13, String(d), 'k');
      for (const a of 'ABC') kule[a].forEach((d, j) => { s += disk(d, PX[a], 114 - j * 18, 'a'); });
      if (uc) s += disk(uc.d, uc.x, uc.y, 's');
      q('ekran').innerHTML = svg(156, s, 'Üç kule ve diskler');
      q('y').innerHTML = yig.map((f, j) => `<div class="${j === yig.length - 1 ? 'on' : ''}">moveDisks(${f.k}, ${f.a}→${f.b})${j < yig.length - 1 ? ` · ${f.s}. satırda bekliyor` : ''}</div>`).join('');
      q('oyna').textContent = oynuyor ? 'Duraklat' : i >= O.length ? 'Bitti' : 'Oynat ▸';
      q('oyna').disabled = q('bir').disabled = i >= O.length;
    }
    async function adim(o) {
      const e = O[i], g = q('msg');
      if (e.t === 'gir') {
        const f = yig[yig.length - 1];
        if (f) f.s = f.gecti ? 3 : 1;
        yig.push({ k: e.k, a: e.a, b: e.b }); i++; ciz();
        g.innerHTML = e.k > 1 ? `Yeni çağrı: ${e.k} diski ${DEN[e.a]} ${YE[e.b]}. Önce üstteki ${e.k - 1} disk ${YE[e.y]} çekilmeli.` : `Temel durum: tek disk, doğrudan ${YE[e.b]}.`;
      } else if (e.t === 'tasi') {
        const K = kule, d = K[e.a].pop(), x0 = PX[e.a], x1 = PX[e.b], y0 = 114 - kule[e.a].length * 18, y1 = 114 - kule[e.b].length * 18;
        g.innerHTML = `Hamle ${hamle + 1}: disk ${d}, ${e.a} → ${e.b}.`;
        i++; hamle++; yig[yig.length - 1].gecti = true;
        try {
          await o.kay(650, (u) => ciz(u < .3 ? { d, x: x0, y: y0 + (8 - y0) * u / .3 } : u < .7 ? { d, x: x0 + (x1 - x0) * (u - .3) / .4, y: 8 } : { d, x: x1, y: 8 + (y1 - 8) * (u - .7) / .3 }));
        } finally { K[e.b].push(d); }             // yarıda kesilirse de disk yerine otursun
        ciz();
      } else {
        const f = yig.pop(); i++; ciz();
        g.innerHTML = yig.length ? `${c(`moveDisks(${f.k}, ${f.a}→${f.b})`)} bitti, altındaki kaldığı satırdan sürüyor.` : `Yığın boşaldı. ${n} disk, <strong>${hamle}</strong> hamle = 2<sup>${n}</sup> − 1.`;
      }
    }
    function bas() {
      k.dur(); oynuyor = false; n = +q('n').value; q('no').textContent = n; O = M.hanoi(n); i = hamle = 0; yig = [];
      kule = { A: Array.from({ length: n }, (_, j) => n - j), B: [], C: [] };
      q('y').style.setProperty('--boy', n * 31 + 'px'); ciz();
      q('msg').innerHTML = 'Üstte diskler, altta bekleyen çağrılar. En alttaki satır şu an çalışan çağrı.';
    }
    q('n').oninput = q('bas').onclick = bas;
    q('oyna').onclick = () => {
      if (oynuyor) { oynuyor = false; k.dur(); setTimeout(() => ciz(), 60); return; }
      oynuyor = true;
      k.bas(async (o) => { while (i < O.length) { const t = O[i].t; await adim(o); await o.bekle(t === 'gir' ? 900 : 450); } oynuyor = false; ciz(); });
    };
    q('bir').onclick = () => { oynuyor = false; k.dur(); setTimeout(() => k.bas(adim), 60); };
    bas();
  });

  /* ---------- Bölüm 8: joker ---------- */
  canli('joker-dene', 'List<...> l = new ArrayList<...>(); ne serbest?', (kutu) => {
    const q = kur(kutu, HTML.sec + '<div class="jk" data-ekran></div>' + HTML.msg);
    const X = ['Number', '? extends Number', '? super Integer', '?'], T = ['Integer', 'Number', 'Object'];
    const NEDEN = { 'Number': 'Jokersiz: iki taraf <strong>aynı</strong> olmalı. Integer, Number’ın alt sınıfı olsa da listesi değildir.', '? extends Number': '<strong>Okumak</strong> için: içindekiler kesin Number. Ekleyemezsin, çünkü liste aslında Double listesi olabilir.', '? super Integer': '<strong>Yazmak</strong> için: Integer her durumda sığar. Okurken yalnız Object olduğu kesindir.', '?': 'Tip bilinmiyor: yalnız Object olarak okunur, saymak ve yazdırmak için yeter.' };
    let x = 0, y = 0;
    const ciz = () => {
      const s = M.joker(X[x], T[y]);
      q('ekran').innerHTML = [`List&lt;${X[x]}&gt; l = new ArrayList&lt;${T[y]}&gt;();`, 'l.add(5);', 'Number n = l.get(0);'].map((h, i) => { const d = s[i], pas = i && !s[0]; return `<div class="${pas ? 'pas' : d ? 'ev' : 'ha'}"><span>${h}</span><b>${pas ? '–' : d ? 'derlenir' : 'derlenmez'}</b></div>`; }).join('');
      q('msg').innerHTML = NEDEN[X[x]];
    };
    grup(q('sec'), 'Değişkenin tipi: List&lt;…&gt;', X, x, (i) => { x = i; ciz(); }, true);
    grup(q('sec'), 'Gerçek liste: ArrayList&lt;…&gt;', T, y, (i) => { y = i; ciz(); }, true);
    ciz();
  }, `.jk div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 10px; margin-top: 5px; padding: 6px 10px; border: 1px solid var(--line); border-radius: 8px; font: 13px/1.5 ui-monospace, Consolas, monospace; } .jk span { overflow-wrap: anywhere; } .jk b { margin-left: auto; font-family: system-ui, sans-serif; } .jk .ev b { color: var(--ok); } .jk .ha { background: var(--no-soft); border-color: var(--no); } .jk .ha b { color: var(--no); } .jk .pas { color: var(--muted); }`);

  /* ---------- Bölüm 9: yarış durumu ---------- */
  canli('yaris-oyun', 'Sırayı sen belirle: kaç nesne oluşacak?', (kutu) => {
    const q = kur(kutu, HTML.sec + HTML.ekran + HTML.msg + '<div class="dug"><button type="button" class="ana" data-p="0">1. ilerlesin</button><button type="button" class="ana" data-p="1">2. ilerlesin</button><button type="button" data-bas>Baştan</button></div>');
    let kilitli = false, p, ins, say, kilit;
    const ADIM = () => (kilitli ? ['kilidi al', 'instance == null ?', 'instance = new ...', 'return, kilidi bırak'] : ['instance == null ?', 'instance = new ...', 'return instance']);
    function ciz(m) {
      const A = ADIM(), B = kilitli ? 0 : 1, alt = 24 + A.length * 38; let s = '';
      p.forEach((t, i) => {
        const x = 4 + i * 182;
        s += Y(x + 85, 16, `${i + 1}. iş parçacığı`, 't kalin') + A.map((a, j) => {
          const at = j === A.length - 2 && t.bos === false;   // null değildi, new atlanır
          return R(x, 24 + j * 38, 170, 32, at ? 'd' : j < t.n ? 'a' : j === t.n ? 's' : '') + Y(x + 85, 45 + j * 38, at ? 'atlandı' : a + (j === 1 - B && t.bos != null ? (t.bos ? ' evet' : ' hayır') : ''), 'k');
        }).join('') + Y(x + 85, alt + 14, t.al ? `aldığı: ${t.al}. nesne` : ' ', 't');
      });
      s += R(90, alt + 26, 180, 34, say > 1 ? 'n' : say ? 'y' : '') + Y(180, alt + 48, 'instance = ' + (ins ? ins + '. nesne' : 'null'), 'm kalin');
      q('ekran').innerHTML = svg(alt + 64, s, 'İki iş parçacığı ve ortak instance alanı');
      q('msg').innerHTML = m;
      kutu.querySelectorAll('[data-p]').forEach((b) => { b.disabled = p[b.dataset.p].n >= A.length; });
    }
    function bas() { p = [{ n: 0, bos: null }, { n: 0, bos: null }]; ins = say = 0; kilit = -1; ciz(kilitli ? 'Aynı deneyi şimdi <code>synchronized</code> ile yap. İki nesne oluşturabilir misin?' : 'Hedef: iki iş parçacığını öyle sırala ki <strong>iki</strong> nesne oluşsun.'); }
    kutu.addEventListener('click', (e) => {
      const b = e.target.closest('[data-p]');
      if (!b) return;
      const i = +b.dataset.p, t = p[i], a = t.n + (kilitli ? 0 : 1), ad = `${i + 1}. iş parçacığı`; let m;
      if (a === 0) { if (kilit === 1 - i) { ciz(`${ad} <strong>bekliyor</strong>: kilit ötekinde. O işini bitirmeden kontrole bile gelemez.`); return; } kilit = i; m = `${ad} kilidi aldı.`; } else if (a === 1) { t.bos = !ins; m = `${ad} baktı: ${t.bos ? 'boş. Nesneyi oluşturacak, ama daha oluşturmadı.' : 'dolu. Yeni nesneye gerek yok.'}`; if (!t.bos) t.n++; } else if (a === 2) { say++; ins = say; m = say > 1 ? `${ad} yeniden bakmadan oluşturdu. <strong>İki nesne var!</strong> Yarış durumu bu.` : `${ad} nesneyi oluşturdu.`; } else { t.al = ins; if (kilitli) kilit = -1; m = `${ad} ${ins}. nesneyi aldı.`; }
      t.n++;
      if (p.every((x) => x.n >= ADIM().length)) m += say > 1 ? ' Kontrol ile oluşturma arasına öteki girdi.' : kilitli ? ' Kontrol ve oluşturma bölünemediği için hep <strong>tek</strong> nesne çıkar.' : ' Bu sırada tek nesne çıktı. Şans eseri: başka bir sırayla iki olur, dene.';
      ciz(m);
    });
    grup(q('sec'), 'getInstance()', ['korumasız', 'synchronized'], 0, (i) => { kilitli = !!i; bas(); });
    q('bas').onclick = bas; bas();
  });

  /* ---------- Bölüm 11: Bridge, sınıf sayısı ---------- */
  canli('kopru-say', 'Bridge olmazsa kaç sınıf yazarsın?', (kutu) => {
    const q = kur(kutu, '<div class="ayar"><label>Liste türü <input type="range" min="1" max="5" value="2" data-a aria-label="Liste türü sayısı"> <output data-ao></output></label><label>Gösterim <input type="range" min="1" max="5" value="2" data-b aria-label="Gösterim sayısı"> <output data-bo></output></label></div>' + HTML.ekran + HTML.msg);
    const LT = ['Düz', 'Sıralı', 'Süzgeç', 'Grup', 'Sayfalı'], GT = ['Tablo', 'Liste', 'Kart', 'Ağaç', 'Grafik'];
    const ciz = () => {
      const a = +q('a').value, b = +q('b').value; q('ao').textContent = a; q('bo').textContent = b;
      let s = Y(82, 14, 'köprüsüz', 't kalin') + Y(276, 14, 'köprülü', 't kalin') + `<path class="c" stroke-opacity=".4" d="M182 4V158"/>`;
      for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) s += R(4 + j * 34, 24 + i * 26, 31, 22, 's', 3);
      for (let i = 0; i < a; i++) s += R(192, 24 + i * 26, 68, 22, 'a', 3) + Y(226, 39 + i * 26, LT[i], 'k');
      for (let j = 0; j < b; j++) s += R(288, 24 + j * 26, 68, 22, 'y', 3) + Y(322, 39 + j * 26, GT[j], 'k');
      s += ok(260, 35, 286, 35, 'n');
      q('ekran').innerHTML = svg(162, s, 'Sınıf sayılarının karşılaştırması');
      q('msg').innerHTML = `Köprüsüz her çift için bir sınıf: ${a} × ${b} = <strong>${a * b}</strong>. Köprüyle ${a} + ${b} = <strong>${a + b}</strong>.<span class="not">Yeni bir gösterim eklemek: köprüsüz ${a} sınıf daha, köprülü 1 sınıf daha.</span>`;
    };
    q('a').oninput = q('b').oninput = ciz; ciz();
  });

  /* ---------- Bölüm 11: Observer ---------- */
  canli('gozlemci-canli', 'Kaydet, çıkar, haber ver', (kutu) => {
    const q = kur(kutu, HTML.sec + HTML.ekran + HTML.msg + `<div class="dug"><button type="button" class="ana" data-art>setDeger(+1) ▸</button><button type="button" data-bas>Baştan</button></div>`), k = kosucu(kutu);
    const AD = ['dijital', 'analog', 'alarm'], SY = [6, 78, 150];
    let deger, gor, liste, haber;
    function ciz(top, vur = -1) {
      let s = R(4, 30, 140, 140, 'a') + Y(74, 52, 'Konu (saat)', 't kalin') + R(16, 64, 116, 28, 'y') + Y(74, 83, 'deger = ' + deger, 'm') + Y(16, 114, 'liste:', 'k sol') + Y(74, 134, liste.length ? liste.map((i) => AD[i]).slice(0, 2).join(', ') + (liste.length > 2 ? ',' : '') : 'boş', 'k') + Y(74, 152, liste.length > 2 ? AD[liste[2]] : ' ', 'k');
      AD.forEach((a, i) => {
        const kay = liste.includes(i);
        if (kay) s += `<path class="c" stroke-dasharray="4 4" d="M144 100L236 ${SY[i] + 25}"/>`;
        s += R(238, SY[i], 118, 50, vur === i ? 'y' : kay ? '' : 'd') + Y(297, SY[i] + 20, a, kay ? 't kalin' : 'k') + Y(297, SY[i] + 39, 'gördüğü: ' + gor[i], kay ? 'm' : 'k');
      });
      if (top) s += `<circle class="b s" cx="${top[0]}" cy="${top[1]}" r="12"/>` + Y(top[0], top[1] + 5, String(deger), 'm kalin');
      q('ekran').innerHTML = svg(206, s, 'Konu ve üç gözlemci');
    }
    function dugme() {
      q('sec').innerHTML = `<div class="grup"><span>Kayıtlı gözlemciler (dokun: ekle ya da çıkar)</span><div class="sec">${AD.map((a, i) => `<button type="button" data-g="${i}" aria-pressed="${liste.includes(i)}">${a}</button>`).join('')}</div></div>`;
    }
    /** Gösteri yarıda kesilirse kalan haberler hemen ulaşsın. */
    const bitir = () => { k.dur(); haber.forEach((i) => { gor[i] = deger; }); haber = []; };
    function bas() { k.dur(); deger = 0; gor = [0, 0, 0]; liste = [0, 1]; haber = []; dugme(); ciz(); q('msg').innerHTML = 'Alarm kayıtlı değil. Saati ilerletince o ne görecek?'; }
    q('sec').onclick = (e) => {
      const b = e.target.closest('[data-g]');
      if (!b) return;
      bitir();
      const i = +b.dataset.g, v = liste.includes(i);
      liste = v ? liste.filter((x) => x !== i) : [...liste, i];
      dugme(); q('sec').querySelector(`[data-g="${i}"]`).focus({ preventScroll: true }); ciz();
      q('msg').innerHTML = v ? `${c(`cikar(${AD[i]})`)}: konu onu listeden sildi, bundan sonra haber gitmez.` : `${c(`ekle(${AD[i]})`)}: listeye girdi. Geçmiş haberler gelmez, sıradakini bekler.`;
    };
    q('art').onclick = () => {
      bitir(); deger++; haber = [...liste];
      k.bas(async (o) => {
        ciz(); q('msg').innerHTML = liste.length ? 'Değer değişti. Konu listesini gezmeye başladı.' : 'Değer değişti ama liste boş: kimseye haber gitmedi.';
        await o.bekle(500);
        for (const i of liste) {
          q('msg').innerHTML = `${c(`${AD[i]}.update(${deger})`)}`;
          await o.kay(650, (u) => ciz([144 + 92 * u, 100 + (SY[i] + 25 - 100) * u]));
          gor[i] = deger; haber.shift(); ciz(null, i); await o.bekle(350);
        }
        ciz();
        const d = AD.filter((_, i) => !liste.includes(i));
        if (liste.length) q('msg').innerHTML = `Herkese kayıt sırasıyla haber gitti.${d.length ? ` Kayıtsız: ${d.join(', ')}, eski değeri görüyor.` : ''} Konu’nun koduna hiç dokunmadın.`;
      });
    };
    q('bas').onclick = bas; bas();
  });

  L.nypSinama = M;
})(window.L = window.L || {});
