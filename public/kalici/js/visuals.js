/*
 * visuals.js — Kavramların etkileşimli görselleri.
 * Görsel her kavram için zorunlu değildir; yalnızca bir mekanizmayı ya da zaman akışını
 * gösterdiğinde kullanılır. İçerikte düğümün `visual.id` alanı buradaki bir anahtara karşılık gelir.
 * Her görsel `(kap, seçenekler)` alır; seçenekler.analogy false ise benzetme satırı gizlenir.
 */
(function (L) {
  'use strict';

  const V = {};

  /* Kesme: sinyal → adresin kaydı → vektör → servis rutini → geri dönüş */
  V['interrupt-steps'] = function (el, opts) {
    const S = [
      { hi: ['prog', 'pc'], pc: '104', buf: 'boş', stk: 'boş', sig: 0,
        r: "CPU user program'ı çalıştırıyor. Program counter (PC, program sayacı) sıradaki komutu gösteriyor.",
        m: 'Kitap okuyorsun, 104. sayfadasın.' },
      { hi: ['kb', 'ctl'], pc: '104', buf: '"a"', stk: 'boş', sig: 1,
        r: "Tuşa basıldı. Controller karakteri kendi buffer'ına (tampon) alır ve interrupt hattından CPU'ya sinyal gönderir.",
        m: 'Kapı zili çaldı.' },
      { hi: ['cpu', 'stk'], pc: '105', buf: '"a"', stk: "PC = 105, register'lar", sig: 0,
        r: "CPU elindeki komutu bitirir; dönüş adresini (PC) ve register'ları stack'e (yığın) kaydeder.",
        m: 'Kitaba ayraç koyuyorsun.' },
      { hi: ['vec'], pc: '105', buf: '"a"', stk: "PC = 105, register'lar", sig: 0,
        r: "Interrupt numarasıyla interrupt vector'e bakar: klavyenin ISR'si 500 adresinde.",
        m: 'Sesin telefondan değil kapıdan geldiğini anlıyorsun.' },
      { hi: ['isr', 'pc'], pc: '500', buf: 'boş', stk: "PC = 105, register'lar", sig: 0,
        r: "PC = 500 olur; ISR çalışır ve buffer'daki karakteri memory'ye kopyalar.",
        m: 'Kapıyı açıp kargoyu alıyorsun.' },
      { hi: ['prog', 'pc', 'stk'], pc: '105', buf: 'boş', stk: 'boş', sig: 0,
        r: "Kayıtlı PC stack'ten geri yüklenir; program kaldığı 105. komuttan devam eder.",
        m: 'Ayraçlı sayfayı açıp okumaya devam ediyorsun.' }
    ];
    const box = (id, x, y, w, h, title, sub, subId) =>
      `<g data-k="${id}" class="vx-box"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6"/>` +
      `<text class="vx-t" x="${x + w / 2}" y="${y + (sub ? h / 2 - 9 : h / 2)}">${title}</text>` +
      (sub ? `<text class="vx-s" ${subId ? `data-v="${subId}"` : ''} x="${x + w / 2}" y="${y + h / 2 + 11}">${sub}</text>` : '') + '</g>';

    el.innerHTML =
      `<svg class="vx" viewBox="0 0 400 432" role="img" aria-label="Interrupt mekanizması şeması">
        <defs><marker id="vx-ar" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M2 1L8 5L2 9" fill="none" stroke="context-stroke" stroke-width="1.5"/></marker></defs>
        <g data-k="cpu" class="vx-box"><rect x="10" y="10" width="170" height="112" rx="6"/><text class="vx-t" x="95" y="30">CPU</text></g>
        ${box('pc', 25, 50, 140, 56, 'Program counter', 'PC = 104', 'pc')}
        ${box('kb', 220, 10, 170, 40, 'Klavye', '')}
        <line x1="305" y1="50" x2="305" y2="70" class="vx-line" marker-end="url(#vx-ar)"/>
        ${box('ctl', 220, 72, 170, 50, 'Controller', 'buffer: boş', 'buf')}
        <path class="vx-sig" d="M220 97 H186" marker-end="url(#vx-ar)"/>
        <rect class="vx-mem" x="10" y="140" width="380" height="282" rx="12"/>
        <text class="vx-s" x="200" y="157">Main memory (ana bellek)</text>
        ${box('vec', 25, 170, 350, 54, 'Interrupt vector', 'No 1 (klavye) → adres 500')}
        ${box('prog', 25, 232, 350, 54, 'User program', '104: add · 105: mov')}
        ${box('isr', 25, 294, 350, 54, 'ISR (interrupt service routine)', "500: buffer'daki karakteri memory'ye kopyala")}
        ${box('stk', 25, 356, 350, 54, 'Stack (yığın)', 'boş', 'stk')}
      </svg>
      <div class="vx-cap">
        <div class="vx-dots"></div>
        <p><span class="muted">Gerçekte: </span><span data-r></span></p>
        <p class="vx-meta"><span class="muted">Benzetme: </span><span data-m></span></p>
        <div class="row"><button type="button" class="btn ghost" data-vprev>Geri</button><button type="button" class="btn ghost" data-vnext>İleri</button></div>
      </div>`;

    let i = 0;
    const q = (s) => el.querySelector(s);
    function draw() {
      const s = S[i];
      el.querySelectorAll('[data-k]').forEach((g) => g.classList.toggle('on', s.hi.includes(g.dataset.k)));
      q('[data-v="pc"]').textContent = 'PC = ' + s.pc;
      q('[data-v="buf"]').textContent = 'buffer: ' + s.buf;
      q('[data-v="stk"]').textContent = s.stk;
      q('.vx-sig').classList.toggle('on', !!s.sig);
      q('[data-r]').textContent = s.r;
      q('[data-m]').textContent = s.m;
      q('.vx-meta').hidden = opts && opts.analogy === false;
      q('.vx-dots').innerHTML = S.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('') + ` <span class="muted">Adım ${i + 1} / ${S.length}</span>`;
    }
    q('[data-vprev]').onclick = () => { i = (i - 1 + S.length) % S.length; draw(); };
    q('[data-vnext]').onclick = () => { i = (i + 1) % S.length; draw(); };
    draw();
  };

  /* Ortak yardımcılar (yeni görseller için) */
  const vbox = (id, x, y, w, h, title, sub, subId) =>
    `<g data-k="${id}" class="vx-box"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6"/>` +
    `<text class="vx-t" x="${x + w / 2}" y="${y + (sub ? h / 2 - 9 : h / 2)}">${title}</text>` +
    (sub ? `<text class="vx-s" ${subId ? `data-v="${subId}"` : ''} x="${x + w / 2}" y="${y + h / 2 + 11}">${sub}</text>` : '') + '</g>';

  /* SVG + altyazı/adım düzeni; apply(adım, indeks) şemayı günceller */
  function mount(el, opts, svg, S, apply) {
    el.innerHTML = svg +
      `<div class="vx-cap">
        <div class="vx-dots"></div>
        <p><span class="muted">Gerçekte: </span><span data-r></span></p>
        <p class="vx-meta"><span class="muted">Benzetme: </span><span data-m></span></p>
        <div class="row"><button type="button" class="btn ghost" data-vprev>Geri</button><button type="button" class="btn ghost" data-vnext>İleri</button></div>
      </div>`;
    let i = 0;
    const q = (s) => el.querySelector(s);
    const hasM = S.some((s) => s.m);
    function draw() {
      const s = S[i];
      apply(s, i);
      q('[data-r]').textContent = s.r;
      q('[data-m]').textContent = s.m || '';
      q('.vx-meta').hidden = !hasM || (opts && opts.analogy === false);
      q('.vx-dots').innerHTML = S.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('') + ` <span class="muted">Adım ${i + 1} / ${S.length}</span>`;
    }
    q('[data-vprev]').onclick = () => { i = (i - 1 + S.length) % S.length; draw(); };
    q('[data-vnext]').onclick = () => { i = (i + 1) % S.length; draw(); };
    draw();
  }
  const setOn = (el, hi) => el.querySelectorAll('[data-k]').forEach((g) => g.classList.toggle('on', hi.includes(g.dataset.k)));

  /* Computer system'in dört katmanı */
  V['layers'] = function (el, opts) {
    const S = [
      { hi: ['users'], r: "Users: yalnızca insanlar değil; makineler ve diğer bilgisayarlar da user'dır." },
      { hi: ['apps'], r: "Application programs sistem kaynaklarını user'ların problemlerini çözmek için kullanır: word processor, compiler, web browser, database, oyun." },
      { hi: ['os'], r: "Operating system, hardware'in application'lar ve user'lar arasında kullanımını kontrol ve koordine eder." },
      { hi: ['hw'], r: "Hardware temel hesaplama kaynaklarını sağlar: CPU, memory (bellek), I/O devices (G/Ç aygıtları)." }
    ];
    const inner = (x, t, s) =>
      `<rect x="${x}" y="254" width="106" height="52" rx="5"/><text class="vx-t" x="${x + 53}" y="${s ? 270 : 280}">${t}</text>` +
      (s ? `<text class="vx-s" x="${x + 53}" y="${290}">${s}</text>` : '');
    const svg = `<svg class="vx" viewBox="0 0 400 326" role="img" aria-label="Computer system'in dört katmanı">
      ${vbox('users', 10, 10, 380, 46, 'Users (kullanıcılar)', 'insan, makine, başka bilgisayar')}
      <line x1="200" y1="56" x2="200" y2="76" class="vx-line"/>
      ${vbox('apps', 10, 76, 380, 46, 'Application programs (uygulama programları)', 'word processor, compiler, web browser, database, oyun')}
      <line x1="200" y1="122" x2="200" y2="142" class="vx-line"/>
      ${vbox('os', 10, 142, 380, 46, 'Operating system (işletim sistemi)', 'hardware kullanımını kontrol ve koordine eder')}
      <line x1="200" y1="188" x2="200" y2="208" class="vx-line"/>
      <g data-k="hw" class="vx-box"><rect x="10" y="208" width="380" height="108" rx="6"/><text class="vx-t" x="200" y="228">Hardware (donanım)</text>
        ${inner(24, 'CPU', '')}${inner(141, 'Memory', '(bellek)')}${inner(258, 'I/O devices', '(G/Ç aygıtları)')}</g>
    </svg>`;
    mount(el, opts, svg, S, (s) => setOn(el, s.hi));
  };

  /* CPU, device controller'lar, common bus ve main memory */
  V['machine'] = function (el, opts) {
    const S = [
      { hi: ['cpu', 'mem', 'bus', 'c0', 'c1', 'c2'], r: "CPU ve device controller'lar (aygıt denetleyicileri), common bus üzerinden paylaşılan main memory'ye erişir." },
      { hi: ['cpu', 'mem', 'bus', 'c0', 'c1', 'c2'], r: "CPU ve device'lar concurrent (eşzamanlı) çalışır ve memory cycle'lar (bellek döngüleri) için yarışır." },
      { hi: ['c0', 'c1', 'c2', 'b0', 'b1', 'b2'], r: "Her device controller belirli bir device türünden sorumludur ve bir local buffer'ı (yerel tampon) vardır." },
      { hi: ['d0', 'b0'], r: "Okumada veri önce device'tan controller'ın local buffer'ına gelir." },
      { hi: ['c0', 'cpu'], sig: 1, r: "Controller işin bittiğini CPU'ya bir interrupt (kesme) ile bildirir." },
      { hi: ['cpu', 'b0', 'mem', 'bus'], r: "CPU veriyi local buffer'dan main memory'ye taşır." },
      { hi: ['c0', 'c1', 'c2'], r: "Kitaptan ek bilgi: OS'te her controller için bir device driver (aygıt sürücüsü) vardır. Driver controller'ı tanır ve OS'in geri kalanına tek tip bir arayüz sunar." }
    ];
    const X = [10, 141, 272];
    const names = ['Disk', 'USB', 'Graphics'];
    const col = (k) => {
      const x = X[k];
      return `<line x1="${x + 59}" y1="116" x2="${x + 59}" y2="134" class="vx-line"/>` +
        `<g data-k="c${k}" class="vx-box"><rect x="${x}" y="134" width="118" height="84" rx="6"/><text class="vx-t" x="${x + 59}" y="148">${names[k]}</text><text class="vx-s" x="${x + 59}" y="164">controller</text></g>` +
        `<g data-k="b${k}" class="vx-box"><rect x="${x + 10}" y="176" width="98" height="32" rx="4"/><text class="vx-s" x="${x + 59}" y="192">local buffer</text></g>` +
        `<line x1="${x + 59}" y1="218" x2="${x + 59}" y2="244" class="vx-line"/>` + vbox('d' + k, x + 14, 244, 90, 34, 'device', '');
    };
    const svg = `<svg class="vx" viewBox="0 0 400 290" role="img" aria-label="CPU, device controller'lar, common bus ve memory şeması">
      <defs><marker id="vx-ar-m" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M2 1L8 5L2 9" fill="none" stroke="context-stroke" stroke-width="1.5"/></marker></defs>
      ${vbox('cpu', 10, 10, 170, 50, 'CPU', '')}
      ${vbox('mem', 220, 10, 170, 50, 'Main memory', '(ana bellek)')}
      <line x1="95" y1="60" x2="95" y2="92" class="vx-line"/><line x1="305" y1="60" x2="305" y2="92" class="vx-line"/>
      ${vbox('bus', 10, 92, 380, 24, 'Common bus (ortak veri yolu)', '')}
      ${col(0)}${col(1)}${col(2)}
      <path class="vx-sig" d="M10 176 H4 V35 H10" marker-end="url(#vx-ar-m)"/>
    </svg>`;
    mount(el, opts, svg, S, (s) => {
      setOn(el, s.hi);
      el.querySelector('.vx-sig').classList.toggle('on', !!s.sig);
    });
  };

  /* Synchronous ve asynchronous I/O zaman çizelgeleri */
  V['io-timelines'] = function (el, opts) {
    const S = [
      { n: 1, r: "Application, I/O'yu OS üzerinden (system call ile) başlatır. Bundan sonra iki yol vardır.",
        m: 'Kasaya geldin, işini söyledin.' },
      { n: 2, r: "Synchronous (blocking): kontrol user program'a I/O tamamlanınca döner; program Wait ile bekler. Asynchronous (non-blocking): kontrol hemen döner, program çalışmaya devam eder.",
        m: 'Ya kasada sıranı bekliyorsun ya da sıra numarası alıp alışverişe devam ediyorsun.' },
      { n: 3, r: "I/O sürüyor. Synchronous'ta Wait, CPU'yu bir sonraki interrupt'a kadar idle (boşta) bırakır. Asynchronous'ta program çalışmaya devam ediyor.",
        m: 'Kasada hâlâ sıradasın; ya da numaranla alışverişe devam ediyorsun.' },
      { n: 3, done: 1, r: "I/O tamamlanır ve bu bir interrupt (kesme) ile bildirilir.",
        m: 'Sıra sana geldi.' },
      { n: 4, r: "Synchronous'ta kontrol artık user program'a döner. Asynchronous'ta program hiç durmadı.",
        m: 'Kasada işin şimdi görülüyor; diğerinde alışverişin zaten sürüyordu.' }
    ];
    const sx = (s) => 20 + s * 90;
    const bar = (lane, s, y, h, t, cls) =>
      `<g data-k="${lane}${s}${y}" data-s="${s}" class="vx-box vx-h"><rect x="${sx(s)}" y="${y}" width="86" height="${h}" rx="5"/><text class="${cls}" x="${sx(s) + 43}" y="${y + h / 2}">${t}</text></g>`;
    const done = (y) =>
      `<g data-k="done${y}" data-d class="vx-box vx-h"><rect x="${sx(3)}" y="${y}" width="86" height="26" rx="5"/><text class="vx-s" x="${sx(3) + 43}" y="${y + 13}">tamamlandı</text></g>`;
    const lane = (name, ty, py, wait) =>
      `<text class="vx-t" x="200" y="${ty}">${name}</text>` +
      [0, 1, 2, 3].map((s) => bar(ty, s, py, 40, wait && (s === 1 || s === 2) ? 'Wait' : 'Program', 'vx-t')).join('') +
      `<text class="vx-s" x="${sx(0) + 43}" y="${py + 57}">I/O isteği</text>` +
      bar(ty, 1, py + 44, 26, 'I/O sürüyor', 'vx-s') +
      bar(ty, 2, py + 44, 26, 'I/O sürüyor', 'vx-s') + done(py + 44);
    const svg = `<svg class="vx" viewBox="0 0 400 270" role="img" aria-label="Synchronous ve asynchronous I/O zaman çizelgeleri">
      <defs><marker id="vx-ar-io" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M2 1L8 5L2 9" fill="none" stroke="context-stroke" stroke-width="1.5"/></marker></defs>
      ${lane('Synchronous (senkron) I/O', 14, 28, true)}
      ${lane('Asynchronous (asenkron) I/O', 134, 148, false)}
      <line x1="20" y1="248" x2="385" y2="248" class="vx-line" marker-end="url(#vx-ar-io)"/>
      <text class="vx-s" x="200" y="262">zaman</text>
    </svg>`;
    mount(el, opts, svg, S, (s, i) => {
      el.querySelectorAll('.vx-h').forEach((g) => {
        const isDone = g.hasAttribute('data-d');
        const show = isDone ? !!s.done || i > 3 : +g.dataset.s < s.n;
        g.classList.toggle('show', show);
        g.classList.toggle('on', isDone ? !!s.done : (+g.dataset.s === s.n - 1 && !s.done));
      });
    });
  };

  /* DMA: byte başına interrupt ile block başına tek interrupt */
  V['dma-race'] = function (el, opts) {
    const N = 4096;
    const S = [
      { p: 0, a: 0, b: 0, cb: 'yetki verir', ca: 'byte başına interrupt', hi: ['cb'],
        r: "4096 byte'lık bir block aktarılacak. DMA'da CPU, I/O module'ü (G/Ç modülü) memory'ye yazma ya da memory'den okuma ile yetkilendirir.",
        m: 'Koliler hazır: tek tek mi taşıyacaksın, kamyona mı yükleteceksin?' },
      { p: 1, a: 1024, b: 0, cb: 'başka işler yapıyor', ca: 'interrupt işliyor', hi: ['na', 'cb'],
        r: "DMA'da device controller block'u CPU müdahalesi olmadan doğrudan main memory'ye aktarır; CPU başka işler yapabilir. Soldaki her byte için bir interrupt üretir.",
        m: 'Tek tek taşırken hep meşgulsün; kamyon yüklenirken başka işe bakabilirsin.' },
      { p: 2, a: 2048, b: 0, cb: 'başka işler yapıyor', ca: 'interrupt işliyor', hi: ['na'],
        r: "Transfer sürüyor. Solda interrupt sayısı byte sayısıyla birlikte artıyor; DMA'da hâlâ sıfır.",
        m: 'Elle taşımak sürüyor; kamyon yüklenirken sen serbestsin.' },
      { p: 3, a: 3072, b: 0, cb: 'başka işler yapıyor', ca: 'interrupt işliyor', hi: ['na'],
        r: "Transfer sürüyor. CPU, DMA'da hâlâ başka işler yapıyor.",
        m: 'Koliler taşınmaya devam ediyor.' },
      { p: 4, a: 4096, b: 1, cb: 'interrupt işliyor', ca: 'interrupt işliyor', hi: ['na', 'nb'],
        r: "Block bitti: DMA'da block başına yalnızca bir interrupt üretildi; solda 4096 interrupt.",
        m: 'Kamyon varınca tek bir haber geliyor.' }
    ];
    const colm = (k, x, head, sub) =>
      vbox('h' + k, x, 10, 180, 46, head, sub) +
      `<g data-k="c${k}" class="vx-box"><rect x="${x}" y="70" width="180" height="54" rx="6"/><text class="vx-t" x="${x + 90}" y="88">CPU</text><text class="vx-s" data-v="c${k}" x="${x + 90}" y="108"></text></g>` +
      `<text class="vx-s" data-v="t${k}" x="${x + 90}" y="146"></text>` +
      `<rect class="vx-pb" x="${x + 10}" y="158" width="160" height="14" rx="4"/><rect class="vx-pf" data-v="f${k}" x="${x + 10}" y="158" width="0" height="14" rx="4"/>` +
      `<g data-k="n${k}" class="vx-box"><rect x="${x}" y="190" width="180" height="84" rx="6"/><text class="vx-s" x="${x + 90}" y="208">Interrupt sayısı</text><text class="vx-n" data-v="n${k}" x="${x + 90}" y="242">0</text></g>`;
    const svg = `<svg class="vx" viewBox="0 0 400 300" role="img" aria-label="Byte başına interrupt ile DMA karşılaştırması">
      ${colm('a', 10, 'DMA yok', 'byte başına interrupt')}${colm('b', 210, 'DMA', 'block başına interrupt')}
      <text class="vx-s" x="200" y="292">Block: ${N} byte</text>
    </svg>`;
    const q = (s) => el.querySelector(s);
    mount(el, opts, svg, S, (s) => {
      setOn(el, s.hi);
      ['a', 'b'].forEach((k) => {
        const moved = k === 'a' ? s.a : Math.round(s.p / 4 * N);
        q(`[data-v="n${k}"]`).textContent = k === 'a' ? s.a : s.b;
        q(`[data-v="t${k}"]`).textContent = `memory'de: ${moved} / ${N} byte`;
        q(`[data-v="f${k}"]`).setAttribute('width', 160 * s.p / 4);
        q(`[data-v="c${k}"]`).textContent = k === 'a' ? s.ca : s.cb;
      });
    });
  };

  L.visuals = V;
})(window.L = window.L || {});
