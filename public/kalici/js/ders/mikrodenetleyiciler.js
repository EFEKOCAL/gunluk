/*
 * mikrodenetleyiciler: derse özel animasyonlar. Kullanım: adim.js'in başı, L.adimlar.ekle.
 * Hesaplar H'de durur (sınama: L.adimlar.ic.mk); formüller anlatımdakilerle aynıdır. Çizimler 360 birim enindedir.
 */
(function (L) {
  'use strict';

  const H = {
    /** ADDLW: W + k, SUBLW: k − W (çıkarmada C ve DC terstir: ödünç yoksa 1). */
    bayrak(op, k, W) {
      const cik = op === 'SUBLW', ham = cik ? k - W : k + W, r = ham & 255;
      return { r, ham, Z: +(r === 0), C: +(cik ? k >= W : ham > 255), DC: +(cik ? (k & 15) >= (W & 15) : (k & 15) + (W & 15) > 15) };
    },
    /** Tek basış, ms: titreme ve temiz bırakma. */
    kenar: [[10, 1], [11.5, 0], [13.5, 1], [14.5, 0], [17, 1], [60, 0]],
    seviye(t) { let v = 0; for (const [z, y] of H.kenar) if (t >= z) v = y; return v; },
    /** Bölüm 4'teki kod: 1 gör → bekle → yeniden bak → say → bırakılana kadar bekle. */
    sicrama(bekle) {
      const bak = [], gec = H.kenar.map((k) => k[0]);
      let t = 0, sayac = 0;
      while (t < 80) {
        if (!H.seviye(t)) { t = gec.find((z) => z > t) ?? 80; continue; }
        const gor = t; t += bekle;
        const v = H.seviye(t); bak.push({ gor, t, v });
        if (v) { sayac++; while (H.seviye(t)) t = gec.find((z) => z > t); }
      }
      return { sayac, bak };
    },
    timer(F, P, T) {   // MHz, önölçek, TMR0 → µs
      const tek = 4 * P / F, sure = (256 - T) * tek;
      return { tek, sayim: 256 - T, sure, f: 1e6 / (2 * sure), option: Math.log2(P) - 1 };
    },
    adc(v, vref, n) { return Math.min(Math.floor(v / vref * 2 ** n + 1e-9), 2 ** n - 1); },
    yasla(adc, sag) { const w = sag ? adc : adc << 6; return [w >> 8, w & 255]; },
    pwm(F, P, PR2, CC) {
      const T = (PR2 + 1) * 4 * P / F, D = Math.min(1, CC / (PR2 + 1));
      return { T, f: 1e6 / T, D, acik: D * T, bit: Math.min(10, Math.log2(4 * (PR2 + 1))) };
    },
    tarama(ms) { const tur = 4 * ms; return { tur, hz: 1000 / tur, sabit: 1000 / tur >= 50 }; },
    cerceve(kod, es) {   // es: '', 'çift', 'tek'
      const v = Array.from({ length: 8 }, (_, i) => kod >> i & 1), bir = v.reduce((a, b) => a + b, 0) % 2;
      return [['start', 0], ...v.map((b, i) => ['D' + i, b]), ...(es ? [['eşlik', es === 'çift' ? bir : 1 - bir]] : []), ['stop', 1]];
    },
    spbrg(F, baud) { const n = Math.round(F * 1e6 / (16 * baud) - 1), g = F * 1e6 / (16 * (n + 1)); return { n, g, hata: (g - baud) / baud * 100 }; },
    lcd(satir, sutun) { return (satir - 1) * 0x40 + sutun - 1; },
    /** Yoklama: döngü 2 s, bunun ilk 0,2 s'i kontrol, kalanı Delay. Basış 0,3 s. */
    DONGU: 2, BAK: 0.2, BASIS: 0.3,
    yakala(t) { const n = Math.ceil((t - H.BAK) / H.DONGU + 1e-9), b = Math.max(0, n) * H.DONGU; return b < t + H.BASIS ? Math.max(b, t) : null; },
    SEG: [0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F],
  };

  /* ---------- ortak ---------- */
  const hx = (v) => '0x' + v.toString(16).toUpperCase().padStart(2, '0');
  const ik = (v, n = 8) => v.toString(2).padStart(n, '0').replace(/(?=(....)+$)/g, ' ').trim();
  const sy = (x, h = 2) => (Math.round(x * 10 ** h) / 10 ** h).toLocaleString('tr-TR', { maximumFractionDigits: h });
  const sure = (us) => (us >= 1000 ? sy(us / 1000, 3) + ' ms' : sy(us, 2) + ' µs');
  const frek = (hz) => (hz >= 1000 ? sy(hz / 1000, 2) + ' kHz' : sy(hz, 1) + ' Hz');
  const kay = (id, ad, min, max, v, st = 1) => `<label>${ad}<input type="range" data-k="${id}" min="${min}" max="${max}" step="${st}" value="${v}"><output data-o="${id}"></output></label>`;
  const sec = (id, ad, sec_, v) => `<div class="sec" role="group" aria-label="${ad}"><span class="et">${ad}</span>${sec_.map(([d, y]) => `<button type="button" data-s="${id}" data-d="${d}" aria-pressed="${String(d) === String(v)}">${y}</button>`).join('')}</div>`;
  const yaz = (x, y, t, c = '', b = 13, a = 'middle') => `<text class="${c}" x="${x}" y="${y}" style="font-size:${b}px;text-anchor:${a}">${t}</text>`;
  const cz = (x1, y1, x2, y2, c, k = '') => `<line class="${c}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${k}/>`;
  const dik = (x, y, w, h, c) => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
  /** g: [[x, 0|1], ...]; son x bitiş. */
  const dalga = (g, son, y0, h, c) => { let d = ''; g.forEach(([x, v], i) => { const y = y0 - v * h, x2 = i < g.length - 1 ? g[i + 1][0] : son; d += `${i ? 'L' : 'M'}${x} ${y}L${x2} ${y}`; }); return `<path class="${c}" d="${d}"/>`; };
  const svg = (boy, ic, ad) => `<svg viewBox="0 0 360 ${boy}" role="img" aria-label="${ad}">${ic}</svg>`;
  const CSS = `
    .et { flex: 0 0 auto; align-self: center; font-size: 14px; color: var(--muted); }
    .sec button { padding: 4px 12px; } .son { margin: 8px 0 0; padding: 8px 12px; border-left: 3px solid var(--accent-mid); border-radius: 0 8px 8px 0; background: var(--bg); min-height: 60px; }
    .son.kotu { border-color: var(--warn); background: var(--warn-soft); } .kod { font-family: ui-monospace, Consolas, monospace; font-size: 14.5px; }
    .ip { font-size: 13.5px; color: var(--muted); margin-top: 6px; }
    path, line { fill: none; } .ca { stroke: var(--accent); stroke-width: 2.4; } .cn { stroke: var(--no); stroke-width: 2.4; } .cs { stroke: var(--signal); stroke-width: 2.4; } .cm { stroke: var(--muted); stroke-width: 1.2; } .cl { stroke: var(--line); stroke-width: 1.2; } .cw { stroke: var(--warn); stroke-width: 2; }
    .kes_ { stroke-dasharray: 4 4; } .fa { fill: var(--accent-soft); } .fn { fill: var(--no-soft); } .fw { fill: var(--warn-soft); } .fl { fill: var(--line); } .kg { fill: var(--accent); } .kn { fill: var(--no); } .kw { fill: var(--warn); }
    .ta { fill: var(--accent); font-weight: 600; } .tn { fill: var(--no); font-weight: 600; } .ts { fill: var(--signal); font-weight: 600; } .tm { fill: var(--muted); } .tk { font-weight: 700; }
    input[type=text] { font: inherit; width: 9em; max-width: 100%; padding: 6px 10px; color: var(--ink); background: var(--bg); border: 1px solid var(--line); border-radius: 8px; }`;
  const durgun = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** Ayarlı animasyon: ayar D'de durur, her değişimde ciz(D) çağrılır. ozet: kaydırıcı yanındaki yazılar. */
  function kur(ad, tanim) {
    L.adimlar.ekle(ad, { ad: tanim.ad, css: CSS + (tanim.css || ''), canli(kutu) {
      const D = { ...tanim.bas }, q = (x) => kutu.querySelector(x);
      kutu.innerHTML = `${tanim.ayar || ''}<div class="cizim"></div><div class="son" aria-live="polite"></div>${tanim.ip ? `<p class="ip">${tanim.ip}</p>` : ''}`;
      const a = { D, kutu, q, son: (h, kotu) => { if (a.yazi !== h) q('.son').innerHTML = a.yazi = h; q('.son').classList.toggle('kotu', !!kotu); }, ekran: (h) => { q('.cizim').innerHTML = h; }, ciz };
      function ciz() {
        if (tanim.duzelt) tanim.duzelt(D);
        kutu.querySelectorAll('[data-k]').forEach((i) => { if (+i.value !== D[i.dataset.k]) i.value = D[i.dataset.k]; });
        kutu.querySelectorAll('[data-o]').forEach((o) => { const f = tanim.ozet && tanim.ozet[o.dataset.o]; o.textContent = f ? f(D) : D[o.dataset.o]; });
        kutu.querySelectorAll('[data-s]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.d === String(D[b.dataset.s]))));
        tanim.ciz(D, a);
      }
      kutu.addEventListener('input', (e) => { const i = e.target; if (i.dataset.k) D[i.dataset.k] = +i.value; else if (i.dataset.m) D[i.dataset.m] = i.value; else return; if (a.dur) a.dur(); ciz(); });
      kutu.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.s) D[b.dataset.s] = isNaN(b.dataset.d) || b.dataset.d === '' ? b.dataset.d : +b.dataset.d;
        else if (b.dataset.h) Object.assign(D, tanim.hazir[b.dataset.h]);
        else { if (tanim.bas_) tanim.bas_(b, D, a); return; }
        if (a.dur) a.dur();
        ciz();
      });
      /** ms süren hareket; her karede kare(0…1). Sayfadan kalkınca durur, hareket azaltılmışsa sona atlar. */
      a.oyna = (ms, kare, bitti) => {
        if (a.dur) a.dur();
        let id = 0, ilk;
        a.dur = () => { cancelAnimationFrame(id); a.dur = null; };
        if (durgun()) { a.dur = null; kare(1); if (bitti) bitti(); return; }
        const adim = (z) => { if (!kutu.isConnected) { a.dur = null; return; } ilk ??= z; const p = Math.min(1, (z - ilk) / ms); kare(p); if (p < 1) id = requestAnimationFrame(adim); else { a.dur = null; if (bitti) bitti(); } };
        id = requestAnimationFrame(adim);
      };
      ciz();
    } });
  }

  /* ---------- Bölüm 2: ADDLW / SUBLW bayrakları ---------- */
  kur('mk-bayrak', {
    ad: 'Kaydır: Z, C ve DC ne zaman 1 olur?',
    bas: { op: 'SUBLW', k: 20, W: 23 },
    ayar: sec('op', 'Komut', [['ADDLW', 'ADDLW k'], ['SUBLW', 'SUBLW k']], 'SUBLW') + `<div class="ayar">${kay('W', 'W', 0, 255, 23)}${kay('k', 'k', 0, 255, 20)}</div>`,
    ciz(D, a) {
      const b = H.bayrak(D.op, D.k, D.W), c = D.op === 'SUBLW', s = [[c ? 'k' : 'W', c ? D.k : D.W], [c ? '− W' : '+ k', c ? D.W : D.k], ['yeni W', b.r]];
      let t = '';
      s.forEach(([ad, v], j) => {
        const y = 8 + j * 34 + (j === 2 ? 8 : 0);
        t += yaz(58, y + 19, ad, 'tk', 13, 'end') + yaz(350, y + 19, v, j === 2 ? 'ta' : 'tm', 14, 'end');
        for (let i = 0; i < 8; i++) t += dik(68 + i * 29 + (i > 3 ? 6 : 0), y, 29, 27, 'hu' + (j === 2 ? ' dolu' : '')) + yaz(82.5 + i * 29 + (i > 3 ? 6 : 0), y + 19, v >> (7 - i) & 1, j === 2 ? 'tk' : '', 15);
      });
      t += cz(12, 79, 350, 79, 'cm');
      const od = (v) => (c ? (v ? 'ödünç yok' : 'ödünç var') : v ? 'elde var' : 'elde yok');
      [['Z', b.Z, b.Z ? 'sonuç 0' : 'sonuç 0 değil'], ['DC', b.DC, 'alt 4 bit: ' + od(b.DC)], ['C', b.C, od(b.C)]].forEach(([ad, v, n], i) => { const x = [6, 103, 256][i], w = [93, 149, 98][i]; t += `<rect class="hu ${v ? 'dolu' : ''}" x="${x}" y="124" width="${w}" height="54" rx="8"/>` + yaz(x + w / 2, 145, `${ad} = ${v}`, 'tk', 16) + yaz(x + w / 2, 166, n, 'tm', 12); });
      a.ekran(svg(184, t, `${D.op} sonucu ${b.r}, Z ${b.Z}, DC ${b.DC}, C ${b.C}`));
      a.son(c ? `${D.k} − ${D.W} = ${String(D.k - D.W).replace('-', '−')} → ` + (b.Z ? '<strong>eşit</strong>: Z = 1, C = 1.' : b.C ? '<strong>k büyük</strong>: Z = 0, C = 1.' : '<strong>k küçük</strong>: ödünç alındı, C = 0.') : `${D.W} + ${D.k} = ${b.ham}` + (b.C ? `. 255’i aştı: W’de ${b.r} kaldı, C = 1.` : '. 8 bite sığdı: C = 0.'));
    },
    ip: 'SUBLW’de k’yi W’nin bir altına, eşitine ve bir üstüne getir: karşılaştırma tablosunun üç satırını görürsün.',
  });

  /* ---------- Bölüm 4: TRIS ve PORT ---------- */
  kur('mk-port', {
    ad: 'Bitlere bas: TRISB ve PORTB, LED’lere ne yapar?',
    bas: { T: 0xF0, P: 0x55 },
    hazir: { a: { T: 0xF0 }, b: { T: 0xAA }, c: { T: 0x00, P: 0x55 } },
    ayar: '<div class="sec"><span class="et">Dene</span><button type="button" data-h="a">Örnek 1</button><button type="button" data-h="b">Örnek 2</button><button type="button" data-h="c">Örnek 3</button></div>',
    css: `.b8 { display: grid; grid-template-columns: repeat(8, 1fr); gap: 4px; max-width: 460px; margin: 0 auto 8px; text-align: center; font-size: 13px; }
      .b8 button { padding: 0; min-height: 42px; border-radius: 8px; font-size: 17px; font-weight: 600; } .b8 .gi { background: var(--warn-soft); border-color: var(--warn); } .b8 .bi { background: var(--accent-soft); border-color: var(--accent); }
      .b8 i { justify-self: center; width: 26px; height: 26px; border-radius: 50%; border: 2px solid var(--muted); } .b8 i.y { background: var(--no); border-color: var(--no); } .b8 i.k { border-style: dashed; opacity: .5; } .b8 .ad { grid-column: 1 / -1; text-align: left; color: var(--muted); }`,
    ciz(D, a) {
      const n = [7, 6, 5, 4, 3, 2, 1, 0], b = (x, v) => v >> x & 1, od = a.kutu.getRootNode().activeElement, son = od && od.dataset.b;
      a.ekran(`<div class="b8">${n.map((x) => `<span>RB${x}</span>`).join('')}
        <span class="ad">TRISB: 1 giriş, 0 çıkış</span>${n.map((x) => `<button type="button" data-b="T${x}" class="${b(x, D.T) ? 'gi' : ''}" aria-label="TRISB ${x}. bit">${b(x, D.T)}</button>`).join('')}
        <span class="ad">PORTB: yazdığın değer</span>${n.map((x) => `<button type="button" data-b="P${x}" class="${b(x, D.P) ? 'bi' : ''}" aria-label="PORTB ${x}. bit">${b(x, D.P)}</button>`).join('')}
        <span class="ad">LED’ler (kesik çizgi: bacak giriş, sen süremezsin)</span>${n.map((x) => `<i class="${b(x, D.T) ? 'k' : b(x, D.P) ? 'y' : ''}"></i>`).join('')}</div>`);
      if (son) a.q(`[data-b="${son}"]`).focus({ preventScroll: true });
      const bos = D.P & D.T, yan = D.P & ~D.T & 255;
      a.son(`<span class="kod">TRISB = ${hx(D.T)};&nbsp; PORTB = ${hx(D.P)};</span><br>` + (bos ? `${n.filter((x) => b(x, bos)).map((x) => 'RB' + x).join(', ')} için 1 yazdın ama bacak giriş: LED’e ulaşmadı.` : yan ? `Yanan LED: ${n.filter((x) => b(x, yan)).map((x) => 'RB' + x).join(', ')}.` : 'Hiçbir LED yanmıyor.'));
    },
    bas_(btn, D, a) { const [k, x] = btn.dataset.b; D[k] ^= 1 << +x; a.ciz(); },
  });

  kur('mk-sicrama', {
    ad: 'Kaç ms beklemek yeter?',
    bas: { ms: 0 },
    ayar: kay('ms', 'Delay_ms', 0, 25, 0),
    ozet: { ms: (D) => D.ms + ' ms' },
    ciz(D, a) {
      const X = (t) => 34 + (t - 8) * 11.8, s = H.sicrama(D.ms), g = [[X(8), 0], ...H.kenar.filter((k) => k[0] < 35).map(([t, v]) => [X(t), v])];
      let t = yaz(28, 50, 'RD0', 'tk', 13, 'end') + dalga(g, 354, 66, 36, 'ca') + yaz(X(10), 84, '10 ms', 'tm', 12) + yaz(X(17), 84, '17 ms', 'tm', 12) + yaz(354, 84, 'zaman →', 'tm', 12, 'end');
      s.bak.forEach((b, i) => { const y = 100 + i * 25, w = Math.max(3, X(b.t) - X(b.gor)); t += dik(X(b.gor), y, w, 14, b.v ? 'kg' : 'kw') + cz(X(b.t), 24, X(b.t), y + 14, b.v ? 'cs' : 'cw', 'stroke-dasharray="3 3"') + yaz(X(b.t) + 5, y + 12, b.v ? '1 → sayac++' : '0 → sayma', b.v ? 'ts' : 'tm', 12, 'start'); });
      a.ekran(svg(176, t, `Bekleme ${D.ms} ms, sayaç ${s.sayac}`));
      a.son(`Tek basış, <strong>sayac = ${s.sayac}</strong>. ` + (s.sayac > 1 ? 'Titreme bitmeden bakıldı, aynı basış yeniden sayıldı.' : D.ms < 7 ? 'Bu basışta tuttu ama şans: bakış titremenin 0 anlarına denk geldi.' : 'Bakış titreme bittikten sonra. Bu bekleme her zaman güvenli.'), s.sayac > 1);
    },
    ip: 'Örnek buton 7 ms titriyor. Gerçek butonun süresi bilinmez, bu yüzden 10–20 ms seçilir.',
  });

  /* ---------- Bölüm 5: yoklama ile kesme ---------- */
  const SON = 10;
  kur('mk-kesme', {
    ad: 'Kısa basışı kim yakalar: yoklama mı, kesme mi?',
    bas: { t: 0, bas: [] },
    ayar: '<div class="sec"><button type="button" class="ana" data-e="bas">Başlat</button><button type="button" data-e="tus" disabled>RB0’a bas</button></div>',
    ciz(D, a) {
      const X = (t) => 62 + t * 29, y = [44, 96, 148];
      let t = yaz(56, y[0] - 6, 'RB0', 'tk', 13, 'end') + yaz(56, y[1] - 6, 'Yoklama', 'tk', 13, 'end') + yaz(56, y[2] - 6, 'Kesme', 'tk', 13, 'end');
      for (let d = 0; d < SON; d += H.DONGU) t += dik(X(d), y[1] - 22, H.BAK * 29, 26, 'kg') + dik(X(d + H.BAK), y[1] - 22, (H.DONGU - H.BAK) * 29, 26, 'fl') + yaz(X(d + 1.1), y[1] - 5, 'Delay', 'tm', 12);
      t += dik(X(0), y[2] - 22, SON * 29, 26, 'fl') + yaz(X(SON / 2), y[2] - 5, 'ana program sürüyor', 'tm', 12);
      const g = [[X(0), 0]]; D.bas.forEach((b) => { g.push([X(b), 1]); if (D.t > b + H.BASIS) g.push([X(b + H.BASIS), 0]); });
      t += dalga(g, X(Math.max(D.t, .01)), y[0], 22, 'ca');
      let yak = 0, n = 0;   // basış bitmeden yoklamanın sonucu yazılmaz
      D.bas.forEach((b) => {
        const z = H.yakala(b), belli = D.t > b + H.BASIS;
        if (belli) { n++; if (z != null) yak++; }
        t += cz(X(b), y[0], X(b), y[2] + 4, 'cm', 'stroke-dasharray="2 4"') + yaz(X(b + .15), y[1] + 21, !belli ? '' : z != null ? '✓' : '✗', z != null ? 'ta' : 'tn', 16) + dik(X(b), y[2] - 22, 9, 26, 'kw') + yaz(X(b + .15), y[2] + 21, '✓', 'ta', 16);
      });
      t += cz(X(D.t), 14, X(D.t), 156, 'cn') + yaz(X(0), 184, 'ince dilim: if (PORTB.F0) satırı', 'tm', 12, 'start');
      a.ekran(svg(190, t, 'RB0 basışları, yoklama ve kesme zaman çizgisi'));
      a.son(!n ? 'Döngü 2 sn sürüyor, butona yalnız başındaki kısa dilimde bakıyor. Kesmede bakmaya gerek yok, donanım haber veriyor. Başlat, sonra istediğin anda butona bas.' : `${n} basış: yoklama <strong>${yak}</strong>, kesme <strong>${n}</strong> tanesini gördü. ` + (yak < n ? 'Kaçanlar <code>Delay_ms</code> sürerken geldi.' : 'Hepsi tam kontrol anına denk geldi. Bir daha dene.'), yak < n);
    },
    bas_(btn, D, a) {
      const e = btn.dataset.e, tus = a.q('[data-e=tus]');
      if (e === 'tus') { const s = D.bas[D.bas.length - 1]; if (D.t < SON - .4 && (s == null || D.t > s + .6)) { D.bas.push(D.t); a.ciz(); } return; }
      D.bas = durgun() ? [0.9, 4.1, 6.7] : []; tus.disabled = durgun(); btn.textContent = 'Baştan';
      a.oyna(SON * 1000, (p) => { D.t = p * SON; a.ciz(); }, () => { tus.disabled = true; });
    },
    ip: 'Dilimler büyütülmüş: gerçekte kontrol mikrosaniyeler sürer, kaçırma ihtimali daha da yüksektir.',
  });

  /* ---------- Bölüm 6: Timer0 ---------- */
  kur('mk-timer', {
    ad: 'Timer0’ı ayarla: süre ve frekans nasıl değişiyor?',
    bas: { F: 4, P: 2, T: 6, p: 0 },
    hazir: { a: { F: 4, P: 4, T: 6 }, b: { F: 8, P: 8, T: 6 }, c: { F: 8, P: 4, T: 6 } },
    ayar: sec('F', 'Fosc (MHz)', [[4, 4], [8, 8], [16, 16], [20, 20]], 4) + sec('P', 'Önölçek', [2, 4, 8, 16, 32, 64, 128, 256].map((x) => [x, '1:' + x]), 2) + kay('T', 'TMR0', 0, 255, 6)
      + '<div class="sec"><button type="button" class="ana" data-e="oyna">Ağır çekim oynat</button><button type="button" data-h="a">Örnek 1</button><button type="button" data-h="b">Deney 5 A</button><button type="button" data-h="c">Deney 5 B</button></div>',
    ciz(D, a) {
      const h = H.timer(D.F, D.P, D.T), X0 = 48, w = 75, Y = (v) => 108 - v * .32;
      let t = yaz(42, Y(256) + 4, '256', 'tm', 12, 'end') + yaz(42, Y(D.T) + 4, D.T, 'tn', 13, 'end') + cz(X0, Y(256), 352, Y(256), 'cm', 'stroke-dasharray="4 4"') + cz(X0, 108, 352, 108, 'cm');
      for (let i = 0; i < 4; i++) t += cz(X0 + i * w, Y(D.T), X0 + (i + 1) * w, Y(256), 'ca') + cz(X0 + (i + 1) * w, Y(256), X0 + (i + 1) * w, Y(D.T), 'cn', 'stroke-dasharray="3 3"');
      t += yaz(42, 146, 'RB0', 'tk', 13, 'end') + dalga([0, 1, 2, 3].map((i) => [X0 + i * w, i % 2]), X0 + 4 * w, 152, 24, 'cs');
      t += cz(X0, 168, X0 + w, 168, 'cw') + yaz(X0 + w / 2, 184, sure(h.sure), 'tk', 12.5) + yaz(X0 + 2.6 * w, 184, `tam periyot ${sure(2 * h.sure)}`, 'tm', 12.5);
      if (D.p) { const n = Math.min(3, Math.floor(D.p * 4)), k = D.p * 4 - n, v = Math.min(255, D.T + Math.floor(k * h.sayim)), x = X0 + D.p * 4 * w; t += cz(x, 14, x, 156, 'cn') + `<circle cx="${x}" cy="${Y(D.T + k * h.sayim)}" r="4.5" class="hu on"/>` + yaz(Math.min(x + 6, 300), 12, `TMR0 = ${v}`, 'tn', 13, x > 290 ? 'end' : 'start'); }
      a.ekran(svg(190, t, `Taşma süresi ${sure(h.sure)}, frekans ${frek(h.f)}`));
      a.son(`<span class="kod">OPTION_REG = ${h.option}; TMR0 = ${D.T};</span><br>Bir sayım 4 × ${D.P} / ${D.F} = ${sy(h.tek, 3)} µs. Taşmaya ${h.sayim} sayım → <strong>${sure(h.sure)}</strong>. Kare dalga: <strong>${frek(h.f)}</strong>.`);
    },
    bas_(b, D, a) { a.oyna(8000, (p) => { D.p = p; a.ciz(); }, () => { D.p = 0; a.ciz(); }); },
    duzelt(D) { D.T = Math.min(255, D.T); },
    ip: 'Dene: 4 MHz’te 1 ms’yi 1:8 ile de elde et. TMR0 kaç olmalı? (Süreler ölçekli değil, yazıya bak.)',
  });

  /* ---------- Bölüm 7: ADC ---------- */
  kur('mk-adc', {
    ad: 'Gerilimi kaydır: ADC hangi sayıyı verir?',
    bas: { v: 3.25, R: 5, n: 10, sag: 0 },
    hazir: { a: { v: 3.25, R: 5, n: 10 }, b: { v: 2.76, R: 5, n: 10, sag: 0 } },
    ayar: kay('v', 'Vin', 0, 5, 3.25, .01) + sec('n', 'Bit', [[3, '3 (yalnız örnek)'], [10, '10 (PIC)']], 10) + sec('R', 'Vref', [[5, '5 V'], [2.5, '2,5 V']], 5) + sec('sag', 'ADFM', [[0, '0 sola'], [1, '1 sağa']], 0)
      + '<div class="sec"><button type="button" data-h="a">Hocanın örneği</button><button type="button" data-h="b">Deney 6 eşiği</button></div>',
    ozet: { v: (D) => sy(D.v) + ' V' },
    ciz(D, a) {
      const adc = H.adc(D.v, D.R, D.n), N = 2 ** D.n, lsb = D.R / N, x = (v) => 14 + v / 5 * 332, dol = D.v > D.R;
      let t = yaz(14, 14, '0 V', 'tm', 12, 'start') + yaz(346, 14, '5 V', 'tm', 12, 'end') + dik(14, 22, 332, 22, 'fl');
      if (D.n === 3) for (let i = 0; i < 8; i++) t += `<rect class="hu ${i === adc ? 'dolu' : ''}" x="${x(i * lsb)}" y="22" width="${lsb / 5 * 332}" height="22"/>` + (D.R === 5 || i === adc ? yaz(x((i + .5) * lsb), 37, i.toString(2).padStart(3, '0'), i === adc ? 'ta' : 'tm', D.R === 5 ? 13 : 11.5) : '');
      else t += dik(14, 22, x(Math.min(D.v, D.R)) - 14, 22, 'fa') + (D.R < 5 ? cz(x(D.R), 18, x(D.R), 48, 'cw') + yaz(x(D.R), 14, 'Vref', 'tm', 12) : '');
      t += cz(x(D.v), 16, x(D.v), 50, 'cn') + yaz(Math.max(34, Math.min(326, x(D.v))), 64, sy(D.v) + ' V', 'tn', 13);
      if (D.n === 10) {
        const by = H.yasla(adc, D.sag), w = D.sag ? adc : adc << 6;
        ['ADRESH', 'ADRESL'].forEach((ad, j) => {
          t += yaz(92 + j * 176, 90, `${ad} = ${hx(by[j])}`, 'tk', 13);
          for (let i = 0; i < 8; i++) { const b = 15 - 8 * j - i, s = D.sag ? b : b - 6, var_ = s >= 0 && s < 10; t += `<rect class="hu ${var_ ? 'dolu' : ''}" x="${6 + j * 176 + i * 21.5}" y="98" width="21.5" height="26" ${var_ ? '' : 'opacity=".45"'}/>` + yaz(16.8 + j * 176 + i * 21.5, 116, w >> b & 1, var_ ? 'tk' : 'tm', 14); }
        });
      }
      a.ekran(svg(D.n === 10 ? 130 : 72, t, `${D.v} volt, ADC ${adc}`));
      const ust = H.yasla(adc, 0)[0];
      a.son(`Basamak = ${sy(D.R)} / ${N} = ${sy(lsb * 1000, 2)} mV. ADC = <strong>${adc}</strong> = ${ik(adc, D.n)}<sub>2</sub>` + (dol ? '<br>Vin, Vref’i aştı: ADC en büyük değerde takılı kaldı.' : D.n === 10 && D.R === 5 && !D.sag ? `<br>Deney 6 A: ADRESH = ${ust} ${ust > 140 ? '> 140, LED’ler <strong>yanar</strong>' : '≤ 140, LED’ler <strong>sönük</strong>'}.` : ''), dol);
    },
    ip: 'Vref’i 2,5 V yap: basamak yarıya iner, ama 2,5 V üstü artık ölçülemez.',
  });

  /* ---------- Bölüm 8: tarama ---------- */
  const HANE = [[0, 4], [1, 3], [2, 2], [3, 1]];   // RAx, rakam (sağdan sola: 1234)
  function rakam(x, y, kod, op = 1) {
    const s = { a: [4, 0, 26, 0], b: [30, 4, 30, 24], c: [30, 32, 30, 52], d: [4, 56, 26, 56], e: [0, 32, 0, 52], f: [0, 4, 0, 24], g: [4, 28, 26, 28] };
    return Object.values(s).map(([a, b, c, d], i) => `<line x1="${x + a}" y1="${y + b}" x2="${x + c}" y2="${y + d}" class="${kod >> i & 1 ? 'syan' : 'sson'}" ${kod >> i & 1 ? `opacity="${op}"` : ''}/>`).join('');
  }
  kur('mk-tarama', {
    ad: 'Taramayı ağır çekimde izle: 1234',
    bas: { ms: 5, kapat: 1, i: 0, oyn: 0 },
    css: '.syan, .sson { stroke-width: 6; stroke-linecap: round; } .syan { stroke: var(--no); } .sson { stroke: var(--line); }',
    ayar: kay('ms', 'Hane süresi', 1, 50, 5) + sec('kapat', 'Kod yazmadan önce haneyi', [[1, 'kapat'], [0, 'açık bırak']], 1) + '<div class="sec"><button type="button" class="ana" data-e="oyna">Oynat</button><button type="button" data-e="adim">Bir adım</button></div>',
    ozet: { ms: (D) => D.ms + ' ms' },
    ciz(D, a) {
      const h = H.tarama(D.ms), [ra, r] = HANE[D.i];
      let t = yaz(6, 14, 'O anda yanan', 'tm', 12.5, 'start') + yaz(190, 14, 'Gözün gördüğü', 'tm', 12.5, 'start');
      for (let s = 0; s < 4; s++) {
        const k = 3 - s, x = 8 + s * 42, x2 = 192 + s * 42;
        t += rakam(x, 26, k === ra ? H.SEG[r] : 0) + yaz(x + 15, 102, 'RA' + k, k === ra ? 'tn' : 'tm', 12);
        const sonraki = HANE[(k + 1) % 4][1];
        t += (D.kapat ? '' : rakam(x2, 26, H.SEG[sonraki], .28)) + rakam(x2, 26, H.SEG[HANE[k][1]], h.sabit ? 1 : .45).replace(/<line[^>]*sson[^>]*>/g, D.kapat ? '$&' : '');
      }
      t += cz(180, 18, 180, 104, 'cl') + yaz(276, 102, h.sabit ? 'sabit' : 'titrer', h.sabit ? 'ts' : 'tn', 13);
      a.ekran(svg(110, t, 'Dört haneli gösterge taraması'));
      a.son(`<span class="kod">PORTD = ${hx(H.SEG[r])};&nbsp; PORTA = ${hx(1 << ra)};</span><br>Tur 4 × ${D.ms} = ${h.tur} ms → saniyede <strong>${sy(h.hz, 1)}</strong> tur. ` + (h.sabit ? '50’nin altına inmedi, göz sabit görür.' : '50’nin altında: gösterge <strong>titrer</strong>.') + (D.kapat ? '' : ' Soluk parçalar <strong>gölge</strong>: yeni kod bir an eski hanede göründü.'), !h.sabit || !D.kapat);
    },
    bas_(b, D, a) {
      if (b.dataset.e === 'adim') { if (a.dur) a.dur(); D.i = (D.i + 1) % 4; a.ciz(); return; }
      let s = -1; const bas = D.i;
      a.oyna(8000, (p) => { const k = Math.min(15, Math.floor(p * 16)); if (k !== s) { s = k; D.i = (bas + k) % 4; a.ciz(); } });
    },
    ip: 'Solda hareket hep yavaşlatılmıştır (hane başına yarım saniye); kaydırıcı gerçek süreyi değiştirir, etkisi sağda.',
  });

  /* ---------- Bölüm 9: LCD konumu ---------- */
  kur('mk-lcd', {
    ad: 'Lcd_Out nereye yazar?',
    bas: { sat: 1, sut: 5, m: 'LCD' },
    hazir: { a: { sat: 1, sut: 5, m: 'LCD' }, b: { sat: 2, sut: 1, m: 'Bu kadar basit' }, c: { sat: 1, sut: 12, m: 'Merhaba' } },
    ayar: '<div class="sec"><span class="et">Dene</span><button type="button" data-h="a">"LCD"</button><button type="button" data-h="b">"Bu kadar basit"</button><button type="button" data-h="c">Taşan yazı</button></div><label>Metin <input type="text" data-m="m" maxlength="16"></label>' + sec('sat', 'Satır', [[1, 1], [2, 2]], 1) + kay('sut', 'Sütun', 1, 16, 5),
    ciz(D, a) {
      const i = a.q('[data-m]'); if (i.value !== D.m) i.value = D.m;
      const ad = H.lcd(D.sat, D.sut), h = [...D.m], esc = L.adimlar.ic.esc; let t = '';
      for (let r = 1; r <= 2; r++) for (let c = 1; c <= 16; c++) { const k = r === D.sat ? h[c - D.sut] : ''; t += `<rect class="hu ${k ? 'dolu' : ''}" x="${4 + (c - 1) * 22}" y="${22 + (r - 1) * 32}" width="22" height="30"/>` + (k ? yaz(15 + (c - 1) * 22, 43 + (r - 1) * 32, esc(k), 'tk', 16) : ''); }
      [1, 5, 10, 16].forEach((c) => { t += yaz(15 + (c - 1) * 22, 15, c, 'tm', 12); });
      t += yaz(4, 108, 'DDRAM: satır başına 40 yer, ekranda ilk 16’sı', 'tm', 12, 'start');
      for (let r = 1; r <= 2; r++) for (let c = 1; c <= 40; c++) { const k = r === D.sat && h[c - D.sut]; t += `<rect class="${k ? (c > 16 ? 'kn' : 'kg') : c <= 16 ? 'fl' : 'bos'}" x="${4 + (c - 1) * 8.8}" y="${114 + (r - 1) * 16}" width="7.6" height="13" stroke="var(--line)"/>`; }
      a.ekran(svg(148, t, `Satır ${D.sat}, sütun ${D.sut}`));
      const tas = Math.max(0, D.sut + h.length - 17);
      a.son(`<span class="kod">Lcd_Out(${D.sat}, ${D.sut}, "${esc(D.m)}");</span><br>İlk harfin adresi ${hx(ad)}, konum komutu 0x80 + ${hx(ad)} = <strong>${hx(0x80 + ad)}</strong>.` + (tas ? ` Son ${tas} harf ekrana sığmadı: DDRAM’e yazıldı ama görünmüyor.` : ''), tas);
    },
    css: '.bos { fill: none; }',
  });

  /* ---------- Bölüm 10: PWM ---------- */
  kur('mk-pwm', {
    ad: 'PR2 ve CCPR1L’yi kaydır: frekans, doluluk, parlaklık',
    bas: { F: 4, P: 1, PR2: 99, CC: 50 },
    hazir: { a: { F: 4, P: 1, PR2: 99, CC: 50 }, b: { F: 8, P: 4, PR2: 99, CC: 30 }, c: { F: 4, P: 4, PR2: 249, CC: 125 } },
    ayar: sec('F', 'Fosc (MHz)', [[4, 4], [8, 8], [20, 20]], 4) + sec('P', 'Önölçek', [[1, 1], [4, 4], [16, 16]], 1) + `<div class="ayar">${kay('PR2', 'PR2', 9, 255, 99)}${kay('CC', 'CCPR1L', 0, 255, 50)}</div>`
      + '<div class="sec"><button type="button" data-h="a">10 kHz, %50</button><button type="button" data-h="b">5 kHz, %30 (soru 1)</button><button type="button" data-h="c">1 kHz, %50</button></div>',
    ciz(D, a) {
      const h = H.pwm(D.F, D.P, D.PR2, D.CC), pen = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].find((x) => x >= 2 * h.T), X = (z) => 34 + z / pen * 222, g = [];
      for (let z = 0; z < pen - 1e-9; z += h.T) { if (h.D > 0) g.push([X(z), 1]); if (h.D < 1) g.push([X(Math.min(pen, z + h.acik)), 0]); }
      let t = yaz(28, 40, '5 V', 'tm', 12, 'end') + yaz(28, 104, '0 V', 'tm', 12, 'end') + dalga(g, 256, 100, 64, 'ca') + cz(34, 100 - 64 * h.D, 256, 100 - 64 * h.D, 'cn', 'stroke-dasharray="5 4"');
      t += yaz(145, 22, `ortalama ${sy(5 * h.D)} V`, 'tn', 13) + yaz(34, 122, '0', 'tm', 12) + yaz(256, 122, sure(pen), 'tm', 12, 'end');
      t += `<circle cx="308" cy="64" r="28" class="hu"/><circle cx="308" cy="64" r="26" style="fill:var(--warn)" opacity="${h.D.toFixed(3)}"/>` + yaz(308, 122, 'LED', 'tm', 12);
      a.ekran(svg(128, t, `Frekans ${frek(h.f)}, doluluk yüzde ${sy(h.D * 100, 0)}`));
      const t2 = 4 + { 1: 0, 4: 1, 16: 2 }[D.P], tas = D.CC > D.PR2 + 1;
      a.son(`<span class="kod">PR2 = ${D.PR2}; CCPR1L = ${hx(D.CC)}; T2CON = ${hx(t2)};</span><br>Periyot (${D.PR2} + 1) × 4 × ${sy(1 / D.F, 3)} × ${D.P} = ${sure(h.T)} → <strong>${frek(h.f)}</strong>. Doluluk ${D.CC} / ${D.PR2 + 1} = <strong>%${sy(h.D * 100, 1)}</strong>. Çözünürlük ${sy(h.bit)} bit.` + (tas ? ' CCPR1L, PR2’yi geçti: TMR2 oraya hiç ulaşmaz, çıkış hep 1.' : ''), tas);
    },
    ip: 'Yalnız PR2’yi değiştir: frekansla birlikte doluluk da kayar. CCPR1L’yi yeniden hesaplaman gerekir. (CCP1CON&lt;5:4> = 00 sayıldı.)',
  });

  /* ---------- Bölüm 11: UART çerçevesi ---------- */
  kur('mk-uart', {
    ad: 'Bir harf yaz: hatta ne görünür?',
    bas: { m: 'A', es: '', baud: 9600, F: 4, hat: 'ttl', p: 0 },
    ayar: '<label>Harf <input type="text" data-m="m" maxlength="1" style="width:3.2em"></label>' + sec('es', 'Eşlik', [['', 'yok'], ['çift', 'çift'], ['tek', 'tek']], '') + sec('baud', 'Baud', [[300, 300], [9600, 9600], [19200, 19200]], 9600) + sec('hat', 'Nerede', [['ttl', 'PIC bacağı'], ['rs', 'RS-232 kablosu']], 'ttl')
      + '<div class="sec"><button type="button" class="ana" data-e="oyna">Ağır çekim gönder</button></div>',
    ciz(D, a) {
      const i = a.q('[data-m]'); if (i.value !== D.m) i.value = D.m;
      const kod = (D.m || ' ').charCodeAt(0);
      if (kod > 255) { a.ekran(''); a.son(`“${L.adimlar.ic.esc(D.m)}” tek bayta sığmaz. Bir baytlık karakter dene (A, 7, +).`, true); return; }
      const c = H.cerceve(kod, D.es), w = 312 / (c.length + 1), X = (k) => 40 + (k + .5) * w, ters = D.hat === 'rs', L1 = (b) => (ters ? 1 - b : b), gor = D.p ? D.p * c.length : c.length;
      let t = yaz(33, 48, ters ? '+12 V' : '5 V', 'tm', 11.5, 'end') + yaz(33, 92, ters ? '−12 V' : '0 V', 'tm', 11.5, 'end');
      c.forEach(([ad, b], k) => { t += `<rect x="${X(k)}" y="30" width="${w - 1}" height="70" class="${k === 0 || ad === 'stop' ? 'fn' : ad === 'eşlik' ? 'fw' : k % 2 ? 'fl' : 'bos'}" ${k % 2 ? 'opacity=".6"' : ''}/>` + yaz(X(k) + w / 2, 21, ad === 'eşlik' ? 'eş' : ad, 'tm', 11) + (k < gor ? yaz(X(k) + w / 2, 118, b, 'tk', 15) : ''); });
      const g = [[40, L1(1)], ...c.slice(0, Math.ceil(gor)).map(([, b], k) => [X(k), L1(b)])];
      t += dalga(g, D.p ? X(gor) : 352, 90, 46, 'ca');
      a.ekran(svg(124, t, `${D.m} karakterinin çerçevesi`));
      const s = H.spbrg(D.F, D.baud);
      a.son(`“${L.adimlar.ic.esc(D.m || ' ')}” = ${hx(kod)} = ${ik(kod)}. Çerçeve <strong>${c.length} bit</strong>, bir bit ${sure(1e6 / D.baud)}, saniyede ${sy(Math.floor(D.baud / c.length), 0)} karakter.<br>4 MHz, BRGH = 1: ` + (s.n > 255 ? `SPBRG = ${s.n}, 8 bite sığmaz. Bu hız için BRGH = 0 gerekir.` : `SPBRG = <strong>${s.n}</strong>, gerçek hız ${sy(s.g, 0)} (hata %${sy(Math.abs(s.hata))}).`) + (ters ? '<br>RS-232’de düzey <strong>ters</strong>: 1 aşağıda, 0 yukarıda. Bitler aynı.' : ''));
    },
    bas_(b, D, a) { a.oyna(6000, (p) => { D.p = Math.max(p, .001); a.ciz(); }, () => { D.p = 0; a.ciz(); }); },
    css: '.bos { fill: none; }',
  });

  L.adimlar.ic.mk = H;
})(window.L = window.L || {});
