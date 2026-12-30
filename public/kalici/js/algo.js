/*
 * algo.js — Testlerdeki algoritma soruları (İşletim Sistemleri). Ekranı test.js çizer.
 *
 * Soru yalnız sayılardır: { alg: 'srtf', p: [[geliş, burst], …] }. Soru metni, adımlar ve cevap buradaki hesaptan çıkar,
 * bu yüzden "Yeni sayılarla" aynı soruyu sınırsız üretebilir.
 *
 * L.algo[alg] = { ad, verilen(p) → html, coz(p) → üreteç, uret(p) → yeni p }
 * Üreteç her kararda { soru, sec: [[değer, yazı]], dogru: [değer], neden, durum } verir ve kabul edilen değeri geri alır
 * (kullanıcınınki doğruysa o, değilse ilk doğru). Sonunda { durum, alanlar: [[ad, değer]], cozum } döner.
 * Kurallar anlatımlarla aynı: küçük sayı yüksek öncelik; RR'de yeni gelen, kuantumu dolandan önce kuyruğa girer;
 * C-SCAN ve C-LOOK'ta dönüş toplama katılır.
 */
(function (L) {
  'use strict';

  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const biri = (x) => x[rnd(0, x.length - 1)];
  const dizi = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const topla = (x) => x.reduce((a, b) => a + b, 0);
  const P = (i) => 'P' + (i + 1);
  const P0 = (i) => 'P' + i;
  const sayi = (x) => (Math.round(x * 100) / 100).toLocaleString('tr-TR', { maximumFractionDigits: 2 });
  const tablo = (bas, satir) => `<div class="rd-table"><table><thead><tr>${bas.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${
    satir.map((s) => `<tr>${s.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  /** Koşulu sağlayan rastgele örnek; bulunamazsa eldeki soru yeniden sorulur. */
  function ara(eski, f, uygun) {
    for (let i = 0; i < 4000; i++) { const y = f(); if (uygun(y)) return y; }
    return eski;
  }
  /** Üreteci hep doğru cevapla sonuna kadar yürütür. */
  function yurut(alg, p) {
    const g = L.algo[alg].coz(p), adim = [];
    let r = g.next();
    while (!r.done) { adim.push(r.value); r = g.next(r.value.dogru[0]); }
    return { adim, son: r.value };
  }

  /* ---------- CPU zamanlama ---------- */
  const gantt = (g) => {
    const b = [];
    g.forEach(([i, s, e]) => { const o = b[b.length - 1]; if (o && o[0] === i && o[2] === s && i !== null) o[2] = e; else b.push([i, s, e]); });
    if (!b.length) return '';
    return `<div class="ts-gantt" role="img" aria-label="Gantt: ${b.map(([i, s, e]) => `${i === null ? 'boş' : P(i)} ${s}–${e}`).join(', ')}">${
      b.map(([i, s, e]) => `<span class="${i === null ? 'bos' : ''}" style="flex-grow:${e - s}"><b>${i === null ? 'boş' : P(i)}</b><i>${s}</i></span>`).join('')}<em>${b[b.length - 1][2]}</em></div>`;
  };
  const surecTablo = (p) => tablo(['Süreç', 'Geliş', 'Burst'].concat(p.p[0].length > 2 ? ['Öncelik'] : []), p.p.map((x, i) => [P(i), ...x]));
  function cpuSon(p, bitis, g) {
    const tur = p.p.map((x, i) => bitis[i] - x[0]), bek = tur.map((x, i) => x - p.p[i][1]), n = p.p.length;
    return { durum: gantt(g),
      alanlar: [...bek.map((x, i) => [`${P(i)} bekleme`, x]), ['Ortalama bekleme', topla(bek) / n], ['Ortalama turnaround', topla(tur) / n]],
      cozum: tablo(['Süreç', 'Bitiş', 'Turnaround', 'Bekleme'], p.p.map((x, i) => [P(i), bitis[i], `${bitis[i]} − ${x[0]} = ${tur[i]}`, `${tur[i]} − ${x[1]} = ${bek[i]}`]))
        + `<p>Ortalama bekleme ${topla(bek)} / ${n} = <b>${sayi(topla(bek) / n)}</b>, ortalama turnaround ${topla(tur)} / ${n} = <b>${sayi(topla(tur) / n)}</b>.</p>` };
  }

  /* anahtar: [asıl ölçüt, neden yazısı]; kesen: her gelişte yeniden karar */
  const SECIM = {
    fcfs: { olcu: (x) => x[0], ad: 'geliş', en: 'En önce gelen' },
    sjf: { olcu: (x) => x[1], ad: 'burst', en: 'En kısa burst' },
    srtf: { olcu: (x, k) => k, ad: 'kalan', en: 'En kısa kalan', kesen: true },
    oncelik: { olcu: (x) => x[2], ad: 'öncelik', en: 'En yüksek öncelik (en küçük sayı)' },
    oncelikk: { olcu: (x) => x[2], ad: 'öncelik', en: 'En yüksek öncelik (en küçük sayı)', kesen: true },
  };
  const cpuSoru = (t, kalan) => ({ soru: `t = ${t}. CPU kime verilir?`, sec: kalan.map((k, i) => [i, P(i)]).filter(([i]) => kalan[i] > 0) });

  function* secerek(p) {
    const K = SECIM[p.alg], kalan = p.p.map((x) => x[1]), bitis = [], g = [];
    let t = 0, son = -1;
    while (kalan.some((k) => k > 0)) {
      const hazir = kalan.map((_, i) => i).filter((i) => kalan[i] > 0 && p.p[i][0] <= t);
      const gelecek = p.p.map((x) => x[0]).filter((x) => x > t);
      if (!hazir.length) { const y = Math.min(...gelecek); g.push([null, t, y]); t = y; continue; }
      const o = (i) => K.olcu(p.p[i], kalan[i]);
      hazir.sort((a, b) => o(a) - o(b) || (b === son) - (a === son) || p.p[a][0] - p.p[b][0] || a - b);
      const s = hazir[0];
      if (kalan.filter((k) => k > 0).length > 1) {
        yield { ...cpuSoru(t, kalan), dogru: [s], durum: gantt(g), esit: hazir.length > 1 && o(hazir[1]) === o(s) && s !== son && p.p[s][0] === p.p[hazir[1]][0],
          neden: `t = ${t} anında gelmiş olanlar: ${hazir.slice().sort((a, b) => a - b).map((i) => `${P(i)} (${K.ad} ${o(i)})`).join(', ')}. ${K.en}: ${P(s)}.` };
      }
      const e = K.kesen ? Math.min(t + kalan[s], ...gelecek) : t + kalan[s];
      g.push([s, t, e]);
      kalan[s] -= e - t;
      t = e; son = s;
      if (!kalan[s]) bitis[s] = t;
    }
    return cpuSon(p, bitis, g);
  }

  function* rr(p) {
    const kalan = p.p.map((x) => x[1]), bitis = [], g = [], kuyruk = [], sira = p.p.map((_, i) => i).sort((a, b) => p.p[a][0] - p.p[b][0] || a - b);
    let t = 0;
    const gelen = () => { while (sira.length && p.p[sira[0]][0] <= t) kuyruk.push(sira.shift()); };
    gelen();
    while (kuyruk.length || sira.length) {
      if (!kuyruk.length) { const y = p.p[sira[0]][0]; g.push([null, t, y]); t = y; gelen(); continue; }
      const s = kuyruk[0];
      if (kalan.filter((k) => k > 0).length > 1) {
        yield { ...cpuSoru(t, kalan), dogru: [s], durum: gantt(g), neden: `Hazır kuyruğu: ${kuyruk.map(P).join(', ')}. Baştaki çalışır.` };
      }
      kuyruk.shift();
      const e = t + Math.min(p.q, kalan[s]);
      g.push([s, t, e]);
      kalan[s] -= e - t;
      t = e;
      gelen();                               // kuantumun dolduğu anda gelen, kesilenden önce girer
      if (kalan[s]) kuyruk.push(s); else bitis[s] = t;
    }
    return cpuSon(p, bitis, g);
  }

  function* mlfq(p) {
    const kalan = p.p.map((x) => x[1]), bitis = [], g = [], Q = [p.p.map((_, i) => i), [], []];
    let t = 0;
    while (Q.some((q) => q.length)) {
      const d = Q.findIndex((q) => q.length), s = Q[d][0];
      if (kalan.filter((k) => k > 0).length > 1) {
        yield { ...cpuSoru(t, kalan), dogru: [s], durum: gantt(g),
          neden: `${Q.map((q, i) => `Q${i}: ${q.length ? q.map(P).join(', ') : 'boş'}`).join(' · ')}. Dolu olan en üst kuyruğun başındaki çalışır.` };
      }
      Q[d].shift();
      const e = t + (d < 2 ? Math.min(p.q[d], kalan[s]) : kalan[s]);
      g.push([s, t, e]);
      kalan[s] -= e - t;
      t = e;
      if (kalan[s]) Q[d + 1].push(s); else bitis[s] = t;
    }
    return cpuSon(p, bitis, g);
  }

  function* gercek(p) {   // RM ve EDF; g: [[periyot, süre], …]
    const n = p.g.length, kalan = Array(n).fill(0), teslim = Array(n).fill(0), g = [];
    let t = 0, son = -1, kacan = -1;
    while (kacan < 0) {
      for (let i = 0; i < n; i++) {
        if (t % p.g[i][0]) continue;
        if (kalan[i] > 0) { kacan = i; break; }
        if (t < p.son) { kalan[i] = p.g[i][1]; teslim[i] = t + p.g[i][0]; }
      }
      if (kacan >= 0 || t >= p.son) break;
      const aday = kalan.map((_, i) => i).filter((i) => kalan[i] > 0);
      const gelis = Math.min(...p.g.map(([per]) => (Math.floor(t / per) + 1) * per));
      if (!aday.length) { g.push([null, t, gelis]); t = gelis; continue; }
      const o = (i) => (p.alg === 'rm' ? p.g[i][0] : teslim[i]);
      aday.sort((a, b) => o(a) - o(b) || (b === son) - (a === son) || a - b);
      const s = yield { soru: `t = ${t}. CPU kime verilir?`, sec: [...p.g.map((_, i) => [i, P(i)]), ['bos', 'Boş kalır']], dogru: aday.filter((i) => o(i) === o(aday[0])), durum: gantt(g),
        neden: `Bekleyen iş: ${aday.map((i) => `${P(i)} (${p.alg === 'rm' ? 'periyot' : 'teslim'} ${o(i)}, kalan ${kalan[i]})`).join(', ')}. ${p.alg === 'rm' ? 'Periyodu kısa olan' : 'Teslimi en yakın olan'} seçilir.` };
      const e = Math.min(t + kalan[s], gelis);
      g.push([s, t, e]);
      kalan[s] -= e - t;
      t = e; son = s;
    }
    yield { soru: `Bu algoritmayla t = ${p.son} anına kadar teslim kaçıyor mu?`, sec: [['yok', 'Hiçbiri kaçmaz'], ...p.g.map((_, i) => [i, `${P(i)} kaçırır`])],
      dogru: [kacan < 0 ? 'yok' : kacan], durum: gantt(g),
      neden: kacan < 0 ? 'Her iş kendi periyodunun sonundan önce bitti.' : `t = ${t}, ${P(kacan)} için teslim anıydı ama ${kalan[kacan]} birim işi kalmıştı.` };
    return { durum: gantt(g), alanlar: [], cozum: '' };
  }

  const yeniSurec = (n, onc) => () => {
    const s = dizi(n, () => rnd(1, 9)).sort(() => Math.random() - 0.5);
    const o = dizi(n, (i) => i + 1).sort(() => Math.random() - 0.5);
    let g = 0;
    return s.map((b, i) => { if (i) g += rnd(0, 3); return onc ? [g, b, o[i]] : [g, b]; });
  };
  const cpuUret = (p) => ara(p, () => ({ ...p, p: yeniSurec(p.p.length, p.p[0].length > 2)() }), (y) => {
    const { adim, son } = yurut(p.alg, y);
    const fcfs = son.alanlar[0] && yurut('fcfs', { alg: 'fcfs', p: y.p }).son.alanlar.map((x) => x[1]).join();
    return !adim.some((a) => a.esit) && adim.length >= p.p.length - 1 && adim.length <= 10 && !son.durum.includes('boş')
      && new Set(y.p.map((x) => x[0])).size >= p.p.length - 1 && (p.alg === 'fcfs' || fcfs !== son.alanlar.map((x) => x[1]).join());
  });
  const cpu = (ad, kural, coz) => ({ ad, verilen: (p) => `<p><b>${ad}${p.q ? `, q = ${p.q}` : ''}</b> ile zamanla. ${kural}</p>${surecTablo(p)}`, coz, uret: cpuUret });

  /* ---------- semafor ---------- */
  const SEMAFOR = {
    ad: 'Semafor izi',
    verilen: (p) => `<p>Meşgul beklemesiz semafor (negatif olabilen, FIFO kuyruklu). Başlangıçta <b>S = ${p.S}</b>. Çağrılar sırayla geliyor; S'yi her adımda kendin güncelle.</p>
      <p>${p.op.map(([i, w]) => `<code>${P(i)}: ${w ? 'wait(S)' : 'signal(S)'}</code>`).join(' → ')}</p>`,
    * coz(p) {
      let S = p.S;
      const kuyruk = [], iz = [];
      const durum = () => (iz.length ? tablo(['Çağrı', 'Sonuç'], iz) : '');
      for (const [i, w] of p.op) {
        const cagri = `${P(i)}: ${w ? 'wait(S)' : 'signal(S)'}`, once = S;
        S += w ? -1 : 1;
        let dogru, sec, neden;
        if (w) {
          sec = [['gec', 'Geçer, devam eder'], ['blok', 'Bloke olur']];
          dogru = S < 0 ? 'blok' : 'gec';
          neden = `S ${once} → ${S}. ${S < 0 ? 'Negatif oldu, çağıran kuyruğa girer.' : 'Negatif değil, çağıran geçer.'}`;
        } else {
          sec = [['yok', 'Kimse uyanmaz'], ...dizi(Math.max(...p.op.map((x) => x[0])) + 1, (k) => [k, `${P(k)} uyanır`]).filter(([k]) => k !== i)];
          dogru = S <= 0 ? kuyruk[0] : 'yok';
          neden = `S ${once} → ${S}. ${S <= 0 ? `Sıfır ya da negatif, demek ki bekleyen var; kuyruğun başındaki ${P(kuyruk[0])} uyanır.` : 'Pozitif, bekleyen yok.'}`;
        }
        yield { soru: `${cagri}. Ne olur?`, sec, dogru: [dogru], neden, durum: durum() };
        if (w && S < 0) kuyruk.push(i);
        if (!w && S <= 0) kuyruk.shift();
        iz.push([cagri, sec.find((x) => x[0] === dogru)[1]]);
      }
      return { durum: durum(), alanlar: [['Son S', S], ['Bekleyen süreç sayısı', kuyruk.length]], cozum: `<p>Son S = <b>${S}</b>${S < 0 ? `; mutlak değeri bekleyen sayısını verir` : ''}. Kuyruk: ${kuyruk.length ? kuyruk.map(P).join(', ') : 'boş'}.</p>` };
    },
    uret: (p) => ara(p, () => {
      const S0 = rnd(1, 2), n = 5, yeni = dizi(n, (i) => i), icinde = [], kuyruk = [], op = [];
      let S = S0;
      while (op.length < p.op.length) {
        if (yeni.length && (!icinde.length || Math.random() < 0.6)) {
          const i = yeni.shift(); op.push([i, 1]); S--;
          if (S < 0) kuyruk.push(i); else icinde.push(i);
        } else if (icinde.length) {
          const i = icinde.splice(rnd(0, icinde.length - 1), 1)[0]; op.push([i, 0]); S++;
          if (kuyruk.length) icinde.push(kuyruk.shift());
        } else break;
      }
      return { ...p, S: S0, op, iyi: S < 0 };
    }, (y) => y.op.length === p.op.length && y.iyi && y.op.filter((x) => !x[1]).length >= 2),
  };

  /* ---------- kilitlenme ---------- */
  const kucuk = (a, b) => a.every((x, i) => x <= b[i]);
  const art = (a, b) => a.map((x, i) => x + b[i]);
  const eks = (a, b) => a.map((x, i) => x - b[i]);
  const v = (x) => `(${x.join(', ')})`;
  const matris = (p, ad, m) => tablo(['Süreç', 'Allocation', ad], p.alloc.map((x, i) => [P0(i), x.join(' '), m[i].join(' ')]));

  /** Work'e sığan süreçleri tek tek bitirir; biten sırayı döndürür. */
  function* bitir(alloc, ist, work, bitti, ad) {
    const sira = [], iz = [];
    const durum = () => (iz.length ? tablo(['Seçilen', 'Yeni Work'], iz) : '');
    while (bitti.some((b) => !b)) {
      const kalan = bitti.map((_, i) => i).filter((i) => !bitti[i]), uygun = kalan.filter((i) => kucuk(ist[i], work));
      const s = yield { soru: `Work = ${v(work)}. Şimdi hangisi bitebilir?`, sec: [...kalan.map((i) => [i, P0(i)]), ['yok', 'Hiçbiri']], dogru: uygun.length ? uygun : ['yok'], durum: durum(),
        neden: `${ad}: ${kalan.map((i) => `${P0(i)} ${v(ist[i])} ${kucuk(ist[i], work) ? '✓' : '✗'}`).join(', ')}.` };
      if (s === 'yok') break;
      work = art(work, alloc[s]);
      bitti[s] = true;
      sira.push(s);
      iz.push([`${P0(s)}, ${v(alloc[s])} geri verir`, v(work)]);
    }
    return { sira, durum: durum(), kalan: bitti.map((_, i) => i).filter((i) => !bitti[i]) };
  }

  const BANKER = {
    ad: 'Banker algoritması',
    verilen: (p) => `<p><b>Banker.</b> Available = <b>${v(p.av)}</b>. ${p.istek
      ? `<b>${P0(p.istek[0])}, ${v(p.istek[1])} istiyor.</b> Kaynak istek algoritmasını uygula.` : 'Güvenlik algoritmasını uygula.'} Need'i kendin hesapla.</p>${matris(p, 'Max', p.max)}`,
    * coz(p) {
      const alloc = p.alloc.map((x) => x.slice()), need = p.max.map((x, i) => eks(x, alloc[i]));
      let av = p.av;
      const needYazi = `<p>Need: ${need.map((x, i) => `${P0(i)} ${v(x)}`).join(', ')}.</p>`;
      if (p.istek) {
        const [i, r] = p.istek, d = !kucuk(r, need[i]) ? 'hata' : !kucuk(r, av) ? 'bekle' : 'dene';
        yield { soru: 'İlk iki denetimin sonucu ne?', dogru: [d], durum: '',
          sec: [['hata', 'Hata: bildirdiği en yüksek miktarı aşıyor'], ['bekle', 'Bekler: boşta yeterli kaynak yok'], ['dene', 'Geçici olarak verilir, güvenliğe bakılır']],
          neden: `Need = ${v(need[i])}: Request ${kucuk(r, need[i]) ? '≤' : 'sığmıyor,'} Need. ${d === 'hata' ? '' : `Available = ${v(av)}: Request ${kucuk(r, av) ? '≤ Available.' : 'Available\'a sığmıyor.'}`}` };
        if (d !== 'dene') return { durum: '', alanlar: [], cozum: needYazi };
        av = eks(av, r); alloc[i] = art(alloc[i], r); need[i] = eks(need[i], r);
      }
      const s = yield* bitir(alloc, need, av, alloc.map(() => false), 'Need ≤ Work');
      const guvenli = !s.kalan.length;
      yield { soru: 'Sonuç?', durum: s.durum, dogru: [guvenli ? 'e' : 'h'],
        sec: p.istek ? [['e', 'Güvenli: istek kabul edilir'], ['h', 'Güvensiz: süreç bekler, eski durum geri yüklenir']] : [['e', 'Güvenli durum'], ['h', 'Güvensiz durum']],
        neden: guvenli ? `Hepsi bitti. Bir güvenli sıra: ${s.sira.map(P0).join(', ')}.` : `${s.kalan.map(P0).join(', ')} bitirilemedi.` };
      return { durum: s.durum, alanlar: [], cozum: needYazi + (guvenli ? `<p>Güvenli sıra: <b>${s.sira.map(P0).join(', ')}</b>. Başka geçerli sıralar da olabilir.</p>` : '<p>Güvensiz, kilitlenme var demek değildir; kilitlenme <b>olabilir</b> demektir.</p>') };
    },
    uret(p) {
      const n = p.alloc.length, hedef = p.istek ? biri(['dene-e', 'dene-h', 'dene-h', 'bekle']) : biri(['e', 'e', 'h']);
      return ara(p, () => {
        const alloc = dizi(n, () => dizi(3, () => rnd(0, 3))), y = { ...p, alloc, max: alloc.map((a) => a.map((x) => x + rnd(0, 4))), av: dizi(3, () => rnd(1, 3)) };
        if (p.istek) y.istek = [rnd(0, n - 1), dizi(3, () => rnd(0, 2))];
        return y;
      }, (y) => {
        if (y.alloc.some((a) => !topla(a)) || y.max.some((m, i) => topla(m) === topla(y.alloc[i])) || (y.istek && !topla(y.istek[1]))) return false;
        const { adim } = yurut('banker', y), son = adim[adim.length - 1].dogru[0];
        if (!p.istek) return son === hedef && adim.length >= 4 && adim[0].dogru.length < n - 1;
        if (hedef === 'bekle') return adim[0].dogru[0] === 'bekle';
        return adim[0].dogru[0] === 'dene' && son === hedef.slice(-1) && adim.length >= 3
          && yurut('banker', { ...y, istek: null }).adim.pop().dogru[0] === 'e';
      });
    },
  };

  const TESPIT = {
    ad: 'Kilitlenme tespiti',
    verilen: (p) => `<p><b>Tespit algoritması.</b> Available = <b>${v(p.av)}</b>. Kilitlenme var mı, kim kilitli?</p>${matris(p, 'Request', p.ist)}`,
    * coz(p) {
      const bitti = p.alloc.map((a) => !topla(a)), bos = bitti.map((_, i) => i).filter((i) => bitti[i]);
      yield { soru: 'Finish değeri baştan true olan süreç?', sec: [...p.alloc.map((_, i) => [i, P0(i)]), ['yok', 'Yok']], dogru: bos.length ? bos : ['yok'], durum: '',
        neden: bos.length ? `${bos.map(P0).join(', ')} hiç kaynak tutmuyor, kimseyi bekletemez.` : 'Hepsi en az bir kaynak tutuyor.' };
      const s = yield* bitir(p.alloc, p.ist, p.av, bitti, 'Request ≤ Work');
      const k = s.kalan, ad = (x) => (x.length ? `Kilitli: ${x.map(P0).join(', ')}` : 'Kilitlenme yok');
      const sec = [ad([]), ad(p.alloc.map((_, i) => i)), ad(k), ad(k.length ? k.slice(1) : [0, 1]), ad(k.length ? [...new Set([...k, 0])].sort() : [1, 2])];
      yield { soru: 'Sonuç?', sec: [...new Set(sec)].map((x) => [x, x]), dogru: [ad(k)], durum: s.durum,
        neden: k.length ? `Finish değeri false kalanlar kilitlidir: ${k.map(P0).join(', ')}.` : 'Herkes bitirilebildi.' };
      return { durum: s.durum, alanlar: [], cozum: '' };
    },
    uret(p) {
      const n = p.alloc.length, kilit = Math.random() < 0.65;
      return ara(p, () => ({ ...p, alloc: dizi(n, () => dizi(3, () => rnd(0, 2))), ist: dizi(n, () => dizi(3, () => biri([0, 0, 1, 1, 2]))), av: dizi(3, () => rnd(0, 1)) }),
        (y) => { const a = yurut('tespit', y).adim, s = a[a.length - 1].dogru[0]; return a.length >= 4 && y.alloc.filter((x) => !topla(x)).length <= 1 && (s !== 'Kilitlenme yok') === kilit && !y.alloc.some((x, i) => !topla(x) && !topla(y.ist[i])); });
    },
  };

  /* ---------- bellek yerleştirme ---------- */
  const uyum = (alg, ad, kural, sirala) => ({
    ad,
    verilen: (p) => `<p><b>${ad}</b> ile yerleştir. ${kural} Artan parça listede yerinde kalır; sığmayan bekler, sıradaki denenir.</p>
      <p>Boşluklar (sırayla): <b>${p.bos.join(', ')}</b> KB<br>Süreçler (sırayla): <b>${p.p.map((x, i) => `${P(i)} = ${x}`).join(', ')}</b> KB</p>`,
    * coz(p) {
      const bos = p.bos.slice(), iz = [];
      const durum = () => (iz.length ? tablo(['Süreç', 'Yer', 'Boşluklar'], iz) : '');
      for (const [i, x] of p.p.entries()) {
        const uygun = bos.map((_, k) => k).filter((k) => bos[k] >= x).sort((a, b) => sirala(bos[a], bos[b]) || a - b), d = uygun.length ? uygun[0] : 'yok';
        yield { soru: `${P(i)} (${x} KB) nereye gider?`, sec: [...bos.map((b, k) => [k, `${k + 1}. boşluk: ${b}`]), ['yok', 'Bekler']], dogru: [d], durum: durum(),
          esit: uygun.length > 1 && alg !== 'ilk' && bos[uygun[1]] === bos[d],
          neden: d === 'yok' ? `${x} KB'a yeten boşluk yok (en büyüğü ${Math.max(...bos)}).` : `Yetenler: ${uygun.slice().sort((a, b) => a - b).map((k) => bos[k]).join(', ')}. ${kural}` };
        const once = d === 'yok' ? 0 : bos[d];
        if (d !== 'yok') bos[d] -= x;
        iz.push([`${P(i)} (${x})`, d === 'yok' ? 'bekler' : `${once} → ${bos[d]}`, bos.join(', ')]);
      }
      return { durum: durum(), alanlar: [['Toplam boş yer (KB)', topla(bos)]], cozum: `<p>Kalan boşluklar: ${bos.join(', ')}. Toplam <b>${topla(bos)} KB</b>.</p>` };
    },
    uret: (p) => ara(p, () => ({ ...p, bos: dizi(p.bos.length, () => rnd(10, 60) * 10), p: dizi(p.p.length, () => rnd(8, 48) * 10) }), (y) => {
      const r = ['ilk', 'eniyi', 'enkotu'].map((a) => yurut(a, { ...y, alg: a })), ben = r[['ilk', 'eniyi', 'enkotu'].indexOf(alg)];
      return !ben.adim.some((a) => a.esit) && new Set(y.bos).size === y.bos.length && new Set(r.map((x) => x.adim.map((a) => a.dogru[0]).join())).size === 3;
    }),
  });

  /* ---------- sayfa değiştirme ---------- */
  const sayfa = (ad, kural) => ({
    ad,
    verilen: (p) => `<p><b>${ad}</b>, <b>${p.c} çerçeve</b>, başta boş. ${kural}</p><p>Sayfa dizisi: <b>${p.dizi.join(' ')}</b></p>`,
    * coz(p) {
      const cer = [], giris = {}, son = {}, iz = [];
      let hata = 0;
      const durum = () => (iz.length ? `<div class="rd-table ts-son"><table><tbody><tr><th>Sayfa</th>${iz.map((x) => `<th>${x.s}</th>`).join('')}</tr>${
        dizi(p.c, (k) => `<tr><th>Ç${k + 1}</th>${iz.map((x) => `<td>${x.c[k] ?? '–'}</td>`).join('')}</tr>`).join('')}<tr><th>Hata</th>${iz.map((x) => `<td>${x.h ? '✱' : ''}</td>`).join('')}</tr></tbody></table></div>` : '');
      for (const [t, s] of p.dizi.entries()) {
        const ilk = (x) => { const k = p.dizi.indexOf(x, t + 1); return k < 0 ? Infinity : k; };
        const sec = [['isabet', 'İsabet (hit)'], ...(cer.length < p.c ? [['bos', 'Hata, boş çerçeveye girer']] : []), ...cer.map((x) => [x, `Hata, ${x} çıkar`])];
        const var_ = cer.includes(s);
        let d, neden;
        if (var_) { d = 'isabet'; neden = `${s} zaten bellekte.`; }
        else if (cer.length < p.c) { d = 'bos'; neden = `${s} bellekte yok ve boş çerçeve var.`; }
        else {
          const f = cer.slice().sort((a, b) => giris[a] - giris[b]);
          if (p.alg === 'fifo') { d = f[0]; neden = `Giriş sırası: ${f.join(', ')}. En önce giren ${d}.`; }
          else if (p.alg === 'lru') { const l = cer.slice().sort((a, b) => son[a] - son[b]); d = l[0]; neden = `Son kullanım, eskiden yeniye: ${l.join(', ')}. En eski kullanılan ${d}.`; }
          else { d = f.reduce((a, b) => (ilk(b) > ilk(a) ? b : a)); neden = `Bundan sonra ilk istenecekleri yer: ${f.map((x) => `${x} ${ilk(x) === Infinity ? 'bir daha yok' : `${ilk(x) + 1}. sırada`}`).join(', ')}. ${d} çıkar.`; }
        }
        yield { soru: `${t + 1}. başvuru: <b>${s}</b>. Ne olur?`, sec, dogru: [d], neden, durum: durum() };
        if (!var_) {
          hata++;
          if (d === 'bos') cer.push(s); else cer[cer.indexOf(d)] = s;
          giris[s] = t;
        }
        son[s] = t;
        iz.push({ s, c: cer.slice(), h: !var_ });
      }
      return { durum: durum(), alanlar: [['Toplam sayfa hatası', hata]], cozum: `<p>Toplam <b>${hata}</b> sayfa hatası. İlk ${p.c} boş çerçevenin dolması da hatadır.</p>` };
    },
    uret: (p) => ara(p, () => ({ ...p, dizi: dizi(p.dizi.length, () => rnd(1, 5)) }), (y) => {
      if (y.dizi.some((x, i) => x === y.dizi[i - 1])) return false;
      const h = ['fifo', 'lru', 'opt'].map((a) => yurut(a, { ...y, alg: a }).son.alanlar[0][1]);
      return new Set(h).size === 3 && Math.max(...h) < y.dizi.length;
    }),
  });

  /* ---------- disk ---------- */
  function diskYol(p) {
    const s = p.kuyruk.slice().sort((a, b) => a - b), ust = s.filter((x) => x >= p.kafa), alt = s.filter((x) => x < p.kafa).reverse(), yuk = p.yon !== 'asagi';
    switch (p.alg) {
      case 'dfcfs': return p.kuyruk.slice();
      case 'sstf': {
        const kalan = p.kuyruk.slice(), yol = [];
        let k = p.kafa;
        while (kalan.length) { kalan.sort((a, b) => Math.abs(a - k) - Math.abs(b - k)); k = kalan.shift(); yol.push(k); }
        return yol;
      }
      case 'scan': return yuk ? [...ust, 199, ...alt] : [...alt, 0, ...ust];
      case 'look': return yuk ? [...ust, ...alt] : [...alt, ...ust];
      case 'cscan': return [...ust, 199, 0, ...alt.reverse()];
      default: return [...ust, ...alt.reverse()];   // clook
    }
  }
  const DISK_NEDEN = {
    dfcfs: () => 'Geliş sırası bozulmaz.',
    sstf: (k, kalan) => `Kafadan (${k}) uzaklıklar: ${kalan.map((x) => `${x} (${Math.abs(x - k)})`).join(', ')}. En yakını seçilir.`,
    scan: () => 'Aynı yönde sıradaki isteğe gidilir; o yönde istek bitince diskin ucuna kadar gidilip dönülür.',
    look: () => 'Aynı yönde sıradaki isteğe gidilir; o yönde istek bitince uca gitmeden dönülür.',
    cscan: () => 'Yukarı doğru istekler, sonra uç (199), hizmetsiz dönüş (0) ve yeniden yukarı.',
    clook: () => 'Yukarı doğru istekler, son istekten en küçük isteğe hizmetsiz atlama ve yeniden yukarı.',
  };
  const disk = (ad, uclu, kural) => ({
    ad,
    verilen: (p) => `<p><b>${ad}</b>. Disk 0–199, kafa <b>${p.kafa}</b>${uclu ? `, yön <b>${p.yon === 'asagi' ? 'aşağı (0\'a doğru)' : 'yukarı (199\'a doğru)'}</b>` : ''}. ${kural}</p><p>Kuyruk (geliş sırasıyla): <b>${p.kuyruk.join(', ')}</b></p>`,
    * coz(p) {
      const yol = diskYol(p), kalan = p.kuyruk.slice().sort((a, b) => a - b), gecti = [p.kafa];
      const durum = () => `<p class="ts-yol">${gecti.join(' → ')}</p>`;
      for (const [i, y] of yol.entries()) {
        const k = gecti[gecti.length - 1];
        if (i < yol.length - 1) {
          const sec = [...new Set([...(uclu ? [0, 199] : []), ...kalan])].filter((x) => x !== k).sort((a, b) => a - b).map((x) => [x, String(x)]);
          yield { soru: `Kafa ${k}. Sıradaki durak?`, sec, dogru: [y], durum: durum(), neden: `${DISK_NEDEN[p.alg](k, kalan)} Sıradaki ${y}.`,
            esit: p.alg === 'sstf' && kalan.filter((x) => Math.abs(x - k) === Math.abs(y - k)).length > 1 };
        }
        if (kalan.includes(y)) kalan.splice(kalan.indexOf(y), 1);
        gecti.push(y);
      }
      const fark = yol.map((y, i) => Math.abs(y - gecti[i]));
      return { durum: durum(), alanlar: [['Toplam kafa hareketi (silindir)', topla(fark)]], cozum: `<p>${fark.join(' + ')} = <b>${topla(fark)}</b></p>` };
    },
    uret: (p) => ara(p, () => ({ ...p, kafa: rnd(40, 160), yon: p.yon && uclu && !/^c/.test(p.alg) ? biri(['yukari', 'asagi']) : p.yon, kuyruk: dizi(p.kuyruk.length, () => rnd(4, 195)) }), (y) =>
      new Set([...y.kuyruk, y.kafa]).size === y.kuyruk.length + 1 && y.kuyruk.filter((x) => x > y.kafa).length >= 2 && y.kuyruk.filter((x) => x < y.kafa).length >= 2
        && !yurut(p.alg, y).adim.some((a) => a.esit)),
  });

  /* ---------- tek adımlı hesaplar ---------- */
  const hesap = (ad, soru, cevap, uret) => ({ ad, verilen: soru, * coz(p) { const [alanlar, cozum] = cevap(p); return { durum: '', alanlar, cozum }; }, uret: (p) => ({ ...p, ...uret(p) }) });
  const taban = (a, b) => Math.floor(a / b);

  L.algo = {
    fcfs: cpu('FCFS', '', secerek),
    sjf: cpu('SJF (kesmeyen)', 'Eşitlikte önce gelen.', secerek),
    srtf: cpu('SRTF (kesen SJF)', 'Eşitlikte çalışan sürer, o yoksa önce gelen.', secerek),
    oncelik: cpu('Öncelikli, kesmeyen', 'Küçük sayı yüksek öncelik.', secerek),
    oncelikk: cpu('Öncelikli, kesen', 'Küçük sayı yüksek öncelik.', secerek),
    rr: { ...cpu('Round Robin', 'Kuantum dolduğu anda gelen, kesilenden önce kuyruğa girer.', rr) },
    mlfq: { ad: 'Çok düzeyli geri bildirimli kuyruk', coz: mlfq,
      verilen: (p) => `<p><b>Çok düzeyli geri bildirimli kuyruk.</b> Q0: RR, q = ${p.q[0]} · Q1: RR, q = ${p.q[1]} · Q2: FCFS. Hepsi t = 0'da Q0'a girer; bitmeyen bir alt kuyruğa iner.</p>${surecTablo(p)}`,
      uret: (p) => ara(p, () => ({ ...p, p: dizi(3, () => [0, rnd(3, 40)]) }), (y) => y.p.some((x) => x[1] > 24) && y.p.some((x) => x[1] < 8) && y.p.some((x) => x[1] > 8 && x[1] < 24)) },
    rm: { ad: 'Rate Monotonic', coz: gercek,
      verilen: (p) => `<p><b>Rate Monotonic (RM)</b>, kesen. t = 0–${p.son} arası. Teslim, periyodun sonudur.</p>${tablo(['Görev', 'Periyot', 'Süre'], p.g.map((x, i) => [P(i), ...x]))}`,
      uret: (p) => gorevUret(p) },
    edf: { ad: 'Earliest Deadline First', coz: gercek,
      verilen: (p) => `<p><b>Earliest Deadline First (EDF)</b>, kesen. t = 0–${p.son} arası. Teslim, periyodun sonudur.</p>${tablo(['Görev', 'Periyot', 'Süre'], p.g.map((x, i) => [P(i), ...x]))}`,
      uret: (p) => gorevUret(p) },
    semafor: SEMAFOR,
    banker: BANKER,
    tespit: TESPIT,
    ilk: uyum('ilk', 'First-fit (ilk uyum)', 'Yeten ilk boşluk.', () => 0),
    eniyi: uyum('eniyi', 'Best-fit (en iyi uyum)', 'Yeten en küçük boşluk.', (a, b) => a - b),
    enkotu: uyum('enkotu', 'Worst-fit (en kötü uyum)', 'En büyük boşluk.', (a, b) => b - a),
    fifo: sayfa('FIFO', ''),
    lru: sayfa('LRU', ''),
    opt: sayfa('OPT (optimal)', 'Birden çok sayfa bir daha hiç istenmeyecekse belleğe önce giren çıkar.'),
    dfcfs: disk('FCFS (disk)', false, ''),
    sstf: disk('SSTF', false, ''),
    scan: disk('SCAN', true, 'Uçlar da birer durak.'),
    cscan: disk('C-SCAN', true, 'Uçlar da birer durak; dönüşü toplama kat.'),
    look: disk('LOOK', true, ''),
    clook: disk('C-LOOK', true, 'Dönüşü toplama kat.'),

    amdahl: hesap('Amdahl yasası', (p) => `<p>Bir programın paralelleştirilebilen kısmı <b>%${p.par}</b>. <b>${p.n} çekirdekte</b> hızlanma kaç kattır? Çekirdek sonsuza giderken sınır nedir?</p>`,
      (p) => { const S = (100 - p.par) / 100, h = 1 / (S + (1 - S) / p.n); return [[['Hızlanma', h], ['Üst sınır', 1 / S]], `<p>S = ${sayi(S)}. 1 / (${sayi(S)} + ${sayi(1 - S)}/${p.n}) = <b>${sayi(h)}</b>. Sınır 1/S = <b>${sayi(1 / S)}</b>.</p>`]; },
      () => ({ par: biri([50, 60, 75, 80, 90]), n: biri([2, 4, 8]) })),
    ustel: hesap('Üstel ortalama', (p) => `<p>Burst tahmini: <b>τ<sub>0</sub> = ${p.tau}, α = ${sayi(p.a)}</b>. Gerçek burst'ler sırayla <b>${p.t.join(', ')}</b> çıktı. Sonraki tahminleri bul.</p>`,
      (p) => { let x = p.tau; const c = [], a = p.t.map((t, i) => { const y = p.a * t + (1 - p.a) * x; c.push(`τ<sub>${i + 1}</sub> = ${sayi(p.a)}·${t} + ${sayi(1 - p.a)}·${sayi(x)} = <b>${sayi(y)}</b>`); x = y; return [`τ<sub>${i + 1}</sub>`, y]; }); return [a, `<p>${c.join('<br>')}</p>`]; },
      () => ({ tau: rnd(2, 8) * 2, a: biri([0.5, 0.5, 0.25]), t: dizi(3, () => rnd(1, 8) * 2) })),
    adres: hesap('Adres çevirme', (p) => `<p>Sayfa boyu <b>${p.boy} bayt</b>. Mantıksal adres <b>${p.adres}</b>. Sayfa numarası, ofset ve fiziksel adres?</p>${tablo(['Sayfa', 'Çerçeve'], p.tablo.map((c, i) => [i, c]))}`,
      (p) => { const s = taban(p.adres, p.boy), d = p.adres % p.boy, f = p.tablo[s]; return [[['Sayfa (p)', s], ['Ofset (d)', d], ['Fiziksel adres', f * p.boy + d]], `<p>${p.adres} = ${s} × ${p.boy} + ${d}. Sayfa ${s}, ${f}. çerçevede: ${f} × ${p.boy} + ${d} = <b>${f * p.boy + d}</b>.</p>`]; },
      () => { const boy = biri([1024, 2048, 4096]); return { boy, tablo: dizi(5, (i) => i + 2).sort(() => Math.random() - 0.5), adres: rnd(1, 4) * boy + rnd(10, 900) }; }),
    tlb: hesap('TLB ile EAT', (p) => `<p>Bellek erişimi <b>${p.t} ns</b>, TLB araması <b>${p.e} ns</b>, isabet oranı <b>%${p.h}</b>. Tek düzeyli sayfa tablosunda etkin erişim süresi (EAT) kaç ns?</p>`,
      (p) => { const a = p.h / 100, i = p.e + p.t, m = p.e + 2 * p.t, y = a * i + (1 - a) * m; return [[['EAT (ns)', y]], `<p>İsabet ${p.e} + ${p.t} = ${i}, ıska ${p.e} + 2·${p.t} = ${m}. ${sayi(a)}·${i} + ${sayi(1 - a)}·${m} = <b>${sayi(y)} ns</b>.</p>`]; },
      () => ({ t: biri([50, 80, 100, 120]), e: biri([5, 10, 20]), h: biri([80, 90, 95]) })),
    shata: hesap('Sayfa hatasıyla EAT', (p) => `<p>Bellek erişimi <b>${p.t} ns</b>, sayfa hatası hizmeti <b>${p.ms} ms</b>. Her <b>${p.bol.toLocaleString('tr-TR')}</b> erişimden biri sayfa hatası. EAT kaç ns?</p>`,
      (p) => { const s = p.ms * 1e6, y = (1 - 1 / p.bol) * p.t + s / p.bol; return [[['EAT (ns)', y]], `<p>${p.ms} ms = ${s.toLocaleString('tr-TR')} ns. EAT = ${p.t} + (${s.toLocaleString('tr-TR')} − ${p.t}) / ${p.bol.toLocaleString('tr-TR')} = <b>${sayi(y)} ns</b>, bellekten yaklaşık ${Math.round(y / p.t)} kat yavaş.</p>`]; },
      () => ({ t: biri([100, 200]), ms: biri([4, 5, 8, 10]), bol: biri([1000, 10000]) })),
    wss: hesap('Çalışma kümesi', (p) => `<p>Başvuru dizisi: <b>${p.dizi.join(' ')}</b>. Pencere <b>Δ = ${p.d}</b>. ${p.an[0]}. ve ${p.an[1]}. başvurudan hemen sonra çalışma kümesinin boyutu (WSS) kaçtır?</p>`,
      (p) => { const k = p.an.map((a) => p.dizi.slice(Math.max(0, a - p.d), a)), w = k.map((x) => [...new Set(x)].sort()); return [p.an.map((a, i) => [`${a}. başvurudan sonra`, w[i].length]), `<p>${p.an.map((a, i) => `${a}.: son ${p.d} başvuru ${k[i].join(' ')} → {${w[i].join(', ')}}, WSS = <b>${w[i].length}</b>`).join('<br>')}</p>`]; },
      (p) => ({ dizi: dizi(12, (i) => (i < 6 ? rnd(1, 4) : rnd(4, 7))), d: biri([4, 5, 6]), an: [rnd(6, 8), rnd(10, 12)] })),
    orantili: hesap('Orantılı tahsis', (p) => `<p><b>${p.m} çerçeve</b> orantılı dağıtılıyor. Süreç boyutları: <b>${p.s.map((x, i) => `${P(i)} = ${x}`).join(', ')}</b> sayfa. Aşağı yuvarla.</p>`,
      (p) => { const S = topla(p.s), a = p.s.map((x) => taban(x * p.m, S)); return [[...a.map((x, i) => [`${P(i)} çerçeve`, x]), ['Havuzda kalan', p.m - topla(a)]], `<p>S = ${S}. ${p.s.map((x, i) => `${P(i)}: ${x}/${S} × ${p.m} = ${sayi((x * p.m) / S)} → <b>${a[i]}</b>`).join('<br>')}</p>`]; },
      () => ({ m: biri([50, 62, 64, 80, 100]), s: [rnd(1, 4) * 5, rnd(5, 12) * 5, rnd(14, 30) * 5] })),
    buddy: hesap('Buddy sistemi', (p) => `<p>Buddy sisteminde <b>${p.blok} KB</b>'lık boş bölümden <b>${p.ist} KB</b> isteniyor. Kaç KB'lık blok verilir, kaç KB iç parçalanma olur, geride kaç boş blok kalır?</p>`,
      (p) => { let b = p.blok; const k = []; while (b / 2 >= p.ist) { b /= 2; k.push(b); } return [[['Verilen blok (KB)', b], ['İç parçalanma (KB)', b - p.ist], ['Boş blok sayısı', k.length]], `<p>${p.ist}, 2'nin üst kuvvetine yuvarlanır: <b>${b} KB</b>. Boşa ${b} − ${p.ist} = <b>${b - p.ist} KB</b>. Geride kalan boş bloklar: ${k.join(', ')} KB.</p>`]; },
      () => { const blok = biri([256, 512, 1024]), b = blok / biri([2, 4, 8]); return { blok, ist: rnd(b / 2 + 1, b - 1) }; }),
    raid: hesap('RAID kapasitesi', (p) => `<p><b>${p.n} disk</b>, her biri <b>${p.tb} TB</b>. Kullanılabilir kapasite kaç TB?</p>`,
      (p) => [[['RAID 0', p.n * p.tb], ['RAID 1+0', (p.n * p.tb) / 2], ['RAID 5', (p.n - 1) * p.tb], ['RAID 6', (p.n - 2) * p.tb]], `<p>RAID 0: ${p.n} × ${p.tb} (yedek yok). 1+0: yarısı ayna. RAID 5: bir disklik parite, ${p.n - 1} × ${p.tb}. RAID 6: iki disklik, ${p.n - 2} × ${p.tb}.</p>`],
      () => ({ n: biri([4, 6, 8, 10]), tb: rnd(1, 6) })),
    parite: hesap('Parite ile kurtarma', (p) => `<p>RAID 5 şeridi, çift parite (XOR). <b>${p.b}. disk bozuldu.</b> İçeriği neydi? (Bitleri boşluksuz yaz.)</p>${tablo(['Disk', 'İçerik'], p.d.map((x, i) => [i === p.d.length - 1 ? 'Parite' : `D${i + 1}`, i === p.b - 1 ? '?' : `<code>${x}</code>`]))}`,
      (p) => { const s = p.d.filter((_, i) => i !== p.b - 1); return [[[`D${p.b}`, p.d[p.b - 1]]], `<p>Sağlam disklerin ve paritenin XOR'u: ${s.join(' ⊕ ')} = <b>${p.d[p.b - 1]}</b>. Her sütunda 1'lerin sayısı çift olmalı.</p>`]; },
      () => { const d = dizi(3, () => dizi(4, () => rnd(0, 1))); d.push(dizi(4, (k) => (d[0][k] + d[1][k] + d[2][k]) % 2)); return { d: d.map((x) => x.join('')), b: rnd(1, 3) }; }),
    disksure: hesap('Disk erişim süresi', (p) => `<p><b>${p.rpm.toLocaleString('tr-TR')} RPM</b> disk, ortalama arama süresi <b>${p.ara} ms</b>. Ortalama dönme gecikmesi ve ortalama erişim süresi (arama + dönme) kaç ms?</p>`,
      (p) => { const g = 30000 / p.rpm; return [[['Dönme gecikmesi (ms)', g], ['Erişim süresi (ms)', g + p.ara]], `<p>Bir tur 60.000 / ${p.rpm.toLocaleString('tr-TR')} = ${sayi(2 * g)} ms, ortalama yarım tur: <b>${sayi(g)} ms</b>. Erişim ${p.ara} + ${sayi(g)} = <b>${sayi(g + p.ara)} ms</b>.</p>`]; },
      () => ({ rpm: biri([5400, 7200, 10000, 15000]), ara: rnd(3, 10) })),
  };

  function gorevUret(p) {
    return ara(p, () => { const a = biri([20, 30, 40, 50]), b = biri([50, 60, 70, 80, 100]); return { ...p, g: [[a, rnd(1, a / 5) * 5], [b, rnd(2, b / 10) * 5]], son: b }; },
      (y) => { const [a, b] = y.g, u = a[1] / a[0] + b[1] / b[0]; if (b[0] <= a[0] || b[0] % a[0] === 0 || u < 0.7 || u > 1 || a[1] >= a[0]) return false; const n = yurut(p.alg, y).adim.length; return n >= 4 && n <= 8; });
  }
  L.algo._yurut = yurut;
})(window.L = window.L || {});
