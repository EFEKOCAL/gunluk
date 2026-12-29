/*
 * tekrar.js — Tekrar yolu: deftere yazmadan kısa oku, hemen soru cevapla, aralıklarla geri dön.
 *
 * Adres: #/<ders>/tekrar. İçerik: content/<ders>/tekrar.json (scripts/tekrar-uret.py üretir).
 * Kart türleri: s soru–cevap · h kâğıtta çöz (ikisi de kendini değerlendirme) · t test · d sırala.
 *
 * Oturum kuralı (ardışık yeniden öğrenme): bilemediğin kart birkaç kart sonra yeniden gelir, doğru
 * cevaplanana kadar oturumdan çıkmaz. Kartın sonraki gününü yalnız oturumdaki ilk cevap belirler (srs.js).
 * Durum: store.maps['<ders>/tekrar'].nodes[kart id]. Cevaplar store.log'a da yazılır; Günlük çalışma süresini oradan sayar.
 */
(function (L) {
  'use strict';

  const SRS = L.SRS;
  const OTURUM = 20;      // tek oturumdaki en çok tekrar kartı
  const PARCA = 14;       // bir oturumda açılan en çok yeni kart; konunun kalanı sonraki oturuma
  const TEKRAR_MAX = 3;   // bilinemeyen kart oturumda en çok kaç kez yeniden gelir
  const TUR = { s: 'Soru', h: 'Kâğıtta çöz', t: 'Test', d: 'Sırala' };

  /** core: { app, store(), save, today, mapState, esc, shuffle, daysText } */
  L.tekrar = function (core) {
    const { app, esc, shuffle } = core;
    let C = null, D = null;      // ders, tekrar.json
    let S = null;                // oturum: { steps, i, first: {}, again: {}, ok, n, started, title }

    const key = (c) => c.id + '/tekrar';
    const nodes = () => core.mapState(key(C)).nodes;
    const exam = () => SRS.dayOf(C.exam);
    const cards = () => D.konular.flatMap((k) => k.kartlar);
    const due = (list) => { const t = core.today(); return list.filter((x) => nodes()[x.id] && nodes()[x.id].due <= t); };
    const seen = (list) => list.filter((x) => nodes()[x.id]);
    const unseen = (list) => list.filter((x) => !nodes()[x.id]);
    const anlatim = (k, metin) => ((C.readings || []).includes(k.okuma) ? `<a href="#/${C.id}/okuma/${k.okuma}/1">${metin}</a>` : '');

    /** Ders menüsü ve ders sayfası için sayılar (tekrar.json yüklenmeden). */
    function counts(c) {
      const ns = Object.values((core.store().maps[key(c)] || {}).nodes || {});
      const t = core.today();
      return { seen: ns.length, due: ns.filter((s) => s.due <= t).length };
    }

    /* ---------- giriş sayfası ---------- */
    function home(c, d) {
      C = c; D = d; S = null;
      const t = core.today();
      const all = cards();
      const bekleyen = due(all).length;
      const gorulen = seen(all).length;
      const saglam = all.filter((x) => nodes()[x.id] && nodes()[x.id].S >= 4).length;
      const yeni = D.konular.filter((k) => unseen(k.kartlar).length);
      const yeniKart = all.length - gorulen;
      const kalan = exam() == null ? null : exam() - t;
      let plan = '';
      if (kalan > 0) {
        plan = yeniKart
          ? `Sınava <b>${kalan} gün</b> var, ${yeniKart} yeni kart kaldı: günde ${Math.ceil(yeniKart / Math.max(1, kalan - 2))} yeni kart, son iki gün yalnız tekrar.`
          : `Sınava <b>${kalan} gün</b> var. Bütün konuları gördün, artık yalnız tekrar.`;
      } else if (kalan === 0) plan = 'Sınav bugün. Yalnız bekleyen kartlara bak.';
      const next = gorulen ? Math.min(...seen(all).map((x) => nodes()[x.id].due)) : null;
      app.innerHTML = `
        <div class="narrow tk">
        <header class="top">
          <a class="back small" href="#/${c.id}">← ${esc(c.title)}</a>
          <h1>Tekrar yolu</h1>
          <div class="stats small">
            <span><b>${gorulen}</b>/${all.length} kart görüldü</span>
            <span><b>${saglam}</b> sağlam</span>
            ${bekleyen ? `<span class="warn"><b>${bekleyen}</b> bekliyor</span>` : ''}
          </div>
        </header>
        <details class="tip small"><summary><b>Bu dersin yöntemi:</b> ${esc(D.ad)}</summary><div class="rd-u">${D.yontem}</div></details>
        ${plan ? `<p class="small muted">${plan}</p>` : ''}
        <div class="tk-cta">
          ${bekleyen ? `<button class="btn primary big" data-due>Bugünün tekrarı · ${Math.min(bekleyen, OTURUM)} kart</button>` : ''}
          ${yeni.length ? `<button class="btn big${bekleyen ? '' : ' primary'}" data-konu="${yeni[0].no}">${!gorulen ? 'Başla' : seen(yeni[0].kartlar).length ? 'Devam' : 'Yeni konu'}: ${esc(yeni[0].ad)}</button>` : ''}
          ${gorulen >= 10 ? '<button class="btn big" data-prova>Karışık prova · 10 soru</button>' : ''}
          ${!bekleyen && next > t ? `<p class="small muted center">Bugün bekleyen kart yok. Sıradaki tekrar ${core.daysText(next - t)}.</p>` : ''}
        </div>
        <h2>Konular</h2>
        <ul class="courses">${D.konular.map((k) => {
          const g = seen(k.kartlar).length, b = due(k.kartlar).length;
          return `<li><button class="course" data-konu="${k.no}">
            <span class="c-t">${(L.bolum.yer(c, k.okuma) || { no: c.bolumler ? '' : k.no + '.' }).no} ${esc(k.ad)}</span>
            <span class="small muted">${g ? `${g}/${k.kartlar.length} kart` : `${k.kartlar.length} kart · yeni`}${b ? ` · <b>${b} bekliyor</b>` : ''}</span></button></li>`;
        }).join('')}</ul></div>`;
      const on = (sel, f) => app.querySelectorAll(sel).forEach((b) => { b.onclick = () => f(b); });
      on('[data-due]', () => start('Bugünün tekrarı', shuffle(due(all)).sort((a, b) => nodes()[a.id].due - nodes()[b.id].due).slice(0, OTURUM)));
      on('[data-prova]', () => start('Karışık prova', karisik(seen(all), 10)));
      on('[data-konu]', (b) => { 
        const k = D.konular.find((x) => x.no === +b.dataset.konu);
        const y = unseen(k.kartlar);
        start(k.ad, y.length ? y.slice(0, y.length > PARCA + 4 ? PARCA : y.length) : shuffle(k.kartlar).sort((a, z) => nodes()[a.id].due - nodes()[z.id].due).slice(0, OTURUM), k);
      });
    }

    /** Farklı konulardan sırayla birer kart: soru tipi tahmin edilemesin. */
    function karisik(list, n) {
      const g = {};
      shuffle(list).forEach((x) => { (g[x.konu] = g[x.konu] || []).push(x); });
      const out = [], ks = shuffle(Object.keys(g));
      while (out.length < n && ks.some((k) => g[k].length)) ks.forEach((k) => { if (g[k].length && out.length < n) out.push(g[k].pop()); });
      return out;
    }

    /* ---------- oturum ---------- */
    function start(title, list, konu) {
      const steps = (konu ? list.slice() : shuffle(list)).map((x) => ({ card: x }));
      if (konu) steps.unshift({ oku: konu });
      S = { title, konu, steps, i: 0, first: {}, again: {}, ok: 0, n: 0, started: Date.now() };
      show();
    }

    function frame(inner, chips) {
      return `<div class="sess tk"><div class="bar"><button class="x" data-quit aria-label="Oturumu bitir">✕</button>
        <div class="prog"><i style="width:${Math.round((S.i / S.steps.length) * 100)}%"></i></div>
        <span class="small muted">${S.i + 1}/${S.steps.length}</span></div>
        <article class="card">${chips ? `<div class="ctx small">${chips}</div>` : ''}${inner}</article></div>`;
    }
    function bind(sel, f) { const b = app.querySelector(sel); if (b) b.onclick = f; return b; }
    function next() { S.i++; if (S.i >= S.steps.length) end(); else show(); }

    function show() {
      const st = S.steps[S.i];
      S.shown = Date.now();
      window.scrollTo(0, 0);
      if (st.oku) oku(st.oku); else kart(st);
      bind('[data-quit]', () => { if (S.n) end(); else home(C, D); });
    }

    function oku(k) {
      app.innerHTML = frame(`<h2>${esc(k.ad)}</h2>
        <p class="small muted">Bir kez dikkatle oku, yazma. Sorular hemen ardından geliyor.</p>
        <div class="rd-u">${k.oku}</div>
        <p class="small">${anlatim(k, 'Uzun anlatımı aç')}</p>
        <button class="btn primary big" data-next>Sorulara geç · ${S.steps.length - 1} kart</button>`, '<span class="chip">Kısa oku</span>');
      bind('[data-next]', next);
    }

    function kart(st) {
      const x = st.card;
      const k = D.konular.find((y) => y.no === x.konu);
      const chips = `<span class="chip">${TUR[x.t]}</span>${x.hoca ? '<span class="chip lv-pretest">Hocanın sorusu</span>' : ''}${st.retry ? '<span class="chip again">Tekrar</span>' : ''}<span class="muted">${esc(k.ad)}</span>`;
      const q = `<div class="q rd-u">${x.q}</div>`;
      if (x.t === 't') return test(st, x, chips, q);
      if (x.t === 'd') return sirala(st, x, chips, q);
      app.innerHTML = frame(`${q}
        <p class="small muted" data-ip>${x.t === 'h' ? 'Kâğıtta çöz, sonra karşılaştır.' : 'Cevabı sesli söyle ya da içinden kur, sonra aç.'}</p>
        <button class="btn primary big" data-next>Cevabı göster</button><div data-a></div>`, chips);
      bind('[data-next]', () => {
        app.querySelector('[data-next]').remove();
        app.querySelector('[data-ip]').remove();
        const a = app.querySelector('[data-a]');
        a.innerHTML = `<div class="tk-a rd-u">${x.a}${x.n ? `<div class="tk-n small">${x.n}</div>` : ''}</div>
          <p class="small muted">Dürüst ol: yarın sınavda bunu yazabilir miydin?</p>
          <div class="tk-g" data-choice>
            <button class="opt" data-g="0">Bilemedim</button><button class="opt" data-g="1">Zorlandım</button><button class="opt" data-g="2">Bildim</button></div>`;
        a.querySelectorAll('[data-g]').forEach((b) => { b.onclick = () => { kaydet(st, +b.dataset.g); next(); }; });
        a.scrollIntoView({ block: 'nearest' });
      });
    }

    function sonuc(st, ok, extra) {
      const x = st.card;
      kaydet(st, ok ? 2 : 0);
      app.querySelector('[data-a]').innerHTML = `<div class="fb ${ok ? 'ok' : 'no'}"><p class="fb-h">${ok ? 'Doğru' : 'Yanlış'}</p>
        ${extra || ''}${x.n ? `<div class="rd-u">${x.n}</div>` : ''}<button class="btn primary big" data-next>Devam</button></div>`;
      const b = bind('[data-next]', next);
      b.focus({ preventScroll: true });
      b.scrollIntoView({ block: 'nearest' });
    }

    function test(st, x, chips, q) {
      const order = shuffle(x.o.map((_, i) => i));
      app.innerHTML = frame(`${q}<div class="opts" data-choice>${order.map((i) => `<button class="opt" data-k="${i}">${x.o[i][0]}</button>`).join('')}</div><div data-a></div>`, chips);
      const opts = app.querySelectorAll('[data-k]');
      opts.forEach((b) => {
        b.onclick = () => {
          const ok = !!x.o[+b.dataset.k][1];
          opts.forEach((y) => { y.disabled = true; if (x.o[+y.dataset.k][1]) y.classList.add('right'); });
          if (!ok) b.classList.add('wrong');
          sonuc(st, ok);
        };
      });
    }

    function sirala(st, x, chips, q) {
      let pool = shuffle(x.d.map((_, i) => i));
      if (pool.every((v, i) => v === i)) pool = pool.reverse();
      const picked = [];
      app.innerHTML = frame(`${q}<p class="small muted">Sırayla dokun. Geri almak için üstteki listeden dokun.</p>
        <ol class="picked"></ol><div class="pool"></div><div data-a></div>`, chips);
      const draw = () => {
        app.querySelector('.picked').innerHTML = picked.map((i, n) => `<li><button class="opt" data-p="${n}">${x.d[i]}</button></li>`).join('');
        app.querySelector('.pool').innerHTML = pool.filter((i) => !picked.includes(i)).map((i) => `<button class="opt" data-v="${i}">${x.d[i]}</button>`).join('');
        app.querySelectorAll('[data-v]').forEach((b) => { b.onclick = () => { picked.push(+b.dataset.v); if (picked.length === x.d.length) bitir(); else draw(); }; });
        app.querySelectorAll('[data-p]').forEach((b) => { b.onclick = () => { picked.splice(+b.dataset.p, 1); draw(); }; });
      };
      const bitir = () => {
        draw();
        const right = (i, n) => x.d[i] === x.d[n];   // aynı metinli satırlar yer değiştirebilir
        app.querySelectorAll('.picked .opt').forEach((b, n) => { b.disabled = true; b.classList.add(right(picked[n], n) ? 'right' : 'wrong'); });
        app.querySelector('.pool').remove();
        const ok = picked.every(right);
        sonuc(st, ok, ok ? '' : `<p>Doğru sıra:</p><ol>${x.d.map((v) => `<li>${v}</li>`).join('')}</ol>`);
      };
      draw();
    }

    /** g: 0 bilemedim, 1 zorlandım, 2 bildim. */
    function kaydet(st, g) {
      const x = st.card, t = core.today(), ok = g > 0;
      const conf = g === 2 ? 'high' : 'low';
      core.store().log.push({ t: Date.now(), day: t, map: key(C), node: 'k' + x.konu, item: x.id, level: 'recall', type: x.t, ok, conf, ms: Date.now() - S.shown, retry: !!st.retry });
      if (!(x.id in S.first)) {
        S.first[x.id] = g;
        S.n++;
        if (ok) S.ok++;
        const old = nodes()[x.id];
        // Aynı gün ikinci kez bilmek hafızayı güçlendirmiş sayılmaz; bilememek ise her zaman işlenir.
        if (!old) {
          const y = SRS.introduce(t, ok, conf);
          // İlk görüşte rahat bilinen kart ertesi günü beklemez; testte şans payı olduğu için biraz daha erken gelir.
          if (g === 2) { y.S = 2; y.due = t + (x.t === 't' ? 2 : 3); }
          nodes()[x.id] = SRS.capForExam(y, exam(), x.id);
        }
        else if (old.last < t || !ok) nodes()[x.id] = SRS.capForExam(SRS.review(old, t, ok, conf, 9), exam(), x.id);
      }
      if (!ok && (S.again[x.id] || 0) < TEKRAR_MAX) {
        S.again[x.id] = (S.again[x.id] || 0) + 1;
        S.steps.splice(Math.min(S.steps.length, S.i + 5), 0, { card: x, retry: true });
      }
      core.save();
    }

    function end() {
      const s = S;
      S = null;
      const zor = {};
      cards().forEach((x) => { if (x.id in s.first && s.first[x.id] < 2) zor[x.konu] = (zor[x.konu] || 0) + 1; });
      const kalan = due(cards()).length;
      const rows = Object.keys(zor).sort((a, b) => zor[b] - zor[a]).map((no) => {
        const k = D.konular.find((y) => y.no === +no);
        return `<li><span class="dot-s fading"></span><span><b>${esc(k.ad)}</b><br><span class="small muted">${zor[no]} kartta zorlandın${anlatim(k, ' · uzun anlatım')}</span></span></li>`;
      });
      window.scrollTo(0, 0);
      app.innerHTML = `<div class="sess tk"><article class="card"><h2>${esc(s.title)}: bitti</h2>
        <div class="stats"><span><b>${s.ok}</b>/${s.n} ilk denemede bildin</span><span><b>${Math.max(1, Math.round((Date.now() - s.started) / 60000))}</b> dk</span></div>
        ${rows.length ? `<ul class="sum">${rows.join('')}</ul>` : ''}
        <p class="small muted">Bilemediklerin yarın yeniden gelir. Bildiklerin her seferinde daha uzun aralıkla, sınavdan önceki son üç günde bir kez daha gelir.</p>
        ${s.konu && unseen(s.konu.kartlar).length ? `<p class="small">Bu konuda ${unseen(s.konu.kartlar).length} yeni kart daha var; bugün ya da yarın devam edebilirsin.</p>` : ''}
        ${kalan ? `<button class="btn primary big" data-due>Tekrara devam · ${Math.min(kalan, OTURUM)} kart</button>` : ''}
        <button class="btn big${kalan ? '' : ' primary'}" data-home>Tekrar yoluna dön</button></article></div>`;
      bind('[data-home]', () => home(C, D));
      bind('[data-due]', () => start('Bugünün tekrarı', due(cards()).slice(0, OTURUM)));
    }

    return { home, counts };
  };
})(window.L = window.L || {});
