/*
 * test.js — Sınav testleri (vize, final): konu konu çoktan seçmeli mantık soruları ve adım adım çözülen algoritmalar.
 *
 * "Hocanın soruları" testinde her soru, hocanın açık uçlu sorusuyla (x.h → T.hoca) birlikte görünür; örnek cevap o sorunun son maddesinden sonra açılır.
 *
 * Adres: #/<ders>/test/<id>. İçerik: content/<ders>/test.json (scripts/test-uret.py üretir); algoritma soruları algo.js'ten.
 * Her cevap hemen değerlendirilir ve saklanır; yarıda bırakılan test kaldığı sorudan sürer.
 * Durum: store.maps['<ders>/test'].nodes[soru id] = { ok, last }, son cevap geçerlidir. Cevaplar store.log'a da yazılır (çalışma süresi).
 */
(function (L) {
  'use strict';

  L.test = function (core) {
    const { app, esc, shuffle } = core;
    let C = null, T = null, S = null;   // ders, test, oturum: { title, list, i, ok, yanlis }

    const key = (c) => c.id + '/test';
    const nodes = () => core.mapState(key(C)).nodes;
    const hepsi = () => T.konular.flatMap((k) => k.sorular);
    const cozulen = (l) => l.filter((x) => nodes()[x.id]);
    const dogru = (l) => l.filter((x) => (nodes()[x.id] || {}).ok);
    const yanlis = (l) => l.filter((x) => nodes()[x.id] && !nodes()[x.id].ok);
    const kalan = (l) => l.filter((x) => !nodes()[x.id]);
    const konu = (x) => T.konular.find((k) => k.sorular.includes(x));
    const bind = (sel, f) => { const b = app.querySelector(sel); if (b) b.onclick = f; return b; };

    /** Ders sayfasındaki satırlar. */
    function liste(c) {
      if (!c.testler) return '';
      const satir = (yol, etiket, ad, not) => `<li><a class="course" href="#/${c.id}/${yol}">
        <span><span class="chip">${etiket}</span></span><span class="c-t">${esc(ad)}</span><span class="small muted">${esc(not)}</span></a></li>`;
      const test = (t) => satir('test/' + t.id, t.oku ? '2. Çöz' : 'Test', t.ad, t.not);
      return `${c.testler.filter((t) => t.oku).map((t) => `<h2>${esc(t.baslik)}</h2><ul class="courses readings">
          ${satir(`okuma/${t.oku}/1`, '1. Oku', t.okuAd, t.okuNot)}${test(t)}</ul>`).join('')}
        <h2>Testler</h2><ul class="courses readings">${c.testler.filter((t) => !t.oku).map(test).join('')}</ul>`;
    }

    function home(c, id, d) {
      C = c; S = null; T = d.testler.find((x) => x.id === id);
      const l = hepsi(), n = cozulen(l).length, y = yanlis(l).length, algo = l.filter((x) => x.alg), algoKalan = kalan(algo).length;
      const oku = c.testler.find((x) => x.id === id).oku;
      window.scrollTo(0, 0);
      app.innerHTML = `<div class="narrow tk"><header class="top">
          <a class="back small" href="#/${c.id}">← ${esc(c.title)}</a><h1>${esc(T.ad)}</h1>
          <div class="stats small"><span><b>${n}</b>/${l.length} soru çözüldü</span>${n ? `<span><b>${dogru(l).length}</b> doğru</span>` : ''}${y ? `<span class="warn"><b>${y}</b> yanlış</span>` : ''}</div>
        </header>
        <div class="tip small rd-u">${T.not}</div>
        <div class="tk-cta">
          ${n < l.length ? `<button class="btn primary big" data-b="kalan">${n ? `Devam · ${l.length - n} soru kaldı` : `Başla · ${l.length} soru`}</button>` : ''}
          ${y ? `<button class="btn big${n < l.length ? '' : ' primary'}" data-b="yanlis">Yanlışlarımı yeniden çöz · ${y}</button>` : ''}
          ${algo.length ? `<button class="btn big" data-b="algo">Yalnız algoritmalar · ${algoKalan ? `${algoKalan} soru` : 'yeni sayılarla'}</button>` : ''}
          ${oku ? `<a class="btn big" href="#/${c.id}/okuma/${oku}/1">Önce anlatımı oku</a>` : ''}
        </div>
        <h2>Konular</h2>
        <ul class="courses">${T.konular.map((k, i) => {
          const g = cozulen(k.sorular).length, a = k.sorular.filter((x) => x.alg).length;
          return `<li><button class="course" data-konu="${i}"><span class="c-t">${k.no}. ${esc(k.ad)}</span>
            <span class="small muted">${k.sorular.length} soru${a ? `, ${a} algoritma` : ''}${g ? ` · <b>${dogru(k.sorular).length}/${g} doğru</b>` : ''}</span></button></li>`;
        }).join('')}</ul>
        ${n ? '<p class="small center"><button class="chipbtn" data-sil>Cevapları sil, baştan başla</button></p>' : ''}</div>`;
      const on = (sel, f) => app.querySelectorAll(sel).forEach((b) => { b.onclick = () => f(b); });
      on('[data-b="kalan"]', () => start(T.ad, kalan(l)));
      on('[data-b="yanlis"]', () => start('Yanlışlar', yanlis(l)));
      on('[data-b="algo"]', () => (algoKalan ? start('Algoritmalar', kalan(algo)) : start('Algoritmalar', shuffle(algo), true)));
      on('[data-konu]', (b) => { const k = T.konular[+b.dataset.konu], r = kalan(k.sorular); start(k.ad, r.length ? r : k.sorular); });
      on('[data-sil]', (b) => {
        if (!b.dataset.emin) { b.dataset.emin = 1; b.textContent = 'Emin misin? Bu testin cevapları silinir'; return; }
        l.forEach((x) => delete nodes()[x.id]);
        core.save();
        home(C, id, d);
      });
      home.yenile = () => home(c, id, d);
    }

    /* ---------- oturum ---------- */
    function start(title, list, yeni) {
      S = { title, list, i: 0, ok: 0, n: 0, zor: {}, yeni, basla: Date.now() };
      show();
    }
    function next() { S.i++; if (S.i >= S.list.length) end(); else show(); }

    function show(p) {
      const x = S.list[S.i], k = konu(x);
      S.shown = Date.now();
      window.scrollTo(0, 0);
      app.innerHTML = `<div class="sess tk"><div class="bar"><button class="x" data-quit aria-label="Testi bırak">✕</button>
        <div class="prog"><i style="width:${Math.round((S.i / S.list.length) * 100)}%"></i></div>
        <span class="small muted">${S.i + 1}/${S.list.length}</span></div>
        <article class="card"><div class="ctx small"><span class="chip">${x.alg ? 'Algoritma' : x.h ? 'Hocanın sorusu' : 'Test'}</span><span class="muted">Bölüm ${k.no} · ${esc(k.ad)}</span></div>
        <div data-soru></div></article></div>`;
      bind('[data-quit]', () => (S.n ? end() : home.yenile()));
      if (x.alg) algoritma(x, p || (S.yeni ? L.algo[x.alg.alg].uret(x.alg) : x.alg), !!p);
      else secmeli(x);
    }

    /** ek: "yeni sayılarla" denemesi; testin sonucunu değiştirmez. */
    function kaydet(x, ok, ek) {
      const t = core.today();
      core.store().log.push({ t: Date.now(), day: t, map: key(C), node: 'b' + konu(x).no, item: x.id, level: 'apply', type: x.alg ? 'a' : 't', ok, conf: 'mid', ms: Date.now() - S.shown, retry: !!ek });
      if (!ek) {
        nodes()[x.id] = { ok, last: t };
        S.n++;
        if (ok) S.ok++; else S.zor[konu(x).no] = (S.zor[konu(x).no] || 0) + 1;
      }
      core.save();
    }

    function sonuc(x, ok, baslik, govde, ekDugme) {
      const a = app.querySelector('[data-a]');
      a.innerHTML = `<div class="fb ${ok ? 'ok' : 'no'}"><p class="fb-h">${baslik}</p>${govde ? `<div class="rd-u">${govde}</div>` : ''}
        <button class="btn primary big" data-next>${S.i + 1 < S.list.length ? 'Sıradaki soru' : 'Testi bitir'}</button>${ekDugme || ''}</div>`;
      const b = bind('[data-next]', next);
      b.focus({ preventScroll: true });
      a.scrollIntoView({ block: 'nearest' });
    }

    function secmeli(x) {
      const h = x.h && T.hoca[x.h], ayni = (y) => y && y.h === x.h;
      const kutu = h ? `<details class="ts-h"${ayni(S.list[S.i - 1]) ? '' : ' open'}><summary>${esc(h.ad)}</summary><div class="rd-u">${h.q}</div></details>` : '';
      const cevap = h && !ayni(S.list[S.i + 1]) ? `<details class="ts-h"><summary>Hocanın sorusuna örnek cevap</summary><div class="rd-u">${h.a}</div></details>` : '';
      app.querySelector('[data-soru]').innerHTML = `${kutu}<div class="q rd-u">${x.q}</div>
        <div class="opts" data-choice>${shuffle(x.o.map((_, i) => i)).map((i) => `<button class="opt" data-k="${i}">${x.o[i][0]}</button>`).join('')}</div><div data-a></div>`;
      const opts = app.querySelectorAll('[data-k]');
      opts.forEach((b) => {
        b.onclick = () => {
          const ok = !!x.o[+b.dataset.k][1];
          opts.forEach((y) => { y.disabled = true; if (x.o[+y.dataset.k][1]) y.classList.add('right'); });
          if (!ok) b.classList.add('wrong');
          kaydet(x, ok);
          sonuc(x, ok, ok ? 'Doğru' : 'Yanlış', x.n + cevap);
        };
      });
    }

    /* ---------- algoritma: her kararı sor, yanlışta doğrusunu söyleyip oradan sürdür ---------- */
    function algoritma(x, p, ek) {
      const A = L.algo[x.alg.alg], uretec = A.coz(p);
      let adim = 0, hata = 0, geri = '', r = uretec.next();
      app.querySelector('[data-soru]').innerHTML = `<div class="q rd-u">${A.verilen(p)}</div><div data-adim></div><div data-a></div>`;
      const yer = app.querySelector('[data-adim]');
      const kaydir = () => yer.querySelectorAll('.ts-son').forEach((e) => { e.scrollLeft = e.scrollWidth; });

      function ciz() {
        if (r.done) return bitis(r.value);
        const v = r.value;
        yer.innerHTML = `${geri}${v.durum}<p class="ts-s"><span class="muted small">Adım ${adim + 1}</span> ${v.soru}</p>
          <div class="ts-sec" data-choice>${v.sec.map(([, ad], i) => `<button class="opt" data-k="${i}">${ad}</button>`).join('')}</div>`;
        kaydir();
        yer.querySelectorAll('[data-k]').forEach((b) => {
          b.onclick = () => {
            const [d, ad] = v.sec[+b.dataset.k], ok = v.dogru.includes(d), kabul = ok ? d : v.dogru[0];
            adim++;
            if (!ok) hata++;
            geri = ok ? '<p class="ts-g ok">Doğru.</p>'
              : `<p class="ts-g no"><b>Yanlış.</b> ${ad} dedin, doğrusu <b>${v.sec.find((s) => s[0] === kabul)[1]}</b>. ${v.neden}</p>`;
            r = uretec.next(kabul);
            ciz();
          };
        });
      }

      function bitis(son) {
        if (!son.alanlar.length) { yer.innerHTML = geri + son.durum; kaydir(); return karar(son, 0); }
        yer.innerHTML = `${geri}${son.durum}<form class="ts-f">${son.alanlar.map(([ad], i) => `<label><span>${ad}</span>
          <input type="text" inputmode="${typeof son.alanlar[i][1] === 'number' ? 'text' : 'numeric'}" autocomplete="off" data-i="${i}"></label>`).join('')}
          <p class="small muted">Ondalıkta iki basamak yeter; 29/5 gibi kesir de yazabilirsin.</p><button class="btn primary big">Kontrol et</button></form>`;
        kaydir();
        const f = yer.querySelector('form');
        f.onsubmit = (e) => {
          e.preventDefault();
          const g = [...f.querySelectorAll('input')], bos = g.find((i) => !i.value.trim());
          if (bos) return bos.focus();
          let y = 0;
          g.forEach((i) => {
            const d = son.alanlar[+i.dataset.i][1], ok = esit(i.value, d);
            i.disabled = true;
            i.classList.add(ok ? 'right' : 'wrong');
            if (!ok) { y++; i.insertAdjacentHTML('afterend', `<b class="ts-d">${typeof d === 'number' ? yazi(d) : d}</b>`); }
          });
          f.querySelector('button').remove();
          karar(son, y);
        };
      }

      function karar(son, y) {
        const ok = !hata && !y, alan = son.alanlar.length;
        kaydet(x, ok, ek);
        const parca = [adim ? `${adim - hata}/${adim} adım` : '', alan ? `${alan - y}/${alan} sonuç` : ''].filter(Boolean).join(', ');
        sonuc(x, ok, `${ok ? 'Doğru, yapabiliyorsun' : 'Tam değil'} · ${parca} doğru`, son.cozum + (x.n || ''), '<button class="btn big" data-yeni>Yeni sayılarla bir daha</button>');
        bind('[data-yeni]', () => show(A.uret(x.alg)));
      }
      ciz();
    }

    const yazi = (d) => (Math.round(d * 100) / 100).toLocaleString('tr-TR', { maximumFractionDigits: 2 });
    /** "5,8" · "5.8" · "29/5" · "4.199,9" · "28.880" (bin ayracı) */
    function esit(metin, d) {
      let s = metin.replace(/\s/g, '');
      if (typeof d !== 'number') return s === d;
      if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
      else if (Math.abs(d) >= 1000 && /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
      const m = /^(-?[\d.]+)(?:\/([\d.]+))?$/.exec(s);
      if (!m) return false;
      const v = +m[1] / (m[2] ? +m[2] : 1);
      return Math.abs(v - d) <= (Number.isInteger(d) ? 0.001 : 0.051);   // 5,67 yerine 5,7 de kabul
    }

    function end() {
      const s = S;
      S = null;
      const rows = Object.keys(s.zor).sort((a, b) => s.zor[b] - s.zor[a]).map((no) => {
        const k = T.konular.find((y) => y.no === +no);
        return `<li><span class="dot-s fading"></span><span><b>${esc(k.ad)}</b><br><span class="small muted">${s.zor[no]} yanlış · <a href="#/${C.id}/okuma/${k.okuma}/${k.sayfa || 1}">anlatımı aç</a></span></span></li>`;
      });
      window.scrollTo(0, 0);
      app.innerHTML = `<div class="sess tk"><article class="card"><h2>${esc(s.title)}</h2>
        <div class="stats"><span><b>${s.ok}</b>/${s.n} doğru</span><span><b>${Math.max(1, Math.round((Date.now() - s.basla) / 60000))}</b> dk</span></div>
        ${rows.length ? `<p class="small">Önce bunlara dön:</p><ul class="sum">${rows.join('')}</ul>` : '<p>Bu turda yanlışın yok.</p>'}
        <button class="btn primary big" data-home>Teste dön</button></article></div>`;
      bind('[data-home]', () => home.yenile());
    }

    return { home, liste };
  };
})(window.L = window.L || {});
