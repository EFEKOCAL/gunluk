/*
 * gorsel.js — Anlatımın içindeki koda bağlı animasyonlar.
 *
 * Anlatımda ```gorsel bloğu <div data-gorsel="ad"> üretir; gorunum.js sayfayı çizince L.gorsel(kap) çağrılır.
 * Her şey shadow DOM'da durur: sayfaya metin düğümü eklenmez, ara.js'in konumları ve stiller değişmez.
 *
 * Ekrandaki değerler elle yazılmaz: her aktörün programı bir generator'dır, `yield 'satır'` o satırın önünde durur,
 * bir adım o satırı çalıştırır. Geri gitmek, adımları baştan yeniden çalıştırmaktır.
 * Semafor anlatımdaki gibi hiç negatif olmaz: bekleyen varsa signal değeri artırmaz, bekleyeni uyandırır.
 */
(function (L) {
  'use strict';

  const G = {};          // ad → sahne tanımı
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  /* ---------- benzetim ---------- */
  function kur(sahne, sen) {
    const s = { sem: {}, uyan: [], msg: '', ton: '', son: null, onceki: null, ...sahne.durum(sen) };
    s.ak = {};
    for (const [id, ad, kod, fn] of sahne.aktorler(sen)) {
      const a = s.ak[id] = { id, ad, kod, satir: null, bekler: null };
      a.it = fn(s, a, sen);
      a.satir = a.it.next().value;
    }
    return s;
  }
  function calistir(s, id) {
    const a = s.ak[id];
    if (a.bekler) return;
    s.son = id;
    s.onceki = a.satir;
    s.msg = s.ton = '';
    a.satir = a.it.next().value;
    while (s.uyan.length) { const b = s.uyan.shift(); b.satir = b.it.next().value; }
  }
  const sem = (v) => ({ v, q: [], sahip: null });
  function* bekle(s, a, ad, gecti, takildi) {
    const m = s.sem[ad];
    if (m.v > 0) { m.v--; m.sahip = a.id; s.msg = gecti; return; }
    m.q.push(a.id);
    a.bekler = ad;
    s.msg = takildi;
    s.ton = 'bek';
    yield a.satir;
  }
  function sinyal(s, ad, yoksa) {
    const m = s.sem[ad];
    if (!m.q.length) { m.v++; m.sahip = null; s.msg = yoksa; return; }
    const b = s.ak[m.q.shift()];
    b.bekler = null;
    m.sahip = b.id;
    s.uyan.push(b);
    s.msg = `signal(${ad.replace(/^c(\d)$/, 'chopstick[$1]')}): bekleyen ${b.ad} uyanır. Değer artmaz, hak doğrudan ona geçer.`;
    s.ton = 'uyan';
  }
  /** Senaryonun olaylarını tek tek satır adımlarına açar: ['R1', 'o6'] = R1, o6 satırına gelene ya da takılana kadar. */
  function ac(sahne, sen) {
    const s = kur(sahne, sen), out = [];
    (sen.olay || []).forEach(([id, hedef], o) => {
      for (let i = 0; i < 40; i++) {
        if (s.ak[id].bekler) break;
        calistir(s, id);
        out.push([id, o]);
        if (s.ak[id].satir === hedef) break;
      }
    });
    return out;
  }

  /* ---------- çizim yardımcıları ---------- */
  const yer = (el, x, y, r) => { el.style.transform = `translate(${x}px,${y}px)${r == null ? '' : ` rotate(${r}deg)`}`; };
  const kisi = (id, ad, r = 22) => `<g class="kisi" data-a="${id}"><circle r="${r}"/><text class="k1" y="-3">${ad}</text><text class="k2" y="10"></text></g>`;
  const kutu = (ad, x, y, w, alt) => `<g data-sem="${ad}"><rect class="sk" x="${x}" y="${y}" width="${w}" height="62" rx="8"/>
    <text class="sa" x="${x + 8}" y="${y + 16}">${ad}</text><text class="sv" x="${x + w - 12}" y="${y + 23}"></text>
    <text class="sn" x="${x + 8}" y="${y + 30}">${alt}</text><text class="sq" x="${x + 8}" y="${y + 51}"></text></g>`;
  function semYaz(kok, s, adlar) {
    for (const ad of adlar) {
      const g = kok.querySelector(`[data-sem="${ad}"]`), m = s.sem[ad];
      if (!g) continue;
      g.querySelector('.sv').textContent = m.v;
      g.classList.toggle('sifir', m.v === 0);
      g.classList.toggle('dolu', m.q.length > 0);
      g.querySelector('.sq').textContent = m.q.length ? 'uyuyan: ' + m.q.map((q) => s.ak[q].ad).join(', ') : 'uyuyan yok';
    }
  }
  function kisiYaz(kok, s, durum) {
    for (const a of Object.values(s.ak)) {
      const g = kok.querySelector(`[data-a="${a.id}"]`), [ad, sinif] = durum(a);
      g.setAttribute('class', `kisi ${sinif}${s.son === a.id ? ' son' : ''}`);
      g.querySelector('.k2').textContent = ad;
    }
  }

  /* ---------- 1. sınırlı tampon ---------- */
  const N = 3, GX = (i) => 134 + i * 46;
  const uretY = (sen, id) => (sen.iki ? (id === 'U1' ? 50 : 118) : 84);
  function koy(s, a) {
    const eski = s.tampon[s.in];
    if (eski) { s.esya[eski] = ['kayip', s.in]; s.msg = `Aynı göze yazdı: ${eski} numaralı öğe ezildi ve kayboldu!`; s.ton = 'kotu'; } else s.msg = `${a.ad} ${a.el} numaralı öğeyi ${s.in}. göze koyar.`;
    s.tampon[s.in] = a.el;
    s.esya[a.el] = ['goz', s.in];
    a.el = null;
  }
  function* uretici(s, a, sen) {
    const E = () => bekle(s, a, 'empty', 'Boş göz var: empty 1 azalır, üretici geçer.',
      s.sem.mutex.sahip === a.id ? 'Boş göz yok, üretici uyur. Ama mutex hâlâ onun elinde!' : 'Boş göz yok (empty = 0): üretici burada uyur.');
    const M = () => bekle(s, a, 'mutex', 'mutex 1 → 0: üretici tampona tek başına girer.', 'mutex başkasında: üretici uyur.');
    for (;;) {
      yield 'u1';
      a.el = ++s.no;
      s.esya[a.el] = ['el', a.id];
      s.msg = `${a.ad} ${a.el} numaralı öğeyi üretir. Tampona henüz dokunmadı.`;
      if (sen.ters) { yield 'u3'; yield* M(); yield 'u2'; yield* E(); } else { yield 'u2'; yield* E(); if (!sen.iki) { yield 'u3'; yield* M(); } }
      yield 'u4';
      koy(s, a);
      if (sen.iki) {
        yield 'u4b';
        const p = s.in;
        s.in = (p + 1) % N;
        s.msg = s.tampon[p] ? `in ilerler, şimdi ${s.in}.` : `in bir daha ilerler ve ${s.in} olur. ${p}. göz boş kaldı ama birazdan "dolu" sayılacak.`;
      } else s.in = (s.in + 1) % N;
      const bosalt = () => sinyal(s, 'mutex', 'mutex 0 → 1: tampon yine serbest.');
      if (!sen.iki && !sen.sinyalTers) { yield 'u5'; bosalt(); }
      yield 'u6';
      sinyal(s, 'full', 'full 1 artar: "bir göz daha doldu".');
      if (sen.sinyalTers) { yield 'u5'; bosalt(); }
    }
  }
  function* tuketici(s, a) {
    for (;;) {
      yield 't1';
      yield* bekle(s, a, 'full', 'Dolu göz var: full 1 azalır, tüketici geçer.', 'Dolu göz yok (full = 0): tüketici burada uyur.');
      yield 't2';
      yield* bekle(s, a, 'mutex', 'mutex 1 → 0: tüketici tampona tek başına girer.', 'mutex başkasında: tüketici uyur.');
      yield 't3';
      a.el = s.tampon[s.out];
      s.esya[a.el] = ['el', a.id];
      s.tampon[s.out] = 0;
      s.msg = `Tüketici ${s.out}. gözden ${a.el} numaralı öğeyi alır.`;
      s.out = (s.out + 1) % N;
      yield 't4';
      sinyal(s, 'mutex', 'mutex 0 → 1: tampon yine serbest.');
      yield 't5';
      sinyal(s, 'empty', 'empty 1 artar: "bir göz daha boşaldı".');
      yield 't6';
      s.esya[a.el] = ['bitti', a.id];
      s.msg = `Tüketici ${a.el} numaralı öğeyi kullanır.`;
      a.el = null;
    }
  }
  G['sinirli-tampon'] = {
    ad: 'Sınırlı tampon: kod çalıştıkça tampon nasıl değişir?',
    durum: (sen) => {
      const k = sen.dolu || 0, s = { tampon: [0, 0, 0], esya: {}, no: k, in: k % N, out: 0 };
      for (let i = 0; i < k; i++) { s.tampon[i] = i + 1; s.esya[i + 1] = ['goz', i]; }
      s.sem = { empty: sem(N - k), full: sem(k), mutex: sem(1) };
      return s;
    },
    aktorler: (sen) => [...(sen.iki ? [['U1', 'Ü1', 'u', uretici], ['U2', 'Ü2', 'u', uretici]] : [['U', 'Üretici', 'u', uretici]]), ...(sen.iki ? [] : [['T', 'Tüketici', 't', tuketici]])],
    kod: (sen) => {
      const e = ['u2', 'wait(empty);', 'boş göz var mı?'], m = ['u3', 'wait(mutex);', 'tampona gir'];
      const u = [['u1', '/* öğe üret */'], ...(sen.ters ? [m, e] : sen.iki ? [e] : [e, m]),
        ...(sen.iki ? [['u4', 'buffer[in] = öğe;', 'tampona ekle'], ['u4b', 'in = (in + 1) % n;']] : [['u4', '/* tampona ekle */']]),
        ...(sen.iki || sen.sinyalTers ? [] : [['u5', 'signal(mutex);']]), ['u6', 'signal(full);', 'bir göz doldu'], ...(sen.sinyalTers ? [['u5', 'signal(mutex);']] : [])];
      const t = [['t1', 'wait(full);', 'dolu göz var mı?'], ['t2', 'wait(mutex);', 'tampona gir'], ['t3', '/* tampondan al */'], ['t4', 'signal(mutex);'], ['t5', 'signal(empty);', 'bir göz boşaldı'], ['t6', '/* öğeyi kullan */']];
      return sen.iki ? [['Üretici (mutex silinmiş)', u]] : [[sen.ters ? 'Üretici (wait sırası ters!)' : 'Üretici', u], ['Tüketici', t]];
    },
    senaryolar: [
      { ad: 'Bir tur', anlat: 'Tampon boş, n = 3. Önce üretici, sonra tüketici birer tur döner.', olay: [['U', 'u1'], ['T', 't1']] },
      { ad: 'Tampon dolu', dolu: 3, anlat: 'Üç göz de dolu. Üretici 4. öğeyle gelir.', olay: [['U', 'u4'], ['T', 't1'], ['U', 'u1']],
        sor: { 0: ['Üretici hangi satırda takılır?', ['wait(empty)', 'wait(mutex)'], 0, 'Boş göz yok, yani empty = 0. mutex\'e hiç ulaşamaz.'],
          1: ['Tüketicinin hangi satırı üreticiyi uyandırır?', ['signal(mutex)', 'signal(empty)'], 1, 'Üretici empty kuyruğunda uyuyor, onu yalnız signal(empty) uyandırır.'] } },
      { ad: 'Tampon boş', anlat: 'Bu kez tüketici önce gelir, ama alacak öğe yok.', olay: [['T', 't2'], ['U', 'u1'], ['T', 't1']],
        sor: { 1: ['Üreticinin hangi satırı tüketiciyi uyandırır?', ['signal(full)', 'signal(mutex)'], 0, 'Tüketici full kuyruğunda uyuyor.'] } },
      { ad: 'Ters sıra', dolu: 3, ters: 1, kotu: 1, anlat: 'Tampon dolu ve üretici önce mutex\'i, sonra empty\'yi bekliyor.', olay: [['U', 'u4'], ['T', 't3']],
        sor: { 1: ['Tüketici tampondan öğe alabilir mi?', ['Evet, tampon dolu', 'Hayır'], 1, 'wait(full)\'dan geçer ama mutex uyuyan üreticide. İkisi de birbirini bekler.'] },
        son: 'Kilitlenme: üretici empty\'yi, tüketici mutex\'i bekliyor. İkisini de uyandıracak kimse yok.' },
      { ad: 'mutex yok', iki: 1, kotu: 1, anlat: 'İki üretici var ve mutex satırları silinmiş. "Tampona ekle" aslında iki satırdır.', olay: [['U1', 'u4'], ['U2', 'u4'], ['U1', 'u4b'], ['U2', 'u4b'], ['U1', 'u1'], ['U2', 'u1']],
        sor: { 3: ['Ü2 hangi göze yazacak?', ['0. göze', '1. göze'], 0, 'Ü1 henüz in\'i ilerletmedi; ikisi de in = 0 görüyor.'] },
        son: 'full = 2 diyor ama tamponda tek öğe var. empty ve full yer sayar, aynı göze yazmayı engellemez; onu mutex engeller.' },
      { ad: 'Kendin dene', serbest: 1, anlat: 'Sırayı sen seç. Tamponu doldurmayı ve üreticiyi uyutmayı dene.' },
    ],
    svg: (sen) => `<svg viewBox="0 0 360 236" role="img" aria-label="Üretici, üç gözlü tampon, tüketici ve üç semafor">
      <rect class="cer" x="104" y="54" width="152" height="60" rx="10"/><text class="kil" x="180" y="46"></text>
      ${[0, 1, 2].map((i) => `<rect class="goz" x="${GX(i) - 20}" y="64" width="40" height="40" rx="6"/>`).join('')}
      <g class="im" data-in><text y="0">in ↑</text></g><g class="im" data-out><text y="0">out ↑</text></g>
      ${sen.iki ? kisi('U1', 'Ü1') + kisi('U2', 'Ü2') : kisi('U', 'Üretici', 28) + kisi('T', 'Tüketici', 28)}
      ${kutu('empty', 8, 164, 108, 'boş göz')}${kutu('full', 126, 164, 108, 'dolu göz')}${sen.iki ? '' : kutu('mutex', 244, 164, 108, 'tek kişi')}
      <g data-esya></g></svg>`,
    ciz(kok, s, sen) {
      for (const a of Object.values(s.ak)) yer(kok.querySelector(`[data-a="${a.id}"]`), a.kod === 'u' ? 40 : 320, uretY(sen, a.id));
      kisiYaz(kok, s, (a) => (a.bekler ? ['uyuyor', 'bek'] : s.sem.mutex.sahip === a.id ? ['içeride', 'iyi'] : ['', '']));
      semYaz(kok, s, ['empty', 'full', 'mutex']);
      const sahip = s.sem.mutex.sahip;
      kok.querySelector('.cer').classList.toggle('on', !!sahip);
      kok.querySelector('.kil').textContent = sen.iki ? 'kilit yok' : sahip ? `kilitli: ${s.ak[sahip].ad}` : 'tampon serbest';
      yer(kok.querySelector('[data-in]'), GX(s.in), 130);
      yer(kok.querySelector('[data-out]'), GX(s.out), s.in === s.out ? 144 : 130);
      const g = kok.querySelector('[data-esya]');
      for (const [no, [nerede, x]] of Object.entries(s.esya)) {
        let e = g.querySelector(`[data-no="${no}"]`);
        if (!e) {
          g.insertAdjacentHTML('beforeend', `<g class="esya" data-no="${no}"><circle r="13"/><text y="4.5">${no}</text></g>`);
          e = g.lastElementChild;
        }
        e.setAttribute('class', 'esya ' + nerede);
        if (nerede === 'goz') yer(e, GX(x), 84);
        else if (nerede === 'kayip') yer(e, GX(x), 22);
        else { const u = x[0] === 'U'; yer(e, u ? 78 : 282, u ? uretY(sen, x) - 22 : 62); }
      }
      g.querySelectorAll('.esya').forEach((e) => { if (!s.esya[e.dataset.no]) e.remove(); });
    },
  };

  /* Aynı başlangıç ve aynı CPU sırası, iki kod. sira: her harf "sıra bu kişide, bir satır çalıştırır" demektir. */
  const KARSI = {
    'sira-karsilastirma': {
      ad: 'Aynı olaylar, iki farklı sıra', sahne: 'sinirli-tampon',
      secenek: [
        { ad: 'wait sırası', dolu: 3, anlat: 'Tampon dolu. Fark yalnızca üreticinin iki wait satırında. İki tarafta da CPU sırası aynı.',
          sira: 'UUUTTTTTTUUUU',
          yan: [['Doğru: önce empty, sonra mutex', {}, 'Üretici uyurken elinde mutex yoktu. Tüketici girebildi, yer açtı ve onu uyandırdı.', 'iyi'],
            ['Ters: önce mutex, sonra empty', { ters: 1 }, 'Kilitlenme (deadlock): üretici mutex\'i tutarak uyudu. Onu uyandıracak tüketici de o mutex\'i bekliyor.', 'kotu']],
          sor: [3, 'Üretici iki tarafta da uyudu. Tüketici hangisinde tampona girebilir?', ['Solda (doğru sıra)', 'Sağda (ters sıra)', 'İkisinde de'], 0, 'Solda mutex = 1, yani boşta. Sağda mutex = 0, çünkü uyuyan üreticinin elinde kaldı.'] },
        { ad: 'signal sırası', dolu: 0, anlat: 'Tampon boş ve tüketici önce gelmiş. Bu kez üreticinin iki signal satırı yer değiştiriyor.',
          sira: 'TUUUUUTUTTTTT',
          yan: [['Alışılmış: önce mutex, sonra full', {}, 'Tüketici öğeyi aldı ve turunu bitirdi.', 'iyi'],
            ['Ters: önce full, sonra mutex', { sinyalTers: 1 }, 'Yine kilitlenme yok. Tüketici mutex\'i kısa süre bekledi, o kadar.', 'iyi']],
          sor: [6, 'signal satırları ters olunca kilitlenme olur mu?', ['Evet', 'Hayır'], 1, 'signal kimseyi uyutmaz. Üretici durmadan sonraki satıra geçer ve mutex\'i mutlaka bırakır.'] },
      ],
    },
  };
  /** Bir tarafı k adım çalıştırır. Turunu bitiren ya da uyuyan kişiye sıra gelirse satır çalışmaz. */
  function yanKos(sahne, sen, sira, k) {
    const s = kur(sahne, sen);
    for (const id of sira.slice(0, k)) {
      const a = s.ak[id];
      if (a.bekler || a.bitti) {
        s.son = id;
        s.onceki = null;
        s.ton = a.bekler ? 'bek' : '';
        s.msg = a.bekler ? `${a.ad} uyuyor (${a.bekler} bekliyor): sıra gelse de satır çalışmaz.` : `${a.ad} turunu bitirmişti.`;
        continue;
      }
      calistir(s, id);
      if (!a.bekler && /1$/.test(a.satir)) a.bitti = 1;
    }
    return s;
  }

  /* ---------- 2. okuyucular–yazarlar ---------- */
  function* okuyucu(s, a) {
    const M = () => bekle(s, a, 'mutex', `${a.ad} mutex'i alır: sayaca tek başına dokunacak.`, `mutex başkasında: ${a.ad} daha ilk satırda uyur.`);
    for (;;) {
      yield 'o1'; yield* M();
      yield 'o2'; s.rc++; s.msg = `read_count ${s.rc} olur.`;
      yield 'o3';
      if (s.rc === 1) {
        s.msg = `${a.ad} ilk okuyucu: kapıyı yazarlara kapatması gerekiyor.`;
        yield 'o4';
        yield* bekle(s, a, 'rw_mutex', `${a.ad} rw_mutex'i okuyucular adına alır.`, `İçeride yazar var: ${a.ad} uyur. mutex'i bırakmadığına dikkat et!`);
      } else s.msg = `${a.ad} ilk değil: rw_mutex'e hiç uğramaz.`;
      yield 'o5'; a.icerde = 1; sinyal(s, 'mutex', `mutex bırakıldı. ${a.ad} içeride.`);
      yield 'o6'; s.msg = `${a.ad} okumasını bitirir.`;
      yield 'o7'; yield* M();
      yield 'o8'; s.rc--; s.msg = `read_count ${s.rc} olur.`;
      yield 'o9';
      if (s.rc === 0) {
        s.msg = `${a.ad} son okuyucu: kapıyı açması gerekiyor.`;
        yield 'o10'; sinyal(s, 'rw_mutex', 'rw_mutex 0 → 1: kapı herkese açık.');
      } else s.msg = `${a.ad} son değil: içeride hâlâ ${s.rc} okuyucu var, kapı kapalı kalır.`;
      yield 'o11'; a.icerde = 0; sinyal(s, 'mutex', `${a.ad} çıktı.`);
    }
  }
  function* yazar(s, a) {
    for (;;) {
      yield 'y1'; yield* bekle(s, a, 'rw_mutex', 'Yazar rw_mutex\'i alır ve içeri tek başına girer.', 'rw_mutex dolu: yazar uyur.');
      yield 'y2'; s.msg = 'Yazar yazmasını bitirir.';
      yield 'y3'; sinyal(s, 'rw_mutex', 'rw_mutex 0 → 1: yazar çıktı.');
    }
  }
  G['okuyucu-yazar'] = {
    ad: 'Okuyucular–yazarlar: kapıyı kim kapatır, kim açar?',
    durum: () => ({ sem: { mutex: sem(1), rw_mutex: sem(1) }, rc: 0 }),
    aktorler: () => [['R1', 'R1', 'o', okuyucu], ['R2', 'R2', 'o', okuyucu], ['R3', 'R3', 'o', okuyucu], ['W', 'W', 'y', yazar]],
    kod: () => [['Okuyucu', [['o1', 'wait(mutex);'], ['o2', 'read_count++;'], ['o3', 'if (read_count == 1)', 'ilk mi?'], ['o4', '  wait(rw_mutex);', 'kapat'], ['o5', 'signal(mutex);'], ['o6', '/* okuma yapılır */'],
      ['o7', 'wait(mutex);'], ['o8', 'read_count--;'], ['o9', 'if (read_count == 0)', 'son mu?'], ['o10', '  signal(rw_mutex);', 'aç'], ['o11', 'signal(mutex);']]],
    ['Yazar', [['y1', 'wait(rw_mutex);'], ['y2', '/* yazma yapılır */'], ['y3', 'signal(rw_mutex);']]]],
    senaryolar: [
      { ad: 'Okuyucular içeride', anlat: 'R1 ve R2 okurken yazar W gelir.', olay: [['R1', 'o6'], ['R2', 'o6'], ['W', 'y2'], ['R1', 'o1'], ['R2', 'o1'], ['W', 'y1']],
        sor: { 1: ['R2 rw_mutex\'i bekler mi?', ['Evet', 'Hayır'], 1, 'read_count 2 olur, if tutmaz. Kapıyı R1 zaten okuyucular adına aldı.'],
          3: ['R1 çıkınca yazar girebilir mi?', ['Evet', 'Hayır'], 1, 'R2 hâlâ içeride. Kapıyı yalnız son okuyucu açar.'] } },
      { ad: 'Yazar içeride', anlat: 'W yazarken üç okuyucu birden gelir.', olay: [['W', 'y2'], ['R1', 'o6'], ['R2', 'o6'], ['R3', 'o6'], ['W', 'y1'], ['R1', 'o6'], ['R2', 'o6'], ['R3', 'o6']],
        sor: { 2: ['R2 nerede takılır?', ['rw_mutex\'te', 'mutex\'te'], 1, 'R1 rw_mutex\'te uyurken mutex\'i elinde tutuyor. Yani 1 okuyucu rw_mutex\'te, n−1 okuyucu mutex\'te.'] } },
      { ad: 'Yazar aç kalır', kotu: 1, anlat: 'Okuyucular sürekli birbirinin yerine geliyor.', olay: [['R1', 'o6'], ['W', 'y2'], ['R2', 'o6'], ['R1', 'o1'], ['R3', 'o6'], ['R2', 'o1'], ['R1', 'o6'], ['R3', 'o1']],
        son: 'read_count hiç 0 olmadı, W hâlâ uyuyor. Böyle sürerse sonsuza kadar bekler: açlık (starvation).' },
      { ad: 'Kendin dene', serbest: 1, anlat: 'Sırayı sen seç. Yazarı içeri sokmanın yolunu bul.' },
    ],
    svg: () => `<svg viewBox="0 0 360 236" role="img" aria-label="Dışarısı, verinin bulunduğu oda ve semafor kuyrukları">
      <text class="bas" x="42" y="16">dışarıda</text><text class="bas" x="235" y="16" data-oda></text>
      <rect class="cer" x="118" y="24" width="234" height="96" rx="10"/><text class="veri" x="235" y="112">ortak veri</text>
      <rect class="kapi" x="114" y="50" width="8" height="44" rx="3"/>
      ${kutu('mutex', 8, 138, 118, 'sayacı korur')}${kutu('rw_mutex', 134, 138, 118, 'veriyi korur')}
      <g><rect class="sk" x="260" y="138" width="92" height="62" rx="8"/><text class="sa" x="268" y="154">read_count</text><text class="sv" x="306" y="188" data-rc style="text-anchor:middle"></text></g>
      <text class="bas" x="180" y="224" data-sahip></text>
      ${kisi('R1', 'R1', 21)}${kisi('R2', 'R2', 21)}${kisi('R3', 'R3', 21)}${kisi('W', 'W', 21)}</svg>`,
    ciz(kok, s) {
      const YER = { R1: [24, 46], R2: [68, 46], R3: [24, 96], W: [68, 96] }, ODA = { R1: 160, R2: 210, R3: 260, W: 310 };
      const yaziyor = s.ak.W.satir === 'y2' || s.ak.W.satir === 'y3';
      for (const a of Object.values(s.ak)) {
        const ic = a.id === 'W' ? yaziyor : a.icerde;
        yer(kok.querySelector(`[data-a="${a.id}"]`), ...(ic ? [ODA[a.id], 62] : YER[a.id]));
      }
      kisiYaz(kok, s, (a) => (a.bekler ? ['uyuyor', 'bek'] : a.id === 'W' && yaziyor ? ['yazar', 'yaz'] : a.icerde ? ['okur', 'iyi'] : ['', '']));
      semYaz(kok, s, ['mutex', 'rw_mutex']);
      const kapali = s.sem.rw_mutex.v === 0, m = s.sem.mutex.sahip;
      kok.querySelector('.kapi').classList.toggle('on', kapali);
      kok.querySelector('.cer').classList.toggle('on', kapali);
      kok.querySelector('[data-oda]').textContent = yaziyor ? 'yazar tek başına' : kapali ? 'kapı yazarlara kapalı' : 'oda boş, kapı açık';
      kok.querySelector('[data-rc]').textContent = s.rc;
      kok.querySelector('[data-sahip]').textContent = m ? `mutex şu an ${m}'${m === 'R3' ? 'te' : 'de'}` : 'mutex serbest';
    },
  };

  /* ---------- 3–4. filozoflar ---------- */
  // Numaralar saat yönünün tersine: masaya bakan filozof i'nin SOL eli chopstick[i] tarafına düşer.
  const MX = 180, MY = 112, F5 = [0, 1, 2, 3, 4];
  const aci = (i) => -90 - 72 * i;
  const nokta = (d, r) => [MX + r * Math.cos((d * Math.PI) / 180), MY + r * Math.sin((d * Math.PI) / 180)];
  const masa = (alt, h) => `<svg viewBox="0 0 360 ${h}" role="img" aria-label="Yuvarlak masada beş filozof ve beş çubuk">
      <circle class="masa" cx="${MX}" cy="${MY}" r="58"/>
      ${F5.map((i) => `<path class="ok" data-ok="${i}" marker-end="url(#g-ok)"/>`).join('')}
      ${F5.map((i) => `<g class="cubuk" data-c="${i}"><rect x="-15" y="-2.5" width="30" height="5" rx="2.5"/></g>`).join('')}
      ${F5.map((i) => { const [x, y] = nokta(aci(i) + 36, 22); return `<text class="cn" x="${x}" y="${y + 3}">${i}</text>`; }).join('')}
      ${F5.map((i) => kisi('F' + i, 'F' + i)).join('')}${alt}
      <defs><marker id="g-ok" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M1 1L9 5L1 9z"/></marker></defs></svg>`;
  /** kimde[c]: çubuk c'yi tutan filozof (ya da -1); bekledigi[i]: filozof i'nin beklediği filozof (ya da -1). */
  function masaCiz(kok, s, kimde, bekledigi, durum) {
    F5.forEach((i) => {
      yer(kok.querySelector(`[data-a="F${i}"]`), ...nokta(aci(i), 88));
      const f = kimde[i], sol = f === i;
      const d = f < 0 ? aci(i) + 36 : aci(f) + (sol ? 19 : -19);
      yer(kok.querySelector(`[data-c="${i}"]`), ...nokta(d, f < 0 ? 48 : 60), d);
      kok.querySelector(`[data-c="${i}"]`).classList.toggle('on', f >= 0);
      const ok = kok.querySelector(`[data-ok="${i}"]`), j = bekledigi[i];
      ok.classList.toggle('on', j >= 0);
      if (j >= 0) {
        const [x1, y1] = nokta(aci(i), 88), [x2, y2] = nokta(aci(j), 88), u = Math.hypot(x2 - x1, y2 - y1), k = 26 / u;
        const [ox, oy] = [(x1 + x2) / 2 - MX, (y1 + y2) / 2 - MY], b = 30 / Math.hypot(ox, oy);
        const [cx, cy] = [(x1 + x2) / 2 + ox * b, (y1 + y2) / 2 + oy * b];
        ok.setAttribute('d', `M${x1 + (x2 - x1) * k * 0.8 + ox * b * 0.35} ${y1 + (y2 - y1) * k * 0.8 + oy * b * 0.35}Q${cx} ${cy} ${x2 - (x2 - x1) * k * 0.8 + ox * b * 0.35} ${y2 - (y2 - y1) * k * 0.8 + oy * b * 0.35}`);
      }
    });
    kisiYaz(kok, s, durum);
  }
  const dizi = (ad, y) => `<text class="sa" x="16" y="${y + 17}">${ad}</text>${F5.map((i) => `<g data-d="${i}"><rect class="sk" x="${134 + i * 42}" y="${y}" width="36" height="26" rx="5"/><text class="dv" x="${152 + i * 42}" y="${y + 18}"></text><text class="cn" x="${152 + i * 42}" y="${y + 38}">${i}</text></g>`).join('')}`;
  const diziYaz = (kok, deger) => F5.forEach((i) => {
    const g = kok.querySelector(`[data-d="${i}"]`), [t, k] = deger(i);
    g.querySelector('.dv').textContent = t;
    g.setAttribute('class', k);
  });

  const ELDE = ["F0'da", "F1'de", "F2'de", "F3'te", "F4'te"];
  function* filozof(s, a, sen) {
    const i = +a.id[1], sol = i, sag = (i + 1) % 5;
    const [ilk, son] = sen.asim && i % 2 === 0 ? [sag, sol] : [sol, sag];
    const al = (c) => bekle(s, a, 'c' + c, `${a.ad} ${c} numaralı çubuğu alır (${c === sol ? 'solundaki' : 'sağındaki'}).`, `${c} numaralı çubuk ${ELDE[s.sem['c' + c].sahip?.[1]]}: ${a.ad} uyur.${a.elde ? ' Elindeki çubuğu bırakmaz.' : ''}`);
    for (;;) {
      if (sen.oda) { yield 'r1'; yield* bekle(s, a, 'room', `${a.ad} masaya oturur, room 1 azalır.`, `Masada 4 kişi var: ${a.ad} kapıda uyur, hiç çubuk almaz.`); }
      yield 's1'; a.ac = 1; yield* al(ilk); a.elde = 1;
      yield 's2'; yield* al(son); a.yer = 1;
      yield 's3'; s.msg = `${a.ad} yemeğini bitirir.`;
      yield 's4'; a.yer = a.ac = 0; sinyal(s, 'c' + ilk, `${ilk} numaralı çubuk masaya döner.`);
      yield 's5'; a.elde = 0; sinyal(s, 'c' + son, `${son} numaralı çubuk masaya döner.`);
      if (sen.oda) { yield 'r2'; sinyal(s, 'room', `${a.ad} masadan kalkar, room 1 artar.`); }
      yield 's6'; s.msg = `${a.ad} düşünür.`;
    }
  }
  const hepsi = (h) => F5.map((i) => ['F' + i, h]);
  G['filozof-semafor'] = {
    ad: 'Filozoflar: beş kişi, beş çubuk',
    durum: () => ({ sem: { ...Object.fromEntries(F5.map((i) => ['c' + i, sem(1)])), room: sem(4) } }),
    aktorler: () => F5.map((i) => ['F' + i, 'F' + i, 'f', filozof]),
    kod: (sen) => [[sen.oda ? 'Filozof i (room = 4)' : sen.asim ? 'Filozof i (asimetrik)' : 'Filozof i', [
      ...(sen.asim ? [['', '// tek i:  ilk = sol, son = sağ'], ['', '// çift i: ilk = sağ, son = sol']] : []),
      ...(sen.oda ? [['r1', 'wait(room);', 'masada yer var mı?']] : []),
      ...(sen.asim ? [['s1', 'wait(chopstick[ilk]);'], ['s2', 'wait(chopstick[son]);']] : [['s1', 'wait(chopstick[i]);', 'sol'], ['s2', 'wait(chopstick[(i+1)%5]);', 'sağ']]),
      ['s3', '/* bir süre ye */'],
      ...(sen.asim ? [['s4', 'signal(chopstick[ilk]);'], ['s5', 'signal(chopstick[son]);']] : [['s4', 'signal(chopstick[i]);'], ['s5', 'signal(chopstick[(i+1)%5]);']]),
      ...(sen.oda ? [['r2', 'signal(room);']] : []), ['s6', '/* bir süre düşün */']]]],
    senaryolar: [
      { ad: 'Komşu bekler', anlat: 'F0 yemeğe başlar, komşusu F1 acıkır.', olay: [['F0', 's3'], ['F1', 's2'], ['F0', 's1'], ['F1', 's3']],
        sor: { 1: ['F1 hangi çubukta takılır?', ['1 numaralı (solu)', '2 numaralı (sağı)'], 0, '1 numaralı çubuk F0 ile F1\'in ortasında ve F0\'ın elinde.'] } },
      { ad: 'Kilitlenme', kotu: 1, anlat: 'Beşi de aynı anda acıkır ve önce solundaki çubuğu alır.', olay: [...hepsi('s2'), ...hepsi('s3')],
        sor: { 5: ['Şimdi biri yiyebilir mi?', ['Evet, en az biri', 'Hayır, hiçbiri'], 1, 'Masada çubuk kalmadı. Herkesin sağındaki çubuk komşusunun elinde.'] },
        son: 'Oklar bir halka oluşturdu: herkes komşusunu bekliyor. Bu döngüsel beklemedir ve kilitlenmedir (deadlock).' },
      { ad: 'Çare: en çok 4 kişi', oda: 1, anlat: 'room = 4. Beşi de gelir ama masaya dört kişi oturabilir.', olay: [...hepsi('s2'), ['F0', 's3'], ['F1', 's3'], ['F2', 's3'], ['F3', 's3'], ['F3', 's6']],
        sor: { 8: ['F3 yiyebilir mi?', ['Evet', 'Hayır'], 0, 'F4 kapıda uyuduğu için 4 numaralı çubuk boşta.'] },
        son: 'F3 yedi ve kalktı: hem F2 çubuğunu aldı hem F4 masaya oturdu. Halka kapanamadı.' },
      { ad: 'Çare: asimetrik', asim: 1, anlat: 'Tek numaralılar önce solu, çift numaralılar önce sağı alır.', olay: [...hepsi('s2'), ['F0', 's3'], ['F2', 's3'], ['F2', 's6']],
        sor: { 1: ['F1 ilk çubuğunu (1 numara) alabilir mi?', ['Evet', 'Hayır'], 1, 'F0 önce sağını, yani 1 numarayı aldı. F1 eli boş bekler, kimseyi engellemez.'] },
        son: 'F1 ve F3 elleri boş bekledi. Bu yüzden F2 iki çubuğu da buldu ve halka oluşmadı.' },
      { ad: 'Kendin dene', serbest: 1, anlat: 'Sırayı sen seç. Kilitlenmeyi kendin oluşturmayı dene.' },
    ],
    svg: (sen) => masa(dizi('chopstick', 222) + (sen.oda ? '<text class="sa" x="16" y="22">room</text><text class="sv" x="60" y="25" data-room></text>' : ''), 266),
    ciz(kok, s, sen) {
      const kimde = F5.map((c) => (s.sem['c' + c].sahip ? +s.sem['c' + c].sahip[1] : -1));
      masaCiz(kok, s, kimde, F5.map((i) => { const b = s.ak['F' + i].bekler; return b && b !== 'room' ? kimde[b[1]] : -1; }),
        (a) => (a.bekler ? ['uyuyor', 'bek'] : a.yer ? ['yiyor', 'iyi'] : a.elde || a.ac ? ['aç', 'ac'] : ['düşünür', '']));
      diziYaz(kok, (i) => [s.sem['c' + i].v, s.sem['c' + i].v ? '' : 'sifir']);
      if (sen.oda) kok.querySelector('[data-room]').textContent = s.sem.room.v;
    },
  };

  /* monitör: aynı anda tek filozof içeride (s.mon). signal eden devam eder, uyanan monitör boşalınca girer. */
  const DURUM = { T: 'THINKING', H: 'HUNGRY', E: 'EATING' };
  function* gir(s, a) {
    if (s.mon === null) { s.mon = a.id; s.msg = `${a.ad} monitöre girer.`; return; }
    s.giris.push(a.id);
    a.bekler = 'giriş';
    s.msg = `Monitörde ${s.mon} var: ${a.ad} girişte bekler.`;
    s.ton = 'bek';
    yield a.satir;
  }
  function cik(s) {
    const id = s.acil.shift() || s.giris.shift() || null;
    s.mon = id;
    if (id) { s.ak[id].bekler = null; s.uyan.push(s.ak[id]); }
  }
  function* test(s, k) {
    const l = (k + 4) % 5, r = (k + 1) % 5;
    yield 'm1';
    const neden = s.st[k] !== 'H' ? `F${k} aç değil` : s.st[l] === 'E' ? `sol komşusu F${l} yiyor` : s.st[r] === 'E' ? `sağ komşusu F${r} yiyor` : '';
    if (neden) { s.msg = `test(${k}): ${neden}. Bir şey değişmez.`; return; }
    s.msg = `test(${k}): F${k} aç ve iki komşusu da yemiyor.`;
    yield 'm2'; s.st[k] = 'E'; s.msg = `state[${k}] = EATING. İki çubuk da artık F${k}'${['ın', 'in', 'nin', 'ün', 'ün'][k]}.`;
    yield 'm3';
    if (s.self[k]) { s.self[k] = 0; s.acil.push('F' + k); s.ak['F' + k].bekler = 'monitör'; s.msg = `self[${k}].signal(): F${k} uyanır, monitör boşalınca devam edecek.`; s.ton = 'uyan'; } else s.msg = `self[${k}].signal(): bekleyen yok, etkisiz.`;
  }
  function* filozofM(s, a) {
    const i = +a.id[1];
    for (;;) {
      yield 'c1'; yield* gir(s, a);
      yield 'p1'; s.st[i] = 'H'; s.msg = `state[${i}] = HUNGRY.`;
      yield 'p2'; s.msg = `${a.ad} kendini sınar: test(${i}).`; yield* test(s, i);
      yield 'p3';
      if (s.st[i] !== 'E') {
        s.msg = `${a.ad} yiyemiyor.`;
        yield 'p4'; s.self[i] = 1; a.bekler = `self[${i}]`; s.msg = `${a.ad} self[${i}]'de uyur ve monitörü bırakır. Eli boş, hiçbir çubuğu tutmuyor.`; s.ton = 'bek'; cik(s);
        yield 'p4';
      } else s.msg = `${a.ad} yiyebilir: beklemeden monitörden çıkar.`;
      cik(s);
      yield 'c2'; s.msg = `${a.ad} yemeğini bitirir.`;
      yield 'c3'; yield* gir(s, a);
      yield 'd1'; s.st[i] = 'T'; s.msg = `state[${i}] = THINKING: çubuklar serbest.`;
      yield 'd2'; s.msg = `${a.ad} sol komşusunu sınar: test(${(i + 4) % 5}).`; yield* test(s, (i + 4) % 5);
      yield 'd3'; s.msg = `${a.ad} sağ komşusunu sınar: test(${(i + 1) % 5}).`; yield* test(s, (i + 1) % 5);
      yield 'd4'; s.msg = `${a.ad} monitörden çıkar.`; cik(s);
    }
  }
  G['filozof-monitor'] = {
    ad: 'Filozoflar, monitör: iki çubuğu birden al ya da uyu',
    durum: () => ({ st: ['T', 'T', 'T', 'T', 'T'], self: [0, 0, 0, 0, 0], mon: null, giris: [], acil: [] }),
    aktorler: () => F5.map((i) => ['F' + i, 'F' + i, 'f', filozofM]),
    kod: () => [['Filozof i', [['c1', 'pickup(i);'], ['c2', '/* YE */'], ['c3', 'putdown(i);']]],
      ['pickup(i)', [['p1', 'state[i] = HUNGRY;'], ['p2', 'test(i);', 'kendimi sına'], ['p3', 'if (state[i] != EATING)'], ['p4', '  self[i].wait();', 'uyu']]],
      ['putdown(i)', [['d1', 'state[i] = THINKING;'], ['d2', 'test((i + 4) % 5);', 'sol komşu'], ['d3', 'test((i + 1) % 5);', 'sağ komşu'], ['d4', '}']]],
      ['test(k)', [['m1', 'if (k aç && komşuları yemiyor) {'], ['m2', '  state[k] = EATING;'], ['m3', '  self[k].signal(); }']]]],
    senaryolar: [
      { ad: 'F0 yer, F1 bekler', anlat: 'F0 yerken F1 acıkır. F0 bırakınca ne olur?', olay: [['F0', 'c2'], ['F1', 'c2'], ['F0', 'c1'], ['F1', 'c1']],
        sor: { 1: ['F1 uyurken elinde çubuk olur mu?', ['Evet, sağındaki', 'Hayır'], 1, 'Ya iki çubuğu birden alır ya hiçbirini. Kilitlenme bu yüzden olamaz.'],
          2: ['F1\'i kim uyandırır?', ['F0, putdown içinde', 'F1 kendisi arada bir bakar'], 0, 'putdown(0), test(1)\'i çağırır; o da self[1].signal() yapar.'] } },
      { ad: 'Açlık', kotu: 1, anlat: 'F0 ile F2, aradaki F1\'e hiç fırsat vermeden sırayla yer.', olay: [['F0', 'c2'], ['F2', 'c2'], ['F1', 'c2'], ['F0', 'c1'], ['F0', 'c2'], ['F2', 'c1'], ['F2', 'c2']],
        sor: { 3: ['F0 bırakınca F1 yiyebilir mi?', ['Evet', 'Hayır'], 1, 'Sağ komşusu F2 hâlâ yiyor.'] },
        son: 'F0 ve F2 ikişer kez sofraya oturdu, F1 hâlâ uyuyor. Kilitlenme yok ama açlık (starvation) var.' },
      { ad: 'Kendin dene', serbest: 1, anlat: 'Sırayı sen seç. Aynı anda en çok kaç filozof yiyebilir?' },
    ],
    svg: () => masa(dizi('state', 222) + '<text class="bas" x="16" y="18" style="text-anchor:start">monitörde:</text><text class="sa" x="16" y="36" data-mon></text>', 266),
    ciz(kok, s) {
      const kimde = F5.map((c) => (s.st[c] === 'E' ? c : s.st[(c + 4) % 5] === 'E' ? (c + 4) % 5 : -1));
      masaCiz(kok, s, kimde, F5.map(() => -1), (a) => {
        const d = s.st[a.id[1]];
        return a.bekler ? [a.bekler === 'giriş' ? 'girişte' : a.bekler === 'monitör' ? 'uyandı' : 'uyuyor', 'bek'] : d === 'E' ? ['yiyor', 'iyi'] : d === 'H' ? ['aç', 'ac'] : ['düşünür', ''];
      });
      diziYaz(kok, (i) => [DURUM[s.st[i]][0], s.st[i] === 'E' ? 'yiyor' : s.st[i] === 'H' ? 'sifir' : '']);
      kok.querySelector('[data-mon]').textContent = s.mon || 'kimse yok';
    },
  };

  /* ---------- durağan genel resim (defter haritasının altında) ---------- */
  const mini = (x, ad, ic, alt) => `<g transform="translate(${x} 0)"><rect class="sk" x="4" y="4" width="192" height="182" rx="10"/><text class="mb" x="100" y="25">${ad}</text>${ic}${alt.map((t, i) => `<text class="bas" x="100" y="${154 + i * 17}">${t}</text>`).join('')}</g>`;
  const top = (x, y, t, k = '') => `<g class="kisi ${k}" transform="translate(${x} ${y})"><circle r="15"/><text class="k1" y="4.5">${t}</text></g>`;
  const RESIM = {
    'uc-problem': ['Üç problem tek bakışta', () => [
      mini(0, 'Sınırlı tampon', `${top(27, 84, 'Ü')}${top(173, 84, 'T')}${[0, 1, 2].map((i) => `<rect class="goz" x="${59 + i * 28}" y="71" width="26" height="26" rx="4"/>`).join('')}
        <g class="esya"><circle cx="72" cy="84" r="8"/></g><g class="esya"><circle cx="100" cy="84" r="8"/></g>
        <text class="bas" x="100" y="58">mutex: tek kişi</text><text class="bas" x="50" y="124">empty bekler</text><text class="bas" x="152" y="124">full bekler</text>`, ['dolu → üretici uyur', 'boş → tüketici uyur']),
      mini(200, 'Okuyucular–yazarlar', `<rect class="cer" x="66" y="42" width="122" height="70" rx="8"/>${top(90, 68, 'R', 'iyi')}${top(127, 68, 'R', 'iyi')}${top(164, 68, 'R', 'iyi')}<text class="bas" x="127" y="103">ortak veri</text>
        <rect class="kapi on" x="62" y="58" width="8" height="36" rx="3"/>${top(32, 76, 'W', 'bek')}<text class="bas" x="100" y="130">kapı = rw_mutex</text>`, ['ilk okuyucu kapatır', 'son okuyucu açar']),
      mini(400, 'Filozoflar', `<circle class="masa" cx="100" cy="88" r="28"/>${F5.map((i) => { const t = (aci(i) * Math.PI) / 180, c = t + Math.PI / 5; const x = 100 + 20 * Math.cos(c), y = 88 + 20 * Math.sin(c); return `<g transform="translate(${100 + 42 * Math.cos(t)} ${88 + 42 * Math.sin(t)}) scale(.72)">${top(0, 0, i)}</g><g class="cubuk" transform="translate(${x} ${y}) rotate(${(c * 180) / Math.PI})"><rect x="-8" y="-1.5" width="16" height="3" rx="1.5"/></g>`; }).join('')}`, ['hepsi solu alırsa kilitlenir', 'çare: ikisini birden al']),
    ]],
  };

  /* ---------- oynatıcı ---------- */
  const CSS = `
  :host { display: block; margin: 0 0 16px; container-type: inline-size; }
  * { box-sizing: border-box; }
  .g { border: 1px solid var(--line); border-radius: 12px; padding: 12px; font-size: 15px; line-height: 1.45; color: var(--ink); background: var(--card); }
  h4 { margin: 0 0 8px; font-size: 16px; font-weight: 600; }
  p { margin: 0; }
  button { font: inherit; color: var(--ink); background: none; border: 1px solid var(--line); border-radius: 99px; padding: 5px 12px; min-height: 36px; cursor: pointer; }
  button:hover:not(:disabled) { border-color: var(--accent); }
  button:disabled { opacity: .4; cursor: default; }
  button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .sec, .dug { display: flex; flex-wrap: wrap; gap: 6px; }
  .sec button[aria-pressed="true"] { background: var(--accent-soft); border-color: var(--accent); }
  .anlat { margin: 10px 0; color: var(--muted); }
  .gov { display: grid; gap: 12px; }
  @container (min-width: 660px) { .gov { grid-template-columns: minmax(0, 1.15fr) minmax(300px, 1fr); align-items: start; } .kod { grid-column: 2; grid-row: 1 / 3; } .yan { grid-column: 1; } .gov { grid-template-rows: auto 1fr; } }
  svg { display: block; width: 100%; max-width: 560px; margin: 0 auto; height: auto; overflow: visible; }
  .kod { font: 13px/1.5 ui-monospace, "Cascadia Mono", Consolas, monospace; background: var(--bg); border: 1px solid var(--line); border-radius: 10px; padding: 8px 0; overflow-x: auto; }
  .kb { padding: 6px 10px 2px; font: 600 12px/1.4 system-ui, sans-serif; color: var(--muted); }
  .kb:first-child { padding-top: 0; }
  .st { display: flex; align-items: center; gap: 6px; min-height: 22px; padding: 0 10px; border-left: 3px solid transparent; white-space: pre; }
  .st i { font-style: normal; color: var(--muted); }
  .st.az { background: var(--accent-soft); border-color: var(--accent); }
  .cp { margin-left: auto; display: flex; gap: 3px; }
  .cp b { font: 600 11px/16px system-ui, sans-serif; padding: 0 5px; border-radius: 8px; border: 1px solid var(--accent); color: var(--accent); }
  .cp b.bek { border-color: var(--warn); color: var(--warn); background: var(--warn-soft); }
  .msg { margin: 0 0 10px; padding: 8px 12px; min-height: 60px; border-left: 3px solid var(--accent-mid); border-radius: 0 8px 8px 0; background: var(--bg); }
  .msg.bek { border-color: var(--warn); } .msg.kotu { border-color: var(--no); background: var(--no-soft); } .msg.uyan { background: var(--accent-soft); }
  .msg strong { font-weight: 600; }
  .sor { margin: 0 0 10px; padding: 10px 12px; border-radius: 10px; background: var(--warn-soft); }
  .sor[hidden] { display: none; }
  .sor .dug { margin-top: 8px; } .sor .c { margin-top: 8px; }
  .dug { align-items: center; }
  .dug .ana { background: var(--accent); border-color: var(--accent); color: var(--accent-ink, #fff); }
  .say { margin-left: auto; color: var(--muted); font-size: 13px; }
  .lej { margin-top: 8px; font-size: 13px; color: var(--muted); }
  text { font-family: system-ui, sans-serif; fill: var(--ink); }
  .kisi, .esya, .cubuk, .im { transition: transform .55s ease, opacity .4s; }
  .kisi[transform], .esya:not([data-no]), .cubuk[transform] { transition: none; }
  .kisi circle { fill: var(--card); stroke: var(--muted); stroke-width: 1.5; transition: fill .3s, stroke .3s; }
  .kisi.iyi circle { fill: var(--accent-soft); stroke: var(--accent); stroke-width: 2.5; }
  .kisi.yaz circle { fill: var(--no-soft); stroke: var(--no); stroke-width: 2.5; }
  .kisi.ac circle { stroke: var(--warn); stroke-width: 2.5; }
  .kisi.bek circle { fill: var(--warn-soft); stroke: var(--warn); stroke-width: 2; stroke-dasharray: 4 3; }
  .kisi.son circle { stroke-width: 3.5; }
  .k1, .k2, .bas, .cn, .dv, .kil, .veri, .mb, .esya text, .im text { text-anchor: middle; }
  .k1 { font-size: 12px; font-weight: 600; } .k2 { font-size: 10px; }
  .kisi:not([data-a]) .k1 { font-size: 13px; }
  .bas, .kil, .veri { font-size: 12px; fill: var(--muted); } .mb { font-size: 14px; font-weight: 600; }
  .cer { fill: none; stroke: var(--line); stroke-width: 2; transition: stroke .3s; } .cer.on { stroke: var(--accent); }
  rect.goz { fill: var(--bg); stroke: var(--muted); }
  .im text { font-size: 11px; fill: var(--muted); }
  .esya circle { fill: var(--accent); } .esya text { font-size: 13px; font-weight: 700; fill: var(--accent-ink, #fff); }
  .esya.bitti { opacity: 0; } .esya.kayip circle { fill: var(--no); } .esya.kayip text { fill: var(--card); text-decoration: line-through; }
  .sk { fill: var(--bg); stroke: var(--line); stroke-width: 1.5; transition: stroke .3s; }
  .dolu .sk, .sifir .sk { stroke: var(--warn); } .yiyor .sk { stroke: var(--accent); stroke-width: 2.5; }
  .sa { font-size: 12.5px; font-weight: 600; } .sn, .sq { font-size: 11px; fill: var(--muted); } .dolu .sq { fill: var(--warn); font-weight: 600; }
  .sv { font-size: 21px; font-weight: 700; text-anchor: end; } .dv { font-size: 15px; font-weight: 700; } .cn { font-size: 11px; fill: var(--muted); }
  .kapi { fill: var(--line); transition: fill .3s; } .kapi.on { fill: var(--warn); }
  .masa { fill: var(--bg); stroke: var(--line); stroke-width: 1.5; }
  .cubuk rect { fill: var(--muted); transition: fill .3s; } .cubuk.on rect { fill: var(--accent); }
  .ok { fill: none; stroke: var(--warn); stroke-width: 2; opacity: 0; transition: opacity .3s; } .ok.on { opacity: 1; } marker path { fill: var(--warn); }
  .res { display: grid; gap: 8px; } @container (min-width: 560px) { .res { grid-template-columns: repeat(3, 1fr); } .res svg { max-width: none; } }
  .res svg { max-width: 280px; }
  .iki { display: grid; gap: 14px; margin-top: 10px; }
  @container (min-width: 660px) { .iki { grid-template-columns: 1fr 1fr; } }
  .iki section { border: 1px solid var(--line); border-radius: 10px; padding: 10px; min-width: 0; }
  .iki h5 { margin: 0 0 6px; font-size: 15px; font-weight: 600; }
  .iki .msg { margin: 8px 0; min-height: 84px; }
  .iki .msg.iyi { border-color: var(--accent); background: var(--accent-soft); }
  .st.fark span:first-child { font-weight: 700; } .st.fark { background: linear-gradient(var(--warn-soft), var(--warn-soft)); } .st.fark.az { background: var(--accent-soft); }
  .alt.yapis { position: sticky; bottom: 0; padding: 8px 0; background: var(--card); z-index: 2; }
  @media (prefers-reduced-motion: reduce) { * { transition: none !important; } }`;

  const kodHtml = (sahne, sen, fark = []) => sahne.kod(sen).map(([b, st]) => `<div class="kb">${esc(b)}</div>${st.map(([id, t, y]) => `<div class="st${fark.includes(id) ? ' fark' : ''}" data-s="${id}"><span>${esc(t)}${y ? ` <i>// ${esc(y)}</i>` : ''}</span><span class="cp"></span></div>`).join('')}`).join('');
  function kodBoya(kok, s) {
    kok.querySelectorAll('.st').forEach((r) => {
      r.classList.toggle('az', !!s.onceki && r.dataset.s === s.onceki);
      r.querySelector('.cp').innerHTML = Object.values(s.ak).filter((a) => a.satir === r.dataset.s)
        .map((a) => `<b class="${a.bekler ? 'bek' : ''}">${esc(a.ad.length > 3 ? a.ad[0] : a.ad)}</b>`).join('');
    });
  }
  const mesaj = (s) => (s.msg.startsWith(s.ak[s.son].ad) ? '' : `<strong>${esc(s.ak[s.son].ad)}:</strong> `) + esc(s.msg);
  const soruHtml = ([t, sik, dogru, neden], c) => `<p><strong>Önce tahmin et:</strong> ${esc(t)}</p>${c == null ? `<div class="dug">${sik.map((x, i) => `<button type="button" data-cev="${i}">${esc(x)}</button>`).join('')}</div>`
    : `<p class="c"><strong>${c === dogru ? 'Doğru.' : `Değil, doğrusu: ${esc(sik[dogru])}.`}</strong> ${esc(neden)}</p>`}`;

  /** İki kodu aynı CPU sırasıyla yan yana oynatır. */
  function karsilastir(kap, kok, K) {
    const sahne = G[K.sahne];
    kok.innerHTML = `<style>${CSS}</style><div class="g"><h4>${esc(K.ad)}</h4>
      <div class="sec" role="group" aria-label="Karşılaştırma">${K.secenek.map((x, i) => `<button type="button" data-sen="${i}">${esc(x.ad)}</button>`).join('')}</div>
      <p class="anlat"></p><div class="sor" hidden></div><div class="iki"></div>
      <div class="dug alt yapis"><button type="button" class="ana" data-ileri>Adım ▸</button><button type="button" data-geri>◂ Geri</button><button type="button" data-oyna></button><button type="button" data-bas>Baştan</button><span class="say"></span></div>
      <p class="lej">Sarı satırlar iki kod arasındaki tek farktır. Koddaki etiket o kişinin sıradaki satırını gösterir. Kesikli çember: uyuyor.</p></div>`;
    const q = (x) => kok.querySelector(x);
    let S, k, cevap, saat = null;
    const dur = () => { clearInterval(saat); saat = null; };
    const soruda = () => k === S.sor[0] && cevap == null;
    const sen = (y) => ({ dolu: S.dolu, ...y[1] });
    function sec(i) {
      dur();
      S = K.secenek[i]; k = 0; cevap = null;
      kok.querySelectorAll('[data-sen]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.sen === i)));
      q('.anlat').textContent = S.anlat;
      const fark = S.sor[0] === 3 ? ['u2', 'u3'] : ['u5', 'u6'];
      q('.iki').innerHTML = S.yan.map((y) => `<section><h5>${esc(y[0])}</h5><div class="sahne">${sahne.svg(sen(y))}</div><p class="msg" aria-live="polite"></p><div class="kod" tabindex="0" aria-label="Çalışan kod">${kodHtml(sahne, sen(y), fark)}</div></section>`).join('');
      ciz();
    }
    function ciz() {
      const bitti = k === S.sira.length;
      S.yan.forEach((y, i) => {
        const el = kok.querySelectorAll('section')[i], s = yanKos(sahne, sen(y), S.sira, k), m = el.querySelector('.msg');
        sahne.ciz(el, s, sen(y));
        kodBoya(el, s);
        const kilit = Object.values(s.ak).every((a) => a.bekler);
        m.className = 'msg ' + (kilit ? 'kotu' : bitti ? y[3] : s.ton);
        m.innerHTML = !k ? 'İki taraf da aynı durumda başlıyor.' : bitti || kilit ? `<strong>${esc(y[2])}</strong>` : mesaj(s);
      });
      q('.sor').hidden = k !== S.sor[0];
      if (k === S.sor[0]) q('.sor').innerHTML = soruHtml(S.sor.slice(1), cevap);
      q('[data-ileri]').disabled = bitti || soruda();
      q('[data-oyna]').disabled = soruda();
      q('[data-oyna]').textContent = saat ? 'Durdur' : bitti ? 'Yeniden oynat' : 'Oynat';
      q('[data-geri]').disabled = q('[data-bas]').disabled = !k;
      q('.say').textContent = `adım ${k} / ${S.sira.length}`;
    }
    function tik() {
      if (!kap.isConnected) return dur();
      if (k < S.sira.length && !soruda()) k++;
      if (k >= S.sira.length || soruda()) dur();
      ciz();
    }
    kok.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.sen) return sec(+b.dataset.sen);
      if (b.dataset.cev) { cevap = +b.dataset.cev; return ciz(); }
      if (b.hasAttribute('data-oyna')) {
        if (saat) dur(); else { if (k >= S.sira.length) k = 0; saat = setInterval(tik, 2000); }
        return ciz();
      }
      dur();
      if (b.hasAttribute('data-ileri')) k++; else if (b.hasAttribute('data-geri')) k--; else k = 0;
      ciz();
    });
    sec(0);
  }

  L.gorsel = function (kap) {
    if (L.adimlar(kap)) return;   // adim.js: resimli adımlar ve ağ çizimleri
    const ad = kap.dataset.gorsel, resim = RESIM[ad], sahne = G[ad];
    if ((!resim && !sahne && !KARSI[ad]) || kap.shadowRoot) return;
    const kok = kap.attachShadow({ mode: 'open' });
    if (KARSI[ad]) return karsilastir(kap, kok, KARSI[ad]);
    if (resim) {
      kok.innerHTML = `<style>${CSS}</style><div class="g"><h4>${resim[0]}</h4><div class="res">${resim[1]().map((g, i) => `<svg viewBox="${i * 200} 0 200 190" aria-hidden="true">${g}</svg>`).join('')}</div></div>`;
      return;
    }
    kok.innerHTML = `<style>${CSS}</style><div class="g"><h4>${esc(sahne.ad)}</h4>
      <div class="sec" role="group" aria-label="Senaryo">${sahne.senaryolar.map((x, i) => `<button type="button" data-sen="${i}">${esc(x.ad)}</button>`).join('')}</div>
      <p class="anlat"></p><div class="gov"><div class="sahne"></div>
      <div class="yan"><p class="msg" aria-live="polite"></p><div class="sor" hidden></div><div class="dug alt"></div></div><div class="kod" tabindex="0" aria-label="Çalışan kod"></div></div>
      <p class="lej">Koddaki etiket o kişinin sıradaki satırını, boyalı satır az önce çalışanı gösterir. Kesikli çember: uyuyor.</p></div>`;
    const q = (x) => kok.querySelector(x);
    let sen, adim, k, cevap, saat = null;

    const dur = () => { clearInterval(saat); saat = null; };
    /** Sıradaki adım yeni bir olayın başıysa ve o olayın sorusu cevaplanmadıysa sorusu. */
    const soru = () => {
      if (sen.serbest || k >= adim.length) return null;
      const o = adim[k][1];
      return (!k || adim[k - 1][1] !== o) && sen.sor?.[o] && !(o in cevap) ? o : null;
    };
    function sec(i) {
      dur();
      sen = sahne.senaryolar[i];
      adim = sen.serbest ? [] : ac(sahne, sen);
      k = 0;
      cevap = {};
      kok.querySelectorAll('[data-sen]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.sen === i)));
      q('.anlat').textContent = sen.anlat;
      q('.sahne').innerHTML = sahne.svg(sen);
      q('.kod').innerHTML = kodHtml(sahne, sen);
      q('.alt').innerHTML = sen.serbest
        ? `${sahne.aktorler(sen).map(([id, a]) => `<button type="button" data-kim="${id}">${esc(a)} ▸</button>`).join('')}<button type="button" data-geri>Geri al</button><button type="button" data-bas>Baştan</button>`
        : '<button type="button" class="ana" data-ileri>Satır ▸</button><button type="button" data-olay>Olay ▸▸</button><button type="button" data-geri>◂ Geri</button><button type="button" data-oyna></button><button type="button" data-bas>Baştan</button><span class="say"></span>';
      ciz();
    }
    function ciz() {
      const s = kur(sahne, sen);
      for (let i = 0; i < k; i++) calistir(s, adim[i][0]);
      sahne.ciz(kok, s, sen);
      kodBoya(kok, s);
      const bitti = !sen.serbest && k === adim.length, herkes = Object.values(s.ak).every((a) => a.bekler);
      const m = q('.msg');
      m.className = 'msg ' + (bitti && sen.kotu || herkes ? 'kotu' : s.ton);
      m.innerHTML = !k ? (sen.serbest ? 'Bir düğmeye bas: o kişi tek bir satır çalıştırır.' : 'Satır satır ilerlet ya da oynat.')
        : `${mesaj(s)}${bitti && sen.son ? ` <strong>${esc(sen.son)}</strong>` : herkes ? ' <strong>Herkes uyuyor: kilitlenme (deadlock).</strong>' : ''}`;
      const o = soru(), kutu = q('.sor'), onceki = k < adim.length && !sen.serbest ? adim[k][1] : null;
      const goster = o ?? (onceki in cevap && (!k || adim[k - 1][1] !== onceki) ? onceki : null);
      kutu.hidden = goster == null;
      if (goster != null) {
        kutu.innerHTML = soruHtml(sen.sor[goster], cevap[goster]);
      }
      if (sen.serbest) {
        kok.querySelectorAll('[data-kim]').forEach((b) => { b.disabled = !!s.ak[b.dataset.kim].bekler; });
      } else {
        q('[data-ileri]').disabled = q('[data-olay]').disabled = bitti || o != null;
        q('[data-oyna]').disabled = o != null;
        q('[data-oyna]').textContent = saat ? 'Durdur' : bitti ? 'Yeniden oynat' : 'Oynat';
        q('.say').textContent = `satır ${k} / ${adim.length}`;
      }
      q('[data-geri]').disabled = q('[data-bas]').disabled = !k;
    }
    function tik() {
      if (!kap.isConnected || k >= adim.length || soru() != null) { dur(); if (kap.isConnected) ciz(); return; }
      k++;
      if (k >= adim.length || soru() != null) dur();
      ciz();
    }
    kok.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.sen) return sec(+b.dataset.sen);
      if (b.dataset.cev) { cevap[soru()] = +b.dataset.cev; return ciz(); }
      if (b.hasAttribute('data-oyna')) {
        if (saat) dur();
        else { if (k >= adim.length) k = 0; if (soru() == null) saat = setInterval(tik, 1500); }
        return ciz();
      }
      dur();
      if (b.dataset.kim) { adim.push([b.dataset.kim, 0]); k++; } else if (b.hasAttribute('data-ileri')) k++;
      else if (b.hasAttribute('data-olay')) { const o = adim[k][1]; while (k < adim.length && adim[k][1] === o) k++; } else if (b.hasAttribute('data-geri')) { k--; if (sen.serbest) adim.pop(); } else if (b.hasAttribute('data-bas')) { k = 0; if (sen.serbest) adim = []; }
      ciz();
    });
    sec(0);
  };
  L.gorsel.ic = { G, RESIM, KARSI, yanKos, kur, calistir, ac };   // sınama için
})(window.L = window.L || {});
