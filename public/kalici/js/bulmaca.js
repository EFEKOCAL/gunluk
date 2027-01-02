/*
 * bulmaca.js — Kod bulmacaları: hatayı bul (yanlış satırlara dokun) ve eksiği tamamla (boşluğa yaz).
 *
 * Adres: #/<ders>/bulmaca. İçerik: content/<ders>/bulmaca.json (scripts/bulmaca-uret.py üretir, her hatayı gerçek Java ile sınar).
 * Günün bulmacaları: her gün GUNLUK tane; önce eski yanlışlar, sonra konulardan sırayla çözülmemişler.
 * Durum: store.maps['<ders>/bulmaca'].nodes[id] = { ok, last }, son cevap geçerlidir. Cevaplar store.log'a da yazılır (çalışma süresi).
 */
(function (L) {
  'use strict';
  const GUNLUK = 5;
  const TUR = { d: 'Derlenmez', c: 'Çalışırken patlar', m: 'Çalışır ama yanlış' };
  const BOSLUK = /⟦(.+?)⟧/g;

  L.bulmaca = function (core) {
    const { app, esc, shuffle } = core;
    let C = null, B = null, S = null;   // ders, içerik, oturum: { title, list, i, ok, n, zor }

    const key = () => C.id + '/bulmaca';
    const nodes = () => core.mapState(key()).nodes;
    const hepsi = () => B.konular.flatMap((k) => k.sorular);
    const konu = (x) => B.konular.find((k) => k.sorular.includes(x));
    const cozulen = (l) => l.filter((x) => nodes()[x.id]);
    const dogru = (l) => l.filter((x) => (nodes()[x.id] || {}).ok);
    const yanlis = (l) => l.filter((x) => nodes()[x.id] && !nodes()[x.id].ok);
    const kalan = (l) => l.filter((x) => !nodes()[x.id]);
    const bugun = () => hepsi().filter((x) => (nodes()[x.id] || {}).last === core.today()).length;
    const on = (sel, f) => app.querySelectorAll(sel).forEach((b) => { b.onclick = () => f(b); });

    /** Ders sayfasındaki satır. */
    function liste(c) {
      return !c.bulmaca ? '' : `<h2>Kod bulmacaları</h2><ul class="courses readings"><li><a class="course" href="#/${c.id}/bulmaca">
        <span><span class="chip">Bulmaca</span></span><span class="c-t">Hatayı bul, eksiği tamamla</span>
        <span class="small muted">Her gün ${GUNLUK} kısa kod, istersen konu konu</span></a></li></ul>`;
    }

    /** n bulmaca: en çok iki eski yanlış, sonra her konudan sırayla çözülmemişler, biterse en eski çözülenler. */
    function sec(n) {
      const t = core.today(), l = hepsi();
      const eski = shuffle(yanlis(l).filter((x) => nodes()[x.id].last !== t)).slice(0, 2);
      const sira = shuffle(B.konular).map((k) => shuffle(kalan(k.sorular))), yeni = [];
      while (sira.some((s) => s.length)) sira.forEach((s) => { if (s.length) yeni.push(s.shift()); });
      const geri = cozulen(l).filter((x) => !eski.includes(x)).sort((a, b) => (nodes()[a.id].last < nodes()[b.id].last ? -1 : 1));
      return [...eski, ...yeni, ...geri].slice(0, n);
    }

    function home(c, d) {
      C = c; B = d; S = null;
      const l = hepsi(), n = cozulen(l).length, y = yanlis(l).length, g = bugun(), kalanGun = Math.max(0, GUNLUK - g);
      const tur = (t) => l.filter((x) => x.t === t);
      window.scrollTo(0, 0);
      app.innerHTML = `<div class="narrow tk"><header class="top">
          <a class="back small" href="#/${c.id}">← ${esc(c.title)}</a><h1>Kod bulmacaları</h1>
          <div class="stats small"><span>Bugün <b>${Math.min(g, GUNLUK)}</b>/${GUNLUK}</span><span><b>${n}</b>/${l.length} çözüldü</span>${y ? `<span class="warn"><b>${y}</b> yanlış</span>` : ''}</div>
        </header>
        <div class="tk-cta">
          <button class="btn primary big" data-b="gun">${kalanGun ? `Günün bulmacaları · ${kalanGun} ${g ? 'kaldı' : 'tane'}` : `Bugünkü tamam · ${GUNLUK} tane daha`}</button>
          ${y ? `<button class="btn big" data-b="yanlis">Yanlışlarımı yeniden çöz · ${y}</button>` : ''}
          <div class="bm-iki"><button class="btn big" data-b="h">Hatayı bul · ${tur('h').length}</button><button class="btn big" data-b="e">Eksiği tamamla · ${tur('e').length}</button></div>
        </div>
        <h2>Konular</h2>
        <ul class="courses">${B.konular.map((k, i) => {
          const q = cozulen(k.sorular).length;
          return `<li><button class="course" data-konu="${i}"><span class="c-t">${k.no}. ${esc(k.ad)}</span>
            <span class="small muted">${k.sorular.length} bulmaca${q ? ` · <b>${dogru(k.sorular).length}/${q} doğru</b>` : ''}</span></button></li>`;
        }).join('')}</ul>
        ${n ? '<p class="small center"><button class="chipbtn" data-sil>Cevapları sil, baştan başla</button></p>' : ''}</div>`;
      const ac = (ad, x) => start(ad, kalan(x).length ? kalan(x) : shuffle(x));
      on('[data-b="gun"]', () => start('Günün bulmacaları', sec(kalanGun || GUNLUK)));
      on('[data-b="yanlis"]', () => start('Yanlışlar', shuffle(yanlis(l))));
      on('[data-b="h"]', () => ac('Hatayı bul', tur('h')));
      on('[data-b="e"]', () => ac('Eksiği tamamla', tur('e')));
      on('[data-konu]', (b) => { const k = B.konular[+b.dataset.konu]; ac(k.ad, k.sorular); });
      on('[data-sil]', (b) => {
        if (!b.dataset.emin) { b.dataset.emin = 1; b.textContent = 'Emin misin? Bulmaca cevapların silinir'; return; }
        l.forEach((x) => delete nodes()[x.id]);
        core.save();
        home(c, d);
      });
    }

    /* ---------- oturum ---------- */
    function start(title, list) {
      S = { title, list, i: 0, ok: 0, n: 0, zor: {}, basla: Date.now() };
      show();
    }
    function next() { S.i++; if (S.i >= S.list.length) end(); else show(); }

    function show() {
      const x = S.list[S.i], k = konu(x);
      S.shown = Date.now();
      window.scrollTo(0, 0);
      app.innerHTML = `<div class="sess tk"><div class="bar"><button class="x" data-quit aria-label="Bulmacayı bırak">✕</button>
        <div class="prog"><i style="width:${Math.round((S.i / S.list.length) * 100)}%"></i></div>
        <span class="small muted">${S.i + 1}/${S.list.length}</span></div>
        <article class="card"><div class="ctx small"><span class="chip">${x.t === 'h' ? 'Hatayı bul' : 'Eksiği tamamla'}</span><span class="muted">Bölüm ${k.no} · ${esc(k.ad)}</span></div>
        <div class="q"><p><b>${esc(x.ad)}</b></p>${x.i ? `<div class="rd-u">${x.i}</div>` : ''}</div>
        <div data-soru></div><div data-a></div></article></div>`;
      on('[data-quit]', () => (S.n ? end() : home(C, B)));
      if (x.t === 'h') hata(x); else eksik(x);
    }

    function kaydet(x, ok) {
      const t = core.today();
      core.store().log.push({ t: Date.now(), day: t, map: key(), node: 'b' + konu(x).no, item: x.id, level: 'apply', type: x.t, ok, conf: 'mid', ms: Date.now() - S.shown, retry: false });
      nodes()[x.id] = { ok, last: t };
      S.n++;
      if (ok) S.ok++; else S.zor[konu(x).no] = (S.zor[konu(x).no] || 0) + 1;
      core.save();
    }

    /** kod: "Çalıştır"a basınca açılacak hâl (satırlar). */
    function sonuc(x, ok, baslik, kod, dene, ek) {
      const a = app.querySelector('[data-a]');
      a.innerHTML = `<div class="fb ${ok ? 'ok' : 'no'}"><p class="fb-h">${baslik}</p>${x.n ? `<div class="rd-u">${x.n}</div>` : ''}
        ${x.z ? `<details class="ts-h"${ok ? '' : ' open'}><summary>Düzeltilmiş hâli</summary><pre><code>${esc(x.z.join('\n'))}</code></pre></details>` : ''}
        ${x.cikti ? `<p class="small">Doğru hâlinin çıktısı:</p><pre class="bm-cikti">${esc(x.cikti)}</pre>` : ''}
        <button class="btn primary big" data-next>${S.i + 1 < S.list.length ? 'Sıradaki' : 'Bitir'}</button>
        ${x.kos ? `<button class="btn big" data-dene>${dene}</button>` : ''}${ek || ''}</div>`;
      on('[data-next]', next);
      on('[data-dene]', () => L.java.ac(B.imp + '\n' + [...kod, ...(x.y ? ['', x.y] : [])].join('\n').replace(/^class Main\b/m, 'public class Main') + '\n'));
      app.querySelector('[data-next]').focus({ preventScroll: true });
    }

    /** Uzun satır sarılınca girintisinin altına düşer: girinti boşlukla değil kenarla verilir. */
    const girinti = (s) => `style="--g:${s.length - s.trimStart().length}"`;

    /* ---------- hatayı bul ---------- */
    function hata(x) {
      const yer = app.querySelector('[data-soru]'), sec = new Set();
      yer.innerHTML = `<p class="small muted">Hatalı satırlara dokun. Birden çok olabilir, hiç de olmayabilir.</p>
        <div class="bm-kod" role="group" aria-label="Kod satırları">${x.kod.map((s, i) => `<button type="button" class="bm-s" data-s="${i}" aria-pressed="false" ${girinti(s)}><i>${i + 1}</i><code>${esc(s.trim()) || ' '}</code></button>`).join('')}</div>
        <div data-alt><button class="btn primary big" data-kontrol></button>
        <p class="small center"><button class="chipbtn" data-kac>Kaç hata var?</button></p></div>`;
      const dugme = yer.querySelector('[data-kontrol]');
      const yazi = () => { dugme.textContent = sec.size ? `Kontrol et · ${sec.size} satır` : 'Hata yok, bu kod doğru'; };
      yazi();
      on('[data-s]', (b) => {
        const i = +b.dataset.s;
        if (!sec.delete(i)) sec.add(i);
        b.setAttribute('aria-pressed', sec.has(i));
        yazi();
      });
      on('[data-kac]', (b) => { b.replaceWith(x.h.length ? `${x.h.length} hata var.` : 'Hiç hata yok.'); });
      dugme.onclick = () => {
        const satir = (i) => yer.querySelector(`[data-s="${i}"]`);
        const bulundu = x.h.map((h) => [h.s, ...(h.es || [])].some((i) => sec.has(i)));
        const izin = new Set(x.h.flatMap((h) => [h.s, ...(h.es || [])]));
        const fazla = [...sec].filter((i) => !izin.has(i)), b = bulundu.filter(Boolean).length, ok = b === x.h.length && !fazla.length;
        yer.querySelectorAll('[data-s]').forEach((e) => { e.disabled = true; });
        fazla.forEach((i) => satir(i).classList.add('fazla'));
        x.h.forEach((h, i) => {
          satir(h.s).classList.add(bulundu[i] ? 'bulundu' : 'kacti');
          satir(h.s).insertAdjacentHTML('afterend', `<div class="bm-n ${bulundu[i] ? 'ok' : 'no'}"><p><b>${bulundu[i] ? 'Buldun' : 'Kaçtı'} · ${TUR[h.tur]}</b></p><div class="rd-u">${h.neden}</div>
            ${h.fix ? `<p class="bm-fix"><span class="small muted">Doğrusu</span> <code>${esc(h.fix)}</code></p>` : h.fix === '' ? '<p class="small muted">Bu satır silinir.</p>' : ''}</div>`);
        });
        yer.querySelector('[data-alt]').remove();
        kaydet(x, ok);
        const baslik = !x.h.length ? (ok ? 'Doğru, bu kodda hata yok' : 'Tuzaktı: bu kodda hata yok')
          : `${ok ? 'Doğru · ' : ''}${x.h.length} hatanın ${b} tanesini buldun${fazla.length ? ` · ${fazla.length} doğru satırı da işaretledin` : ''}`;
        sonuc(x, ok, baslik, x.kod, x.h.length ? 'Kodu aç, kendin düzelt ve çalıştır' : 'Kodu aç ve çalıştır');
        const ilk = yer.querySelector('.kacti, .fazla, .bulundu');
        if (ilk) ilk.scrollIntoView({ block: 'center' });
      };
    }

    /* ---------- eksiği tamamla ---------- */
    /** Boşluk, tırnak türü ve sondaki noktalı virgül fark etmez; büyük/küçük harf eder. */
    const sade = (s) => s.replace(/[“”„]/g, '"').replace(/[‘’]/g, "'").replace(/[\s;]+$/, '').trim().replace(/\s+/g, ' ').replace(/ ?([^\w ]) ?/g, '$1');

    function eksik(x) {
      const yer = app.querySelector('[data-soru]'), cevap = [];
      const satir = (s) => {
        let out = '', son = 0;
        s = s.trim();
        for (const m of s.matchAll(BOSLUK)) {
          const a = m[1].split('|');
          cevap.push(a);
          out += `${esc(s.slice(son, m.index))}<input type="text" data-i="${cevap.length - 1}" aria-label="${cevap.length}. boşluk" style="width:${Math.min(24, Math.max(5, a[0].length + 2))}ch" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">`;
          son = m.index + m[0].length;
        }
        return out + esc(s.slice(son));
      };
      yer.innerHTML = `<form><div class="bm-kod">${x.kod.map((s, i) => `<div class="bm-s" ${girinti(s)}><i>${i + 1}</i><code>${satir(s) || ' '}</code></div>`).join('')}</div>
        <button class="btn primary big">Kontrol et</button></form>`;
      const f = yer.querySelector('form'), g = [...f.querySelectorAll('input')];
      g.forEach((i, n) => {
        i.onkeydown = (e) => { if (e.key === 'Enter' && g[n + 1]) { e.preventDefault(); g[n + 1].focus(); } };
      });
      f.onsubmit = (e) => {
        e.preventDefault();
        let y = 0, harf = false;
        g.forEach((i, n) => {
          const v = sade(i.value), ok = cevap[n].some((a) => sade(a) === v);
          i.disabled = true;
          i.classList.add(ok ? 'right' : 'wrong');
          if (ok) return;
          y++;
          harf ||= cevap[n].some((a) => sade(a).toLowerCase() === v.toLowerCase());
          i.insertAdjacentHTML('afterend', `<b class="ts-d">${esc(cevap[n][0])}</b>`);
        });
        f.querySelector('button').remove();
        kaydet(x, !y);
        let n = -1;
        const tam = x.kod.map((s) => s.replace(BOSLUK, () => cevap[++n][0]));
        sonuc(x, !y, `${y ? '' : 'Doğru · '}${g.length} boşluğun ${g.length - y} tanesi doğru${harf ? ' · Java büyük küçük harfe bakar' : ''}`, tam, 'Tamamlanmış kodu aç ve çalıştır',
          y && g.every((i) => i.value.trim()) ? '<p class="small center"><button class="chipbtn" data-benim>Benimki de doğruydu</button></p>' : '');
        on('[data-benim]', (b) => {
          const no = konu(x).no;
          nodes()[x.id].ok = true;
          core.store().log[core.store().log.length - 1].ok = true;
          S.ok++;
          if (!--S.zor[no]) delete S.zor[no];
          core.save();
          b.replaceWith('Doğru sayıldı.');
        });
      };
    }

    function end() {
      const s = S, g = bugun();
      S = null;
      const rows = Object.keys(s.zor).sort((a, b) => s.zor[b] - s.zor[a]).map((no) => {
        const k = B.konular.find((y) => y.no === +no);
        return `<li><span class="dot-s fading"></span><span><b>${esc(k.ad)}</b><br><span class="small muted">${s.zor[no]} yanlış · <a href="#/${C.id}/okuma/${k.okuma}/1">anlatımı aç</a></span></span></li>`;
      });
      window.scrollTo(0, 0);
      app.innerHTML = `<div class="sess tk"><article class="card"><h2>${esc(s.title)}</h2>
        <div class="stats"><span><b>${s.ok}</b>/${s.n} doğru</span><span><b>${Math.max(1, Math.round((Date.now() - s.basla) / 60000))}</b> dk</span><span>Bugün <b>${Math.min(g, GUNLUK)}</b>/${GUNLUK}</span></div>
        ${rows.length ? `<p class="small">Yanlışların ertesi gün günün bulmacalarına karışır. Konuları:</p><ul class="sum">${rows.join('')}</ul>` : '<p>Bu turda yanlışın yok.</p>'}
        <button class="btn primary big" data-home>Bulmacalara dön</button></article></div>`;
      on('[data-home]', () => home(C, B));
    }

    return { home, liste };
  };
})(window.L = window.L || {});
