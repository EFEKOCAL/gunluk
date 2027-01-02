/*
 * gorunum.js — Anlatımın okuma görünümü (PDF açıcı gibi): yapışkan araç çubuğu, iki kip, yakınlaştırma, tam ekran,
 * kod bloklarını sığdırma ve kalınan yer.
 *
 * Kipler: 'genis' bölümün bütün sayfaları alt alta, 'tek' yalnızca geçerli sayfa (geniş ekranda ekrana sığdırılır).
 * Çapa: { sayfa, i, f } = çubuğun altındaki ilk görünen blok (.rd-u > *) ve onun içinde ilerlenen oran.
 * Yakınlaştırma, kip, boyut ve tam ekran değişince bu çapaya geri dönülür.
 */
(function (L) {
  'use strict';

  const PREF = 'okuma.gorunum';   // { kip: 'genis'|'tek', zoom: null (sığdır) | sayı }
  const YER = 'kaynak.yer';       // { hash, capa }: uygulama yeniden açılınca dönülen yer
  const ADIM = [0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
  const YOL = 'okuma.yol';        // { '<ders>': 'yaz' }; kayıt yoksa "Tüm kaynaklar"
  const BLOKLAR = '.rd-u > :not(.rd-slayt-not, .rd-yaz, .rd-oku, .rd-sonra, .rd-coz), :is(.rd-yaz, .rd-oku, .rd-sonra, .rd-coz) > *';
  const KOD_EN_AZ = 9;            // sığdırırken ekrandaki en küçük kod yazısı (px)

  const svg = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IKON_GENIS = svg('<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M4 12h16"/>');
  const IKON_TEK = svg('<rect x="5" y="4" width="14" height="16" rx="3"/>');
  const IKON_TAM = svg('<path d="M9 4H4v5M4 4l6 6M15 4h5v5M20 4l-6 6M9 20H4v-5M4 20l6-6M15 20h5v-5M20 20l-6-6"/>');
  const IKON_KALEM = svg('<path d="M4 20l1-4L16.5 4.5a1.8 1.8 0 0 1 2.5 0l.5.5a1.8 1.8 0 0 1 0 2.5L8 19zM14.5 6.5l3 3"/>');
  const BUYUTEC = '<circle cx="10" cy="10" r="6"/><path d="m14.5 14.5 5 5M7.5 10h5';
  const kodDugme = (yon, ad, d) => `<button type="button" data-kod="${yon}" title="${ad}" aria-label="${ad}">${svg(d)}</button>`;
  const KOD_DUGMELER = kodDugme(-1, 'Kodu küçült', BUYUTEC + '"/>') + kodDugme(1, 'Kodu büyüt', BUYUTEC + 'M10 7.5v5"/>');

  const sinirla = (x, a, b) => Math.min(Math.max(x, a), b);
  const genisEkran = () => window.innerWidth >= 1000;
  /** Adresteki arama aralığı / uN parçası saklanmaz. */
  const temiz = (h) => h.replace(/^(#\/[^/]+\/okuma\/[^/]+\/[^/]+)\/.*$/, '$1');

  /* "Yaz ve geç" yolu: .rd-yaz deftere yazılacak kutu, .rd-sonra kapalı duran ayrıntı,
     .rd-oku okunacak ama yazılmayacak kod, .rd-coz yalnız deftere bakarak çözülecek soru, kalanı okunup geçilir. */
  const yollar = () => { try { return JSON.parse(localStorage.getItem(YOL)) || {}; } catch (e) { return {}; } };
  L.yol = {
    var: (r) => r.pages.some((p) => /class="rd-(yaz|sonra)"/.test(p.html)),
    kutu: (r) => r.pages.reduce((n, p) => n + p.html.split('class="rd-yaz"').length - 1, 0),
    yaz: (ders) => yollar()[ders] === 'yaz',
    sec(ders, yaz) { try { localStorage.setItem(YOL, JSON.stringify({ ...yollar(), [ders]: yaz ? 'yaz' : 'tum' })); } catch (e) { /* yok say */ } },
  };

  /** core: { app, esc, ara, yukle(yol) → JSON, okundu(yol, sayfa) } */
  L.gorunum = function (core) {
    const { app, esc, ara } = core;
    let d = null;             // ekrandaki okuma: { c, key, r, i, kip, el, bar, capa }
    let acik = false;         // dar ekranda "Aa" satırı
    let kilit = -10;          // kendi kaydırmamızın bıraktığı yer: o kaydırma çapayı ve sayfayı değiştirmez
    let bekleyen = null;      // açılışta dönülecek { hash, capa }
    let kodYol = '';
    const kodlar = new Map(); // 'sayfa:sıra' → elle verilen kod yazısı çarpanı (bölüm boyunca)

    const aktif = () => !!d && d.el.isConnected;
    const href = (n) => `#/${d.c.id}/okuma/${d.key}/${n}`;
    const kart = (n) => d.el.querySelector(`.card[data-sayfa="${n}"]`);

    function pref() {
      let p = null;
      try { p = JSON.parse(localStorage.getItem(PREF)); } catch (e) { /* bozuk kayıt */ }
      return {
        kip: p && (p.kip === 'genis' || p.kip === 'tek') ? p.kip : genisEkran() ? 'genis' : 'tek',
        zoom: p && p.zoom > 0 ? sinirla(p.zoom, ADIM[0], ADIM[ADIM.length - 1]) : null,
      };
    }
    let tercih = pref();
    function kaydet(zoom) {
      tercih = { kip: d.kip, zoom };
      try { localStorage.setItem(PREF, JSON.stringify(tercih)); } catch (e) { /* yok say */ }
    }

    /* ---------- kalınan yer ---------- */
    function yaz() {
      try { localStorage.setItem(YER, JSON.stringify({ hash: temiz(location.hash || '#/'), capa: aktif() ? d.capa : null })); } catch (e) { /* yok say */ }
    }
    let zaman = null;
    const yazGec = () => { clearTimeout(zaman); zaman = setTimeout(yaz, 300); };
    /** Adres verilmeden açılışta kaldığı yere döner (geçmişe kayıt eklemeden). route()'tan önce çağrılır. */
    function donus() {
      let v = null;
      try { v = JSON.parse(localStorage.getItem(YER)); } catch (e) { /* bozuk kayıt */ }
      if (location.hash || !v || typeof v.hash !== 'string' || !v.hash.startsWith('#/')) return;
      history.replaceState(null, '', v.hash);
      bekleyen = v;
    }

    /* ---------- çapa ---------- */
    function olc() {
      const ust = d.bar.offsetHeight;
      for (const a of d.el.querySelectorAll('.card')) {
        const bloklar = a.querySelectorAll(BLOKLAR);
        for (let i = 0; i < bloklar.length; i++) {
          const b = bloklar[i].getBoundingClientRect();
          if (b.height && b.bottom > ust + 1) return { sayfa: +a.dataset.sayfa, i, f: b.top < ust ? (ust - b.top) / b.height : 0 };
        }
      }
      return { sayfa: d.i, i: 0, f: 0 };
    }
    function sayfaBasi(n) {
      const a = kart(n);
      window.scrollTo(0, d.kip === 'tek' || n === 1 ? 0 : a.getBoundingClientRect().top + window.scrollY - d.bar.offsetHeight - 4);
      kilit = window.scrollY;
    }
    /** Sayfa o an çizili değilse false. */
    function capayaGit(c) {
      const a = c && kart(c.sayfa);
      if (!a) return false;
      // Blok bu yolda gizliyse (kapalı ayrıntı) ondan sonraki ilk görünen blok.
      const el = (c.i || c.f) && [...a.querySelectorAll(BLOKLAR)].slice(c.i).find((x) => x.getClientRects().length);
      if (!el) { sayfaBasi(c.sayfa); return true; }
      const b = el.getBoundingClientRect();
      window.scrollTo(0, window.scrollY + b.top + c.f * b.height - d.bar.offsetHeight);
      kilit = window.scrollY;
      return true;
    }
    /** Kullanıcı kaydırdıysa (henüz işlenmediyse) çapayı yeniler; yerleşimi değiştirmeden ÖNCE çağrılır. */
    const tazele = () => { if (Math.abs(window.scrollY - kilit) >= 2) d.capa = olc(); };
    /** Yerleşimi yeniler ve saklı çapaya döner. */
    function yenile() {
      yerles();
      capayaGit(d.capa);
      kilit = window.scrollY;
    }

    /* ---------- kod blokları ---------- */
    /** pre'leri düğmeli sarmalayıcıya alır, .rd-sonra'ya aç/kapa düğmesi koyar. Metin düğümü eklenmez: ara.js'in konumları değişmez. */
    function sar(article) {
      article.querySelectorAll('pre').forEach((pre) => {
        const w = document.createElement('div');
        w.className = 'rd-kod';
        w.innerHTML = KOD_DUGMELER;
        pre.replaceWith(w);
        w.appendChild(pre);
      });
      article.querySelectorAll('[data-gorsel]').forEach(L.gorsel);
      L.pdf.bagla(d.c, article);
      L.java.bagla(d.c, article);
      L.satir.bagla(d.c, article);
      article.querySelectorAll('.rd-sonra').forEach((x) => {
        const ad = x.dataset.ad;
        x.insertAdjacentHTML('afterbegin', `<button type="button" data-sonra data-ad="${esc(ad)}" aria-label="Vakit kalırsa: ${esc(ad)}" aria-expanded="false"></button>`);
      });
    }
    const kodAnahtari = (pre) => {
      const a = pre.closest('.card');
      return a.dataset.sayfa + ':' + [...a.querySelectorAll('pre')].indexOf(pre);
    };
    /** En uzun satır kutuya sığacak kadar küçültür (büyütmez), elle verilen çarpanı uygular. Önce hepsi okunur, sonra yazılır. */
    function kodSigdir(pres, z, elle) {
      pres.forEach((p) => { p.style.fontSize = ''; });
      const olcu = pres.map((p) => {
        const s = getComputedStyle(p);
        return { p, sw: p.scrollWidth, cw: p.clientWidth, fs: parseFloat(s.fontSize), pay: parseFloat(s.paddingLeft) + parseFloat(s.paddingRight) };
      });
      for (const { p, sw, cw, fs, pay } of olcu) {
        const sigan = cw && sw > cw ? Math.max(Math.min(fs, KOD_EN_AZ / z), Math.floor((fs * (cw - pay - 1) * 10) / (sw - pay)) / 10) : fs;
        const carpan = (elle && kodlar.get(kodAnahtari(p))) || 1;
        if (sigan !== fs || carpan !== 1) p.style.fontSize = sigan * carpan + 'px';
      }
    }

    /* ---------- gönderme penceresi ---------- */
    let pencere = null;
    /** a.rd-ref'in gösterdiği sayfayı okunan sayfanın üstünde açar; dışına dokununca, Esc ya da geri ile kapanır. */
    function ustteAc(ilk) {
      const c = d.c, z = sinirla(d.etkin * 0.9, 0.9, 1.4), yigin = [];
      const dlg = document.createElement('dialog');
      const kaldir = () => { dlg.remove(); if (pencere && pencere.dlg === dlg) pencere = null; };
      const kapat = () => { dlg.close(); kaldir(); };   // close olayı gecikebilir, beklenmez
      pencere = { dlg, kapat };
      dlg.tabIndex = -1;   // boş yere tıklanınca da odak pencerede kalsın
      dlg.className = 'rd-pencere';
      dlg.innerHTML = `<div class="rd-p-bar">
          <button type="button" class="rd-d" data-geri aria-label="Önceki gönderme" title="Önceki gönderme">‹</button>
          <span class="rd-p-ad"></span><a class="rd-p-git">Sayfaya git</a>
          <button type="button" class="rd-d" data-kapat aria-label="Kapat" title="Kapat (Esc)">×</button></div>
        <div class="rd-p-ic reading${d.el.classList.contains('yaz') ? ' yaz' : ''}" tabindex="-1"></div>`;
      const ic = dlg.querySelector('.rd-p-ic'), git = dlg.querySelector('.rd-p-git');
      async function goster(h) {
        const [, key, n, u] = /\/okuma\/([^/]+)\/(\d+)\/u(\d+)$/.exec(h);
        let r;
        try { r = await core.yukle(c.id + '/okuma/' + key); } catch (e) { location.hash = h; return; }
        if (!dlg.isConnected) return;
        dlg.querySelector('[data-geri]').hidden = yigin.length < 2;
        dlg.querySelector('.rd-p-ad').textContent = `${r.name} · sayfa ${n}`;
        dlg.setAttribute('aria-label', `${r.name}, sayfa ${n}`);
        git.setAttribute('href', h);
        ic.innerHTML = `<article class="card" data-sayfa="${n}">${r.pages[n - 1].html}</article>`;
        const a = ic.firstChild;
        a.style.zoom = z;
        sar(a);
        ara.baglar(c, key, [a]);
        kodSigdir([...a.querySelectorAll('.rd-kod pre')], z, false);
        const el = a.querySelectorAll('section.rd-u')[u - 1];
        ic.focus({ preventScroll: true });   // tıklanan gönderme silindi: odak pencereden çıkmasın
        ic.scrollTop = 0;
        if (el && u > 1) ic.scrollTop = el.getBoundingClientRect().top - ic.getBoundingClientRect().top - 12;
      }
      const ac = (h) => { yigin.push(h); goster(h); };
      let disari = false;   // içeriden başlayan metin seçimi dışarıda bitince kapanmasın
      dlg.onpointerdown = (e) => { disari = e.target === dlg; };
      dlg.onclick = (e) => {
        if (e.target === dlg) { if (disari) kapat(); return; }
        const a = e.target.closest('a[href]'), b = e.target.closest('button');
        if (a && a.classList.contains('rd-ref') && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); ac(a.getAttribute('href')); }
        else if (a === git) kapat();
        else if (!b) return;
        else if (b.hasAttribute('data-kapat')) kapat();
        else if (b.hasAttribute('data-geri')) { yigin.pop(); goster(yigin[yigin.length - 1]); }
        else if (b.hasAttribute('data-sonra')) {
          const s = b.parentElement;
          b.setAttribute('aria-expanded', String(s.classList.toggle('acik')));
          kodSigdir([...s.querySelectorAll('.rd-kod pre')], z, false);
        } else if (b.dataset.kod) {
          const pre = b.parentElement.querySelector('pre');
          pre.style.fontSize = parseFloat(getComputedStyle(pre).fontSize) * (b.dataset.kod > 0 ? 1.15 : 1 / 1.15) + 'px';
        }
      };
      dlg.addEventListener('toggle', (e) => kodSigdir([...e.target.querySelectorAll('.rd-kod pre')], z, false), true);
      dlg.onkeydown = (e) => e.stopPropagation();   // ok tuşları ve F alttaki sayfaya gitmesin
      dlg.onclose = kaldir;   // Esc ve geri
      document.body.appendChild(dlg);
      dlg.showModal();
      ac(ilk);
    }
    window.addEventListener('hashchange', () => { if (pencere) pencere.kapat(); });
    window.addEventListener('ders-pdf', () => { if (aktif()) document.querySelectorAll('.reading .card').forEach((a) => L.pdf.bagla(d.c, a)); });

    /* ---------- yerleşim ---------- */
    function bosluk() {
      const bos = d.el.querySelector('.rd-bos');
      if (!bos) return;
      const son = kart(d.r.pages.length);
      bos.style.height = Math.max(0, window.innerHeight - d.bar.offsetHeight - son.getBoundingClientRect().height) + 'px';
    }
    function yerles() {
      const el = d.el, kartlar = [...el.querySelectorAll('.card')], pres = [...el.querySelectorAll('.rd-kod pre')];
      let etkin = 1;
      el.classList.remove('sigdi');
      const uygula = (z, iki, elle) => {
        etkin = z;
        el.classList.toggle('iki', iki);
        el.style.setProperty('--rd-z', z);
        kartlar.forEach((a) => { a.style.zoom = z; });
        kodSigdir(pres, z, elle);
      };
      el.style.setProperty('--rd-bar', d.bar.offsetHeight + 'px');
      const zoom = tercih.zoom;
      if (d.kip === 'genis') uygula(zoom || (genisEkran() ? sinirla(window.innerWidth / 1240, 1, 1.6) : 1), false, true);
      else if (!genisEkran()) uygula(zoom || 1, false, true);
      else {
        const sigar = () => kartlar[0].getBoundingClientRect().bottom + window.scrollY + 8 <= window.innerHeight;
        // Denemeler elle büyütülen kodu saymaz: bir bloğu büyütmek sayfayı küçültmesin.
        let secim = null;
        if (zoom) {
          uygula(zoom, false, false);
          let iki = false;
          if (!sigar()) { uygula(zoom, true, false); iki = sigar(); }
          secim = [zoom, iki];
        } else {
          for (let k = 16; k >= 9 && !secim; k--) {
            for (const iki of [false, true]) {
              uygula(k / 10, iki, false);
              if (sigar()) { secim = [k / 10, iki]; break; }
            }
          }
        }
        uygula(...(secim || [1.25, false]), true);
        el.classList.toggle('sigdi', sigar());   // kaydırma yoksa alttaki gezinme gizlenir (çubuktaki yeter)
      }
      d.etkin = etkin;
      el.querySelector('[data-yuzde]').textContent = '%' + Math.round(etkin * 100);
      el.querySelectorAll('[data-kip]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kip === d.kip)));
      const tam = el.querySelector('[data-tam]');
      if (tam) tam.setAttribute('aria-pressed', String(!!document.fullscreenElement));
      bosluk();
    }

    /* ---------- sayfa ---------- */
    /** Geçerli sayfayı çubuğa ve İçindekiler'e yansıtır. */
    function ayarla(n) {
      d.i = n;
      d.el.dataset.sayfa = n;
      d.el.querySelector('.rd-no').value = n;
      const bag = (sec, hedef) => {
        const a = d.bar.querySelector(sec);
        if (hedef >= 1 && hedef <= d.r.pages.length) { a.setAttribute('href', href(hedef)); a.removeAttribute('aria-disabled'); }
        else { a.removeAttribute('href'); a.setAttribute('aria-disabled', 'true'); }
      };
      bag('[data-prev]', n - 1);
      bag('[data-forward]', n + 1);
      d.el.querySelectorAll('.rd-toc a').forEach((a) => {
        if (+a.dataset.s === n) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      });
    }
    /** Kaydırırken ya da aynı bölümde gezinirken sayfa değişti ('genis'). */
    function gecildi(n) {
      ayarla(n);
      core.okundu(d.c.id + '/' + d.key, n);
    }

    function zoomla(z) {
      tazele();
      kaydet(z);
      yenile();
    }
    const adimla = (yon) => zoomla(yon > 0 ? ADIM.find((a) => a > d.etkin + 0.001) || ADIM[ADIM.length - 1]
      : [...ADIM].reverse().find((a) => a < d.etkin - 0.001) || ADIM[0]);
    function kipSec(kip) {
      tazele();
      const degisti = kip !== d.kip;
      d.kip = kip;
      kaydet(null);
      if (degisti) kur(null, d.capa); else yenile();
    }
    function tamEkran() {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else document.documentElement.requestFullscreen().catch(() => {});
    }

    /* ---------- çizim ---------- */
    function kur(spec, capa) {
      const { c, key, r, i, kip } = d;
      const total = r.pages.length;
      const slaytlar = ara.tocSlayt(r.pages);
      const toc = r.pages.map((p, k) => p.toc.map(([level, title], j) =>
        `<li class="l${level}"><a href="${href(k + 1)}" data-s="${k + 1}"><span>${title}</span><span class="muted">${slaytlar[k][j] ? `${slaytlar[k][j]} · s. ${k + 1}` : k + 1}</span></a></li>`).join('')).join('');
      const sayfa = (n) => `<article class="card" data-sayfa="${n}">${r.pages[n - 1].html}</article>`;
      const bl = L.bolum.yer(c, key), geri = bl ? { href: `#/${c.id}/bolum/${bl.n}`, ad: `Bölüm ${bl.n}` } : { href: `#/${c.id}`, ad: c.title };
      const dugme = (ek, ad, ic) => `<button type="button" class="rd-d" ${ek} title="${ad}" aria-label="${ad}">${ic}</button>`;
      const nav = `<nav class="rd-nav">
          ${i > 1 ? `<a class="btn" data-prev href="${href(i - 1)}">← Önceki</a>` : '<span></span>'}
          <span class="small muted">sayfa ${i} / ${total}</span>
          ${i < total ? `<a class="btn primary" data-forward href="${href(i + 1)}">Sonraki →</a>` : '<span></span>'}
        </nav>`;
      app.innerHTML = `
        <div class="reading ${kip}${L.yol.var(r) && L.yol.yaz(c.id) ? ' yaz' : ''}">
        <div class="rd-bar${acik ? ' acik' : ''}">
          <a class="back rd-d" href="${geri.href}" aria-label="← ${esc(geri.ad)}">← <span class="rd-ders">${esc(geri.ad)}</span></a>
          <details class="rd-toc"><summary>İçindekiler</summary><div class="rd-toc-p"><ul>${toc}</ul></div></details>
          <span class="rd-ad muted">${esc(r.name)}</span>
          <div class="rd-sayfa">
            <a class="rd-d" data-prev aria-label="Önceki sayfa" title="Önceki sayfa">‹</a>
            <input class="rd-no" type="text" inputmode="numeric" enterkeyhint="go" autocomplete="off" aria-label="Sayfa numarası">
            <span class="muted">/ ${total}</span>
            <a class="rd-d" data-forward aria-label="Sonraki sayfa" title="Sonraki sayfa">›</a>
          </div>
          ${dugme(`data-aa aria-expanded="${acik}"`, 'Görünüm ayarları', 'Aa')}
          <div class="rd-arac">
            ${L.yol.var(r) ? `<div>${dugme(`data-yol aria-pressed="${L.yol.yaz(c.id)}"`, 'Yaz ve geç: yazılacaklar kutuda', IKON_KALEM)}</div>` : ''}
            <div>${dugme('data-zoom="-1"', 'Uzaklaştır (Ctrl −)', '−')}${dugme('data-yuzde', 'Sığdır (Ctrl 0)', '')}${dugme('data-zoom="1"', 'Yakınlaştır (Ctrl +)', '+')}</div>
            <div>${dugme('data-kip="genis"', 'Genişliğe sığdır, sayfalar art arda', IKON_GENIS)}${dugme('data-kip="tek"', 'Tek sayfa, ekrana sığdır', IKON_TEK)}${document.fullscreenEnabled ? dugme('data-tam', 'Tam ekran (F)', IKON_TAM) : ''}</div>
          </div>
        </div>
        ${kip === 'genis' ? r.pages.map((p, k) => sayfa(k + 1)).join('') + '<div class="rd-bos"></div>' : sayfa(i) + nav}
        </div>`;

      const el = d.el = app.querySelector('.reading');
      const bar = d.bar = el.querySelector('.rd-bar');
      el.querySelectorAll('.card').forEach(sar);
      const no = bar.querySelector('.rd-no');
      no.onchange = () => {
        const n = /^\s*\d+\s*$/.test(no.value) ? +no.value : 0;
        if (n >= 1 && n <= total && n !== d.i) location.hash = href(n); else no.value = d.i;
      };
      no.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); no.onchange(); no.blur(); } };
      el.addEventListener('toggle', (e) => {
        if (e.target.classList.contains('rd-toc')) {
          // İçindekiler geçerli sayfanın hizasında açılır (yalnızca liste kayar).
          const ul = e.target.querySelector('ul'), a = e.target.open && ul.querySelector('[aria-current]');
          if (a) ul.scrollTop += a.getBoundingClientRect().top - ul.getBoundingClientRect().top - ul.clientHeight / 3;
          return;
        }
        kodSigdir([...e.target.querySelectorAll('.rd-kod pre')], d.etkin, true);
        bosluk();
      }, true);
      el.onclick = (e) => {
        const a = e.target.closest('a[href]');
        if (a) {
          if (a.classList.contains('rd-ref')) {
            if (!e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); ustteAc(a.getAttribute('href')); }
            return;
          }
          if (a.closest('.rd-toc')) bar.querySelector('.rd-toc').open = false;
          // Bağlantı zaten geçerli adresse hashchange gelmez: sayfa başına yine de kaydır.
          const m = a.getAttribute('href') === location.hash && /\/okuma\/[^/]+\/(\d+)$/.exec(location.hash);
          if (m) { e.preventDefault(); ayarla(+m[1]); sayfaBasi(+m[1]); d.capa = olc(); }
          return;
        }
        const b = e.target.closest('button');
        if (!b) return;
        if (b.hasAttribute('data-sonra')) {
          const s = b.parentElement;
          b.setAttribute('aria-expanded', String(s.classList.toggle('acik')));
          kodSigdir([...s.querySelectorAll('.rd-kod pre')], d.etkin, true);
          bosluk();
        } else if (b.hasAttribute('data-yol')) {
          tazele();
          L.yol.sec(c.id, !L.yol.yaz(c.id));
          kur(null, d.capa);
        } else if (b.dataset.kod) {
          tazele();
          const pre = b.parentElement.querySelector('pre'), k = kodAnahtari(pre);
          kodlar.set(k, sinirla((kodlar.get(k) || 1) * (b.dataset.kod > 0 ? 1.15 : 1 / 1.15), 0.5, 3));
          kodSigdir([pre], d.etkin, true);
          bosluk();
          d.capa = olc();
          kilit = window.scrollY;
        } else if (b.dataset.zoom) adimla(+b.dataset.zoom);
        else if (b.hasAttribute('data-yuzde')) zoomla(null);
        else if (b.dataset.kip) kipSec(b.dataset.kip);
        else if (b.hasAttribute('data-tam')) tamEkran();
        else if (b.hasAttribute('data-aa')) {
          tazele();
          acik = bar.classList.toggle('acik');
          b.setAttribute('aria-expanded', String(acik));
          yenile();
        }
      };

      ayarla(i);
      yerles();
      if (!capayaGit(capa && (kip === 'genis' || capa.sayfa === i) ? capa : null)) sayfaBasi(i);
      ara.sayfa(c, key, i, r, spec);
      ara.baglar(c, key, el.querySelectorAll('.card'));
      kilit = window.scrollY;
      d.capa = capa && (kip === 'genis' || capa.sayfa === i) && !spec ? capa : olc();
      yaz();
      const bu = d;
      if (document.fonts.status !== 'loaded') document.fonts.ready.then(() => { if (d === bu && aktif()) { tazele(); yenile(); } });
    }

    /** route(): 'genis' kipinde aynı bölüm zaten ekrandaysa yeniden çizilmez. */
    const ayni = (parts) => aktif() && d.kip === 'genis' && parts[0] === d.c.id && parts[1] === 'okuma' && parts[2] === d.key;
    const birak = () => { d = null; };

    function ciz(c, key, r, page, spec) {
      const i = sinirla(parseInt(page, 10) || 1, 1, r.pages.length);
      core.okundu(c.id + '/' + key, i);
      const capa = bekleyen && bekleyen.hash === temiz(location.hash) ? bekleyen.capa : null;
      bekleyen = null;
      if (aktif() && d.kip === 'genis' && d.c === c && d.key === key) {
        // Aynı bölüm: eski işaretleri ve slayt notunu temizleyip o sayfaya kaydır.
        const yeni = [];
        d.el.querySelectorAll('.rd-slayt-not').forEach((x) => x.remove());
        d.el.querySelectorAll('.card').forEach((a) => {
          if (!a.querySelector('mark.hit')) return;
          a.innerHTML = r.pages[a.dataset.sayfa - 1].html;
          sar(a);
          yeni.push(a);
        });
        ayarla(i);
        yerles();
        sayfaBasi(i);
        ara.git(kart(i), spec);
        ara.baglar(c, key, yeni);
        kilit = window.scrollY;
        d.capa = olc();
        yaz();
        return;
      }
      const yol = c.id + '/' + key;
      if (yol !== kodYol) { kodYol = yol; kodlar.clear(); }
      d = { c, key, r, i, kip: tercih.kip, etkin: 1, capa: null };
      kur(spec, capa);
    }

    /* ---------- pencere dinleyicileri (bir kez bağlanır) ---------- */
    history.scrollRestoration = 'manual';
    let kare = false;
    window.addEventListener('scroll', () => {
      if (!aktif() || kare) return;
      kare = true;
      requestAnimationFrame(() => {
        kare = false;
        if (!aktif() || Math.abs(window.scrollY - kilit) < 2) return;
        kilit = -10;
        d.capa = olc();
        if (d.kip === 'genis') {
          const ust = d.bar.offsetHeight, cizgi = ust + 0.3 * (window.innerHeight - ust);
          let n = 1;
          for (const a of d.el.querySelectorAll('.card')) {
            if (a.getBoundingClientRect().top > cizgi) break;
            n = +a.dataset.sayfa;
          }
          if (n !== d.i) { gecildi(n); history.replaceState(history.state, '', href(n)); }
        }
        yazGec();
      });
    }, { passive: true });
    // Boyut değişiminde saklı (değişimden önceki) çapa kullanılır.
    const boyut = () => { if (aktif()) yenile(); };
    window.addEventListener('resize', boyut);
    document.addEventListener('fullscreenchange', boyut);
    // İçindekiler dışarı tıklayınca ya da Esc ile kapanır.
    const tocKapat = () => { d.bar.querySelector('.rd-toc').open = false; };
    document.addEventListener('pointerdown', (e) => { if (aktif() && !e.target.closest('.rd-toc')) tocKapat(); });
    document.addEventListener('keydown', (e) => {
      if (!aktif() || e.altKey) return;
      if (e.key === 'Escape' && !e.target.closest('.rd-slayt')) tocKapat();
      if (e.ctrlKey || e.metaKey) {
        if (e.key === '+' || e.key === '=') adimla(1);
        else if (e.key === '-') adimla(-1);
        else if (e.key === '0') zoomla(null);
        else return;
        e.preventDefault();
      } else if (!e.shiftKey && e.key.toLowerCase() === 'f' && document.fullscreenEnabled && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) {
        e.preventDefault();
        tamEkran();
      }
    });
    let biriken = 0, sonAdim = 0;
    window.addEventListener('wheel', (e) => {
      if (!aktif() || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      if (e.timeStamp - sonAdim < 150) { biriken = 0; return; }
      biriken += e.deltaY;
      if (Math.abs(biriken) < 40) return;
      sonAdim = e.timeStamp;
      adimla(biriken < 0 ? 1 : -1);
      biriken = 0;
    }, { passive: false });

    return { ciz, ayni, birak, yaz, donus };
  };
})(window.L = window.L || {});
