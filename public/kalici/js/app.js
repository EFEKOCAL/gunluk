/*
 * app.js — Ders menüsü, harita, oturum akışı ve soru ekranları.
 *
 * Adresler: #/ ders menüsü · #/<ders> haritalar · #/<ders>/<chNN>/<harita-N> harita · #/<ders>/okuma/<chNN>/<sayfa>[/<s-e,...>|/u<N>] anlatım
 *           (son parça: aramadan gelen işaretlenecek aralıklar ya da slayta gidilen parça, ara.js).
 *           #/<ders>/tekrar tekrar yolu (tekrar.js) · #/<ders>/test/<vize|final> sınav testi (test.js) · #/<ders>/bulmaca kod bulmacaları (bulmaca.js) · #/<ders>/bolum/<n> hocanın bölümü (bolum.js).
 * Dersler, haritaları, anlatımları (readings) ve tekrar yolu (tekrar: true) content/courses.json'da listelenir.
 *
 * Oturum (2–5 dakika):
 *   1. Bugün açılacak kavramlar merak sorularıyla gösterilir.
 *   2. Her yeni kavram: zorunlu ön tahmin → kısa öğretim → tanıma sorusu.
 *   3. Ardından karışık blok: yeni kavramların ipuçlu hatırlama soruları ve vakti gelmiş tekrarlar.
 *   4. Yanlış yapılan soru oturum sonunda yeniden gelir; doğru cevaplanana kadar en fazla RETRY_MAX kez.
 * Her deneme store.log'a yazılır (ileride veritabanına taşınacak review_log).
 */
(function (L) {
  'use strict';

  const INDEX = 'content/courses.json';
  const KEY = 'ogrenme.v2';
  const OLD_KEY = 'ogrenme.v1';   // tek haritalı ilk sürüm: İS ch01/harita-1
  const READ_KEY = 'okuma.v1';    // anlatımlarda son okunan sayfa: { '<ders>/<chNN>': sayfa }; tekrar kayıtlarından ayrı
  const LV = ['pretest', 'recognize', 'cued', 'recall', 'apply', 'why', 'errorhunt', 'explain'];
  const LV_TR = { pretest: 'Ön tahmin', recognize: 'Tanıma', cued: 'Hatırlama', recall: 'Serbest hatırlama', apply: 'Uygulama', why: 'Neden?', errorhunt: 'Hata avı', explain: 'Anlat' };
  const CONF = [['high', 'Eminim'], ['mid', 'Sanırım'], ['low', 'Tahmin']];
  const RETRY_MAX = 2;
  const SRS = L.SRS;
  const app = document.getElementById('app');

  let COURSES = null;    // courses.json
  let COURSE = null;     // seçili ders
  let MAPKEY = null;     // '<ders>/<chNN>/<harita-N>'
  let MAP = null;
  let BY_ID = {};
  let LADDER = {};
  const MAPS = {};       // yüklenen haritalar, MAPKEY → JSON
  let store = load();
  let sess = null;
  let selected = null;

  /* ---------- kayıt ---------- */
  /* store: { maps: { MAPKEY: { nodes, lastItem } }, log: [], offset } */
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.maps) return s;
      const old = JSON.parse(localStorage.getItem(OLD_KEY));
      if (old && old.nodes) {
        const k = 'isletim-sistemleri/ch01/harita-1';
        return { maps: { [k]: { nodes: old.nodes, lastItem: old.lastItem || {} } },
          log: (old.log || []).map((e) => Object.assign({ map: k }, e)), offset: old.offset || 0 };
      }
    } catch (e) { /* gizli pencere */ }
    return { maps: {}, log: [], offset: 0 };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* yok say */ } }
  const today = () => SRS.today(store.offset);
  const mapState = (k) => store.maps[k] || (store.maps[k] = { nodes: {}, lastItem: {} });
  const cur = () => mapState(MAPKEY);
  const st = (id) => cur().nodes[id];

  /* ---------- yardımcılar ---------- */
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TR = { 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u', 'â': 'a', 'î': 'i', 'û': 'u' };
  function norm(s) {
    return String(s).toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, (c) => TR[c]).replace(/i̇/g, 'i')
      .replace(/[.()'"!?;:\-]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function lev(a, b) {
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  /** Boşluk doldurma: tam eşleşme 'exact', küçük yazım farkı ya da ek farkı 'near', değilse null. */
  function matchFill(ans, v) {
    const u = norm(v);
    if (ans.some((a) => norm(a) === u)) return 'exact';
    const near = ans.some((a) => { const n = norm(a); const tol = n.length >= 10 ? 2 : n.length >= 6 ? 1 : 0; return tol && lev(n, u) <= tol; });
    return near ? 'near' : null;
  }
  function shuffle(a) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  /** Öğretim metni: <br> ile ayrılan parçaları paragraf yapar (içerik değişmez). */
  const paras = (html) => html.split(/<br\s*\/?>/i).map((x) => x.trim()).filter(Boolean).map((x) => `<p>${x}</p>`).join('');
  function daysText(d) {
    if (d <= 0) return 'bugün';
    if (d === 1) return 'yarın';
    return d + ' gün sonra';
  }

  const TEKRAR = L.tekrar({ app, store: () => store, save, today, mapState, esc, shuffle, daysText });
  const TEST = L.test({ app, store: () => store, save, today, mapState, esc, shuffle });
  const BULMACA = L.bulmaca({ app, store: () => store, save, today, mapState, esc, shuffle });
  const ARA = L.ara({ app, esc, yukle: loadMap });
  const GORUNUM = L.gorunum({ app, esc, ara: ARA, yukle: loadMap, okundu });

  /* ---------- soru seçimi ---------- */
  function pick(node, level, exclude) {
    const ex = exclude || [];
    let start = LV.indexOf(level);
    for (let k = start; k < LV.length; k++) {
      const c = node.items.filter((it) => it.level === LV[k] && !ex.includes(it.id));
      if (c.length) return c[Math.floor(Math.random() * c.length)];
    }
    const any = node.items.filter((it) => it.level !== 'pretest' && !ex.includes(it.id));
    return any[0] || null;
  }
  /** Aynı basamaktan, mümkünse farklı bir soru; yoksa aynı soru. Basamak atlanmaz. */
  function sameLevel(node, level, avoid) {
    const c = node.items.filter((it) => it.level === level);
    const other = c.filter((it) => it.id !== avoid);
    const from = other.length ? other : c;
    return from.length ? from[Math.floor(Math.random() * from.length)] : null;
  }
  function pickForStage(node) {
    const lad = LADDER[node.id];
    const s = st(node.id);
    const level = lad[Math.min(s.stage || 0, lad.length - 1)];
    return sameLevel(node, level, cur().lastItem[node.id]) || pick(node, level);
  }

  /* ---------- oturum kurma ---------- */
  /** Henüz açılmamış kavramların en küçük grup numarası (sıradaki grup). */
  function nextGroup() {
    const w = MAP.nodes.filter((n) => !st(n.id));
    return w.length ? Math.min(...w.map((n) => n.unlock)) : null;
  }
  /** Haritada "sırada" sayılır mı: ön koşulları açık ve sıradaki grupta. */
  function isNext(n) { return !st(n.id) && n.unlock === nextGroup() && n.prereq.every((q) => st(q)); }

  function buildSession(force) {
    const t = today();
    const introduced = MAP.nodes.filter((n) => st(n.id));
    let reviews = introduced.filter((n) => st(n.id).due <= t).sort((a, b) => st(a.id).due - st(b.id).due).slice(0, 8);
    if (force && !reviews.length) {
      reviews = introduced.filter((n) => st(n.id).last < t).sort((a, b) => st(a.id).due - st(b.id).due).slice(0, 5);
    }
    // Tekrar yükü arttıkça yeni kavram sayısı azalır.
    const newLimit = Math.max(0, 4 - Math.floor(reviews.length / 2));
    const fresh = [];
    const waiting = MAP.nodes.filter((n) => !st(n.id));
    if (waiting.length && newLimit) {
      const group = nextGroup();
      for (const n of waiting) {
        if (fresh.length >= newLimit) break;
        if (n.unlock !== group) continue;
        if (n.prereq.every((p) => st(p) || fresh.includes(BY_ID[p]))) fresh.push(n);
      }
    }
    if (!fresh.length && !reviews.length) return null;

    const steps = [];
    if (fresh.length) steps.push({ k: 'intro', nodes: fresh });
    const used = {};
    for (const n of fresh) {
      const pre = n.items.find((it) => it.level === 'pretest');
      if (pre) steps.push({ k: 'item', node: n, item: pre });
      steps.push({ k: 'teach', node: n });
      const r = pick(n, 'recognize');
      used[n.id] = [r.id];
      steps.push({ k: 'item', node: n, item: r });
    }
    const mixed = [];
    for (const n of fresh) {
      const c = pick(n, 'cued', used[n.id]);
      if (c) mixed.push({ k: 'item', node: n, item: c });
    }
    for (const n of reviews) {
      const it = pickForStage(n);
      if (it) mixed.push({ k: 'item', node: n, item: it });
    }
    steps.push(...shuffle(mixed));
    return { steps, i: 0, res: {}, retried: {}, fresh: fresh.map((n) => n.id), started: Date.now(), correct: 0, graded: 0 };
  }

  /* ---------- sonuç kaydı ---------- */
  function record(step, ok, conf) {
    const { node, item } = step;
    store.log.push({ t: Date.now(), day: today(), map: MAPKEY, node: node.id, item: item.id, level: item.level, type: item.type,
      ok, conf: conf || null, ms: Date.now() - (step.shownAt || Date.now()), retry: !!step.retry });
    if (item.level === 'pretest') { save(); return; }
    if (!step.retry) {
      const r = sess.res[node.id] || (sess.res[node.id] = { ok: true, conf: 'high' });
      r.ok = r.ok && ok;
      const rank = { high: 2, mid: 1, low: 0 };
      if (conf && rank[conf] < rank[r.conf]) r.conf = conf;
      sess.graded++;
      if (ok) sess.correct++;
    }
    cur().lastItem[node.id] = item.id;
    // Doğru cevaplanana kadar yeniden sor (en fazla RETRY_MAX kez); mümkünse aynı basamaktan başka bir soru.
    const key = step.orig || item.id;
    if (!ok && (sess.retried[key] || 0) < RETRY_MAX) {
      sess.retried[key] = (sess.retried[key] || 0) + 1;
      const again = sameLevel(node, item.level, item.id) || item;
      sess.steps.push({ k: 'item', node, item: again, retry: true, orig: key });
    }
    save();
  }

  /** Oturumu kaydeder; özet satırlarını döndürür. */
  function commitSession() {
    const t = today();
    const rows = [];
    for (const id of Object.keys(sess.res)) {
      const r = sess.res[id];
      const node = BY_ID[id];
      const before = st(id);
      const after = sess.fresh.includes(id) && !before
        ? SRS.introduce(t, r.ok, r.conf)
        : SRS.review(before, t, r.ok, r.conf, LADDER[id].length - 1);
      const capped = SRS.capForExam(after, SRS.dayOf(COURSE && COURSE.exam), id);
      cur().nodes[id] = capped;
      rows.push({ node, ok: r.ok, after: capped });
    }
    save();
    return rows;
  }
  function finishSession() {
    const rows = commitSession();
    const s = sess;
    sess = null;
    renderSummary(s, rows);
  }

  /* ---------- ekranlar: ana sayfa ---------- */
  function depthOf(n, memo) {
    if (memo[n.id] != null) return memo[n.id];
    memo[n.id] = n.prereq.length ? 1 + Math.max(...n.prereq.map((p) => depthOf(BY_ID[p], memo))) : 0;
    return memo[n.id];
  }

  function mapSvg() {
    const memo = {};
    const rows = [];
    MAP.nodes.forEach((n) => { const d = depthOf(n, memo); (rows[d] = rows[d] || []).push(n); });
    const W = 400, RH = 92, top = 34;
    const pos = {};
    rows.forEach((row, d) => {
      // Ebeveynlerin ortalama konumuna göre sırala: oklar daha az kesişir.
      if (d) row.sort((a, b) => mean(a) - mean(b));
      const gap = W / row.length;
      row.forEach((n, k) => { pos[n.id] = { x: gap * (k + 0.5), y: top + d * RH }; });
    });
    function mean(n) { return n.prereq.reduce((s, p) => s + pos[p].x, 0) / n.prereq.length; }
    const H = top + (rows.length - 1) * RH + 46;
    const t = today();
    let edges = '';
    MAP.nodes.forEach((n) => n.prereq.forEach((p) => {
      const a = pos[p], b = pos[n.id];
      const on = st(p) && st(n.id);
      edges += `<line class="edge${on ? ' on' : ''}" x1="${a.x}" y1="${a.y + 44}" x2="${b.x}" y2="${b.y - 22}"/>`;
    }));
    let dots = '';
    MAP.nodes.forEach((n) => {
      const p = pos[n.id];
      const s = st(n.id);
      let cls = SRS.label(s, t);
      if (cls === 'new' && !isNext(n)) cls = 'locked';
      const R = SRS.currentR(s, t);
      const ring = R != null ? `<circle class="ring" cx="${p.x}" cy="${p.y}" r="20" pathLength="100" stroke-dasharray="${Math.round(R * 100)} 100" transform="rotate(-90 ${p.x} ${p.y})"/>` : '';
      dots += `<g class="dot ${cls}${selected === n.id ? ' sel' : ''}" data-id="${n.id}" tabindex="0" role="button" aria-label="${esc(n.title)}">
        ${ring}<circle cx="${p.x}" cy="${p.y}" r="15"/>
        <text class="lbl" x="${p.x}" y="${p.y + 36}">${esc(n.short)}</text></g>`;
    });
    return `<svg class="map" viewBox="0 0 ${W} ${H}" role="img" aria-label="Kavram haritası">${edges}${dots}</svg>`;
  }

  function nodeSheet(id) {
    const n = BY_ID[id];
    if (!n) return '';
    const s = st(id);
    const t = today();
    let state;
    if (!s) {
      const miss = n.prereq.filter((q) => !st(q));
      if (miss.length) state = 'Önce bağlı olduğu kavramlar açılmalı: ' + miss.map((q) => BY_ID[q].short).join(', ') + '.';
      else state = isNext(n) ? 'Sıradaki kavramlardan.' : 'Önceki grup açılınca sıra buna gelir.';
    } else {
      const R = SRS.currentR(s, t);
      state = `Hatırlama ihtimali yaklaşık %${Math.round(R * 100)} · sonraki tekrar ${daysText(s.due - t)} · basamak: ${LV_TR[LADDER[id][Math.min(s.stage, LADDER[id].length - 1)]]}`;
    }
    return `<section class="sheet">
      <h3>${esc(n.title)}</h3>
      <p class="curio">${esc(n.curiosity)}</p>
      <p class="muted small">${state}</p>
      ${s ? `<details><summary>Notu aç</summary><div class="teach">${paras(n.teach)}</div></details>` : ''}
    </section>`;
  }

  function renderHome() {
    const t = today();
    const introduced = MAP.nodes.filter((n) => st(n.id));
    const due = introduced.filter((n) => st(n.id).due <= t).length;
    const strong = introduced.filter((n) => SRS.label(st(n.id), t) === 'strong').length;
    const fading = introduced.filter((n) => SRS.label(st(n.id), t) === 'fading').length;
    const preview = buildSession(false);
    const newCount = preview ? preview.fresh.length : 0;
    let todayLine;
    if (preview) {
      const parts = [];
      if (newCount) parts.push(`${newCount} yeni kavram`);
      if (due) parts.push(`${Math.min(due, 8)} tekrar`);
      todayLine = 'Bugün: ' + parts.join(', ');
    } else {
      const next = introduced.length ? Math.min(...introduced.map((n) => st(n.id).due)) : null;
      todayLine = next != null ? `Bugünlük tamam. Sıradaki tekrar ${daysText(next - t)}.` : 'Harita tamamlandı.';
    }
    app.innerHTML = `
      <div class="home"><div class="home-main">
      <header class="top">
        <a class="back small" href="#/${COURSE.id}">← ${esc(COURSE.title)}</a>
        <div class="muted small">Bölüm ${MAP.chapter} · Harita ${MAP.map} · kaynak: ${esc(MAP.source)}, slayt ${esc(MAP.slides)}</div>
        <h1>${esc(MAP.title)}</h1>
        <div class="stats small">
          <span><b>${introduced.length}</b>/${MAP.nodes.length} açık</span>
          <span><b>${strong}</b> sağlam</span>
          ${fading ? `<span class="warn"><b>${fading}</b> soluyor</span>` : ''}
        </div>
      </header>
      ${mapSvg()}
      <div class="legend small muted">
        <span><i class="lg locked"></i>Kilitli</span><span><i class="lg new"></i>Sırada</span>
        <span><i class="lg learning"></i>Öğreniliyor</span><span><i class="lg strong"></i>Sağlam</span><span><i class="lg fading"></i>Soluyor</span>
      </div>
      </div><div class="home-side">
      <div id="sheet">${selected ? nodeSheet(selected) : '<p class="muted small center">Bir düğüme dokunursan ayrıntısını görürsün. Çember, hatırlama ihtimalini gösterir.</p>'}</div>
      <div class="cta">
        <p class="small">${todayLine}</p>
        ${preview ? '<button class="btn primary big" data-start>Başla</button>' : (buildSession(true) ? '<button class="btn big" data-force>Yine de tekrar et</button>' : '')}
      </div>
      <footer class="dev small muted">
        ${store.offset ? `<span>Deneme: ${store.offset} gün ileri sarıldı.</span>` : ''}
        <button class="link" data-ff>Zamanı 1 gün ileri al (deneme)</button>
        <button class="link" data-reset>Bu haritayı sıfırla</button>
      </footer>
      </div></div>`;
    app.querySelectorAll('.dot').forEach((g) => {
      const open = () => { selected = selected === g.dataset.id ? null : g.dataset.id; renderHome(); };
      g.addEventListener('click', open);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    });
    const go = (force) => { sess = buildSession(force); if (sess) renderStep(); };
    const b1 = app.querySelector('[data-start]'); if (b1) b1.onclick = () => go(false);
    const b2 = app.querySelector('[data-force]'); if (b2) b2.onclick = () => go(true);
    app.querySelector('[data-ff]').onclick = () => { store.offset = (store.offset || 0) + 1; save(); renderHome(); };
    app.querySelector('[data-reset]').onclick = () => {
      if (confirm('Bu haritanın ilerlemesi ve deneme kayıtları silinecek. Emin misin?')) {
        delete store.maps[MAPKEY];
        store.log = store.log.filter((e) => e.map !== MAPKEY);
        save(); selected = null; renderHome();
      }
    };
  }

  /* ---------- ekranlar: oturum ---------- */
  function frame(inner, step, mod) {
    const pct = Math.round((sess.i / sess.steps.length) * 100);
    const chip = step && step.item ? `<span class="chip lv-${step.item.level}">${LV_TR[step.item.level]}</span>` : '';
    return `<div class="sess${mod ? ' ' + mod : ''}"><div class="bar"><button class="x" data-quit aria-label="Oturumu bitir">✕</button>
      <div class="prog"><i style="width:${pct}%"></i></div></div>
      <article class="card">
        ${step && step.node ? `<div class="ctx small"><span class="muted">${esc(step.node.short)}</span>${chip}${step.retry ? '<span class="chip again">Tekrar</span>' : ''}</div>` : ''}
        ${inner}
      </article></div>`;
  }

  function bindQuit() {
    app.querySelector('[data-quit]').onclick = () => {
      if (confirm('Oturumu şimdi bitirirsen cevapladığın sorular kaydedilir. Bitirilsin mi?')) finishSession();
    };
  }

  function next() {
    sess.i++;
    if (sess.i >= sess.steps.length) finishSession(); else renderStep();
  }

  function renderStep() {
    const step = sess.steps[sess.i];
    step.shownAt = Date.now();
    window.scrollTo(0, 0);
    if (step.k === 'intro') return renderIntro(step);
    if (step.k === 'teach') return renderTeach(step);
    return renderItem(step);
  }

  function renderIntro(step) {
    app.innerHTML = frame(`
      <h2>Bugün açılacak kavramlar</h2>
      <p class="muted">Her birini önce tahmin edeceksin, sonra öğreneceksin. Yanlış tahmin sorun değil: tahmin etmek, ardından gelen öğrenmeyi güçlendirir.</p>
      <ol class="intro">${step.nodes.map((n) => `<li><b>${esc(n.title)}</b><span class="curio">${esc(n.curiosity)}</span></li>`).join('')}</ol>
      <button class="btn primary big" data-next>Tahminle başla</button>`, null);
    bindQuit();
    app.querySelector('[data-next]').onclick = next;
  }

  function renderTeach(step) {
    const n = step.node;
    const vis = n.visual && L.visuals[n.visual.id];
    app.innerHTML = frame(`
      <h2>${esc(n.title)}</h2>
      <div class="teach">${paras(n.teach)}</div>
      ${n.analogy ? `<p class="analogy"><span class="muted">Benzetme: </span>${esc(n.analogy)}</p>` : ''}
      ${vis ? '<div class="visual" data-vis></div>' : ''}
      <p class="muted small">Kaynak: slayt ${esc(n.slides)}</p>
      <button class="btn primary big" data-next>Anladım</button>`, step, vis ? 'wide' : '');
    if (vis) vis(app.querySelector('[data-vis]'), { analogy: true });
    bindQuit();
    app.querySelector('[data-next]').onclick = next;
  }

  function renderItem(step) {
    const it = step.item;
    const R = {
      mc: itemChoice, tf: itemChoice, fill: itemFill, order: itemOrder, classify: itemClassify, open: itemOpen
    }[it.type];
    R(step);
  }

  function confRow(label) {
    return `<div class="conf"><span class="small muted">${label || 'Ne kadar eminsin?'}</span>
      <div class="row">${CONF.map(([k, t]) => `<button class="btn" data-conf="${k}">${t}</button>`).join('')}</div>
      <p class="err small" hidden></p></div>`;
  }

  /* Çoktan seçmeli ve doğru/yanlış */
  function itemChoice(step) {
    const it = step.item;
    const isPre = it.level === 'pretest';
    const opts = it.type === 'tf' ? ['Doğru', 'Yanlış'] : it.opts;
    // Seçenek sırası her gösterimde karışır: cevabın yeri ezberlenmesin. data-k asıl sırayı tutar.
    const order = it.type === 'tf' ? [0, 1] : shuffle(opts.map((_, k) => k));
    let choice = null;
    const grid2 = it.type === 'tf' || opts.every((o) => o.replace(/<[^>]*>/g, '').length <= 45);
    app.innerHTML = frame(`
      <p class="q">${it.q}</p>
      <div class="opts${grid2 ? ' grid2' : ''}" data-choice>${order.map((k) => `<button class="opt" data-k="${k}">${opts[k]}</button>`).join('')}</div>
      ${isPre ? '' : confRow()}
      <div data-fb></div>`, step);
    bindQuit();
    const answerOk = (k) => (it.type === 'tf' ? (k === 0) === it.ans : k === it.ans);
    const reveal = (conf) => {
      app.querySelectorAll('.opt').forEach((b) => {
        const k = +b.dataset.k;
        b.disabled = true;
        if (answerOk(k)) b.classList.add('right');
        else if (k === choice) b.classList.add('wrong');
      });
      const conf$ = app.querySelector('.conf'); if (conf$) conf$.remove();
      const ok = answerOk(choice);
      record(step, ok, conf);
      const miss = !ok && it.miss && it.miss[String(choice)];
      feedback(step, ok, conf, miss);
    };
    app.querySelectorAll('.opt').forEach((b) => {
      b.onclick = () => {
        choice = +b.dataset.k;
        app.querySelectorAll('.opt').forEach((x) => x.classList.toggle('sel', x === b));
        const e = app.querySelector('.err'); if (e) e.hidden = true;
        if (isPre) reveal(null);
      };
    });
    app.querySelectorAll('[data-conf]').forEach((b) => {
      b.onclick = () => {
        if (choice == null) { const e = app.querySelector('.err'); e.textContent = 'Önce bir seçenek seç.'; e.hidden = false; return; }
        reveal(b.dataset.conf);
      };
    });
  }

  /* Boşluk doldurma */
  function itemFill(step) {
    const it = step.item;
    app.innerHTML = frame(`
      <p class="q">${it.q.replace(/___/g, '<span class="blank">___</span>')}</p>
      <input class="inp" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Cevabını yaz">
      ${confRow()}
      <div data-fb></div>`, step);
    bindQuit();
    const inp = app.querySelector('.inp');
    inp.focus();
    inp.oninput = () => { app.querySelector('.err').hidden = true; };
    app.querySelectorAll('[data-conf]').forEach((b) => {
      b.onclick = () => {
        const v = inp.value.trim();
        if (!v) { const e = app.querySelector('.err'); e.textContent = 'Önce cevabını yaz.'; e.hidden = false; inp.focus(); return; }
        const m = matchFill(it.ans, v);
        const ok = !!m;
        inp.disabled = true;
        inp.classList.add(ok ? 'right' : 'wrong');
        app.querySelector('.conf').remove();
        record(step, ok, b.dataset.conf);
        const extra = !ok ? `Doğru cevap: <b>${esc(it.ans[0])}</b>` : m === 'near' ? `Kabul edildi. Tam yazımı: <b>${esc(it.ans[0])}</b>` : '';
        feedback(step, ok, b.dataset.conf, null, extra);
      };
    });
  }

  /* Sıralama */
  function itemOrder(step) {
    const it = step.item;
    let pool = shuffle(it.ans);
    if (pool.join() === it.ans.join()) pool = pool.slice().reverse();
    const picked = [];
    app.innerHTML = frame(`
      <p class="q">${it.q}</p>
      <p class="small muted">Sırayla dokun. Yanlış eklediğini geri almak için listedekine dokun.</p>
      <ol class="picked"></ol>
      <div class="pool"></div>
      <button class="btn primary big" data-check>Kontrol et</button>
      <p class="err small" hidden></p>
      <div data-fb></div>`, step);
    bindQuit();
    const draw = () => {
      app.querySelector('.picked').innerHTML = picked.map((p, k) => `<li><button class="opt" data-p="${k}">${esc(p)}</button></li>`).join('');
      app.querySelector('.pool').innerHTML = pool.filter((p) => !picked.includes(p)).map((p) => `<button class="opt" data-v="${esc(p)}">${esc(p)}</button>`).join('');
      app.querySelectorAll('[data-v]').forEach((b) => { b.onclick = () => { picked.push(b.dataset.v); app.querySelector('.err').hidden = true; draw(); }; });
      app.querySelectorAll('[data-p]').forEach((b) => { b.onclick = () => { picked.splice(+b.dataset.p, 1); draw(); }; });
    };
    draw();
    app.querySelector('[data-check]').onclick = () => {
      if (picked.length < it.ans.length) { const e = app.querySelector('.err'); e.textContent = 'Önce bütün öğeleri sıraya koy.'; e.hidden = false; return; }
      const ok = picked.every((p, k) => p === it.ans[k]);
      app.querySelectorAll('.picked .opt').forEach((b, k) => { b.disabled = true; b.classList.add(picked[k] === it.ans[k] ? 'right' : 'wrong'); });
      app.querySelector('[data-check]').remove();
      record(step, ok, 'mid');
      feedback(step, ok, 'mid', null, ok ? '' : 'Doğru sıra:<ol>' + it.ans.map((a) => `<li>${esc(a)}</li>`).join('') + '</ol>');
    };
  }

  /* Sınıflandırma */
  function itemClassify(step) {
    const it = step.item;
    const keys = shuffle(Object.keys(it.ans));
    const pick$ = {};
    app.innerHTML = frame(`
      <p class="q">${it.q}</p>
      <div class="cls">${keys.map((k, i) => `<div class="cls-row" data-i="${i}"><span>${esc(k)}</span>
        <div class="row">${it.classes.map((c, j) => `<button class="chipbtn" data-c="${j}">${esc(c)}</button>`).join('')}</div></div>`).join('')}</div>
      <button class="btn primary big" data-check>Kontrol et</button>
      <p class="err small" hidden></p>
      <div data-fb></div>`, step);
    bindQuit();
    app.querySelectorAll('.cls-row').forEach((row) => {
      row.querySelectorAll('.chipbtn').forEach((b) => {
        b.onclick = () => {
          pick$[row.dataset.i] = it.classes[+b.dataset.c];
          row.querySelectorAll('.chipbtn').forEach((x) => x.classList.toggle('sel', x === b));
          app.querySelector('.err').hidden = true;
        };
      });
    });
    app.querySelector('[data-check]').onclick = () => {
      if (Object.keys(pick$).length < keys.length) { const e = app.querySelector('.err'); e.textContent = 'Her öğe için bir sınıf seç.'; e.hidden = false; return; }
      let ok = true;
      app.querySelectorAll('.cls-row').forEach((row) => {
        const k = keys[+row.dataset.i];
        const good = pick$[row.dataset.i] === it.ans[k];
        ok = ok && good;
        row.classList.add(good ? 'right' : 'wrong');
        if (!good) row.insertAdjacentHTML('beforeend', `<span class="small">Doğrusu: <b>${esc(it.ans[k])}</b></span>`);
        row.querySelectorAll('.chipbtn').forEach((x) => { x.disabled = true; });
      });
      app.querySelector('[data-check]').remove();
      record(step, ok, 'mid');
      feedback(step, ok, 'mid');
    };
  }

  /* Açık uçlu ve anlatım: anahtar noktalarla kendini değerlendirme */
  function itemOpen(step) {
    const it = step.item;
    const speak = it.level === 'explain';
    app.innerHTML = frame(`
      <p class="q">${it.q}</p>
      ${speak ? '<p class="small muted">Sesli anlat: kimse duymuyorsa yüksek sesle, değilse içinden ya da yazarak.</p>' : ''}
      <textarea class="inp" rows="4" placeholder="${speak ? 'İstersen kısaca not al' : 'Cevabını yaz'}"></textarea>
      <button class="btn primary big" data-show>Cevabı göster</button>
      <div data-kp></div>`, step);
    bindQuit();
    app.querySelector('[data-show]').onclick = () => {
      app.querySelector('[data-show]').remove();
      app.querySelector('textarea').disabled = true;
      app.querySelector('[data-kp]').innerHTML = `
        <p class="small"><b>Cevabında bunlar olmalıydı.</b> Hangilerini söyledin?</p>
        <div class="kps">${it.keypoints.map((k, i) => `<label class="kp"><input type="checkbox" data-i="${i}"> <span>${esc(k)}</span></label>`).join('')}</div>
        <button class="btn primary big" data-done>Devam</button>`;
      app.querySelector('[data-done]').onclick = () => {
        const got = app.querySelectorAll('.kps input:checked').length;
        const ok = got / it.keypoints.length >= 0.6;
        app.querySelectorAll('.kps input').forEach((x) => { x.disabled = true; });
        app.querySelector('[data-done]').remove();
        record(step, ok, 'mid');
        feedback(step, ok, 'mid', null, `${got} / ${it.keypoints.length} nokta`);
      };
    };
  }

  /* Geri bildirim */
  function feedback(step, ok, conf, miss, extra) {
    const it = step.item;
    const isPre = it.level === 'pretest';
    let head;
    if (isPre) head = ok ? 'Tahminin doğru.' : 'İyi tahmin denemesi. Şimdi öğrenelim.';
    else head = ok ? 'Doğru' : 'Yanlış';
    const hyper = !isPre && !ok && conf === 'high'
      ? '<p class="hyper">Emin olduğun bir hata: bunlar düzeltilince çok iyi akılda kalır. Açıklamayı dikkatle oku.</p>' : '';
    const lucky = !isPre && ok && conf === 'low'
      ? '<p class="small muted">Tahminle bildin. Bu kavram biraz daha erken tekrar gelecek.</p>' : '';
    const fb = app.querySelector('[data-fb]') || app.querySelector('.card');
    fb.insertAdjacentHTML('beforeend', `
      <div class="fb ${isPre ? 'pre' : ok ? 'ok' : 'no'}">
        <p class="fb-h">${head}</p>
        ${hyper}${lucky}
        ${miss ? `<p>${miss}</p>` : ''}
        ${extra ? `<div>${extra}</div>` : ''}
        ${it.why ? `<p class="why">${it.why}</p>` : ''}
        ${it.src === 'book' ? '<p class="small muted">Bu bilgi slaytta değil, ders kitabından eklendi.</p>' : ''}
        <button class="btn primary big" data-next>Devam</button>
      </div>`);
    const b = app.querySelector('[data-next]');
    b.onclick = next;
    b.focus({ preventScroll: true });
    b.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
  }

  /* Oturum özeti */
  function renderSummary(s, rows) {
    const t = today();
    const mins = Math.max(1, Math.round((Date.now() - s.started) / 60000));
    app.innerHTML = `
      <div class="sess"><article class="card">
        <h2>Oturum bitti</h2>
        <div class="stats">
          <span><b>${s.correct}</b>/${s.graded} ilk denemede doğru</span>
          <span><b>${mins}</b> dk</span>
        </div>
        <ul class="sum">${rows.map((r) => `<li>
          <span class="dot-s ${SRS.label(r.after, t)}"></span>
          <span><b>${esc(r.node.title)}</b><br><span class="small muted">${r.after.reps === 1 ? 'Yeni' : r.ok ? 'Hatırladın' : 'Zorlandın'}${r.after.reps === 1 && !r.ok ? ', zorlandın' : ''} · sonraki tekrar ${daysText(r.after.due - t)}</span></span></li>`).join('')}</ul>
        <p class="small muted">Yeni ve zorlandığın kavramlar yarın tekrar gelir. Hatırladıkların her seferinde daha uzun aralıklarla gelir.</p>
        <button class="btn primary big" data-home>Haritaya dön</button>
      </article></div>`;
    app.querySelector('[data-home]').onclick = renderHome;
  }

  /* ---------- ekranlar: ders menüsü ve ders sayfası ---------- */
  /** Bir haritanın durumu: açık kavram sayısı ve bugün vakti gelen tekrar sayısı (JSON'suz). */
  function mapCounts(k) {
    const ns = Object.values((store.maps[k] || {}).nodes || {});
    const t = today();
    return { open: ns.length, due: ns.filter((s) => s.due <= t).length };
  }

  function renderMenu() {
    app.innerHTML = `
      <div class="narrow">
      <header class="top">
        <h1>Ders kaynakları</h1>
      </header>
      <ul class="courses">${COURSES.courses.map((c) => {
        const keys = c.maps.map((m) => c.id + '/' + m);
        const due = keys.reduce((s, k) => s + mapCounts(k).due, 0) + TEKRAR.counts(c).due;
        const open = keys.reduce((s, k) => s + mapCounts(k).open, 0);
        const left = SRS.dayOf(c.exam) == null ? -1 : SRS.dayOf(c.exam) - today();
        const info = [left > 0 ? `sınava ${left} gün` : left === 0 ? 'sınav bugün' : '', c.bolumler ? c.bolumler.length + ' bölüm' : '', c.readings ? c.readings.length + ' anlatım' : '',
          c.maps.length ? `${c.maps.length} harita · ${open} kavram açık` : '', due ? `<b>${due} tekrar bekliyor</b>` : ''].filter(Boolean).join(' · ') || 'İçerik hazırlanıyor';
        return `<li><a class="course${c.maps.length || c.readings ? '' : ' empty'}" href="#/${c.id}">
          <span class="c-t">${esc(c.title)}</span><span class="small muted">${info}</span></a></li>`;
      }).join('')}</ul></div>`;
  }

  let pdfler = null;   // ekrandaki bölüm listesinin PDF bağlantılarını yazar; adresler sonradan gelince yeniden çağrılır
  window.addEventListener('ders-pdf', () => { if (pdfler) pdfler(); });
  /** bolum: hocanın bölüm numarası; verilirse yalnızca o bölümün anlatımları (2.1, 2.2 …) listelenir. */
  async function renderCourse(c, bolum) {
    const keys = c.maps.map((m) => c.id + '/' + m);
    const maps = await Promise.all(keys.map(loadMap));
    const readings = c.readings || [];
    const tk = TEKRAR.counts(c);
    const texts = await Promise.all(readings.map((r) => loadMap(c.id + '/okuma/' + r)));
    const yolVar = texts.some(L.yol.var), yaz = yolVar && L.yol.yaz(c.id);
    const hoca = (r) => { const n = r.pages.reduce((t, p) => t + p.html.split('class="rd-hoca"').length - 1, 0); return n ? ` · <b>${n} hoca sorusu</b>` : ''; };
    const yolDugme = (deger, ad, not) => `<button type="button" class="course" data-yol="${deger}" aria-pressed="${yaz === (deger === 'yaz')}">
      <span class="c-t">${ad}</span><span class="small muted">${not}</span></button>`;
    const liste = (keys) => `<ul class="courses readings">${keys.map((key) => {
      const r = texts[readings.indexOf(key)], bl = L.bolum.yer(c, key), ad = r.name.replace(/^Bölüm [\d.]+: /, '');
      const at = Math.min(lastRead()[c.id + '/' + key] || 0, r.pages.length);
      return `<li><a class="course" href="#/${c.id}/okuma/${key}/${at || 1}">
          <span><span class="chip">Anlatım</span></span>
          <span class="c-t">${bl ? `${bl.no} ${esc(ad)}` : c.bolumler ? esc(ad) : esc(r.title)}</span>
          <span class="small muted">${c.bolumler ? '' : esc(ad) + ' · '}${at ? `<b>kaldığın yer: sayfa ${at} / ${r.pages.length}</b>` : r.pages.length + ' sayfa'}${yaz && L.yol.var(r) ? ` · ${L.yol.kutu(r) ? L.yol.kutu(r) + ' kutu yazılacak' : 'vakit kalırsa'}` : ''}${hoca(r)}</span></a><div class="pdfler small" data-pdf="${key}" role="group" aria-label="Hocanın PDF'leri"></div></li>${key === c.vizeSonu ? '<li class="ayrac small"><span>Vize buraya kadar · sonrası final konuları</span></li>' : ''}`;
    }).join('')}</ul>`;
    const secim = yolVar ? `<div class="courses rd-yol" role="group" aria-label="Çalışma seçeneği">
        ${yolDugme('tum', 'Tüm kaynaklar', 'Her şey açık, ayrıntılarıyla oku')}
        ${yolDugme('yaz', 'Yaz ve geç', 'Kutuları deftere yaz, gerisini okuyup geç. Tekrarda sayfalara değil defterine dönersin')}</div>` : '';
    const bagla = () => {
      app.querySelectorAll('[data-yol]').forEach((b) => {
        b.onclick = async () => {
          L.yol.sec(c.id, b.dataset.yol === 'yaz');
          await renderCourse(c, bolum);
          app.querySelector(`[data-yol="${b.dataset.yol}"]`).focus({ preventScroll: true });
        };
      });
      pdfler = () => app.querySelectorAll('[data-pdf]').forEach((x) => L.pdf.liste(c, x, texts[readings.indexOf(x.dataset.pdf)]));
      pdfler();
      if (texts.length) ARA.bagla(c, readings, texts, app.querySelector('[data-gerisi]'));
    };
    if (bolum) {
      const b = c.bolumler[bolum - 1];
      app.innerHTML = `
      <div class="narrow">
      <header class="top">
        <a class="back small" href="#/${c.id}">← ${esc(c.title)}</a>
        <h1>Bölüm ${bolum}: ${esc(b.ad)}</h1>
      </header>
      ${ARA.kutu()}<div data-gerisi>
      ${secim}
      ${liste(b.okuma)}</div></div>`;
      return bagla();
    }
    const bolumler = c.bolumler ? `<h2>Bölümler</h2>
      <ul class="courses readings">${c.bolumler.map((b, i) => {
        const konular = b.okuma.map((key, j) => `${i + 1}.${j + 1} ${esc(texts[readings.indexOf(key)].name.replace(/^Bölüm [\d.]+: /, '').replace(/ \([^()]*\)$/, ''))}`);
        return `<li><a class="course" href="#/${c.id}/bolum/${i + 1}">
          <span><span class="chip">Bölüm ${i + 1}</span></span>
          <span class="c-t">${esc(b.ad)}</span>
          <span class="small muted">${b.not ? `<b>${esc(b.not)}</b> · ` : ''}${konular.join(' · ')}</span></a></li>`;
      }).join('')}</ul>
      ${liste(readings.filter((key) => !L.bolum.yer(c, key)))}` : '';
    app.innerHTML = `
      <div class="narrow">
      <header class="top">
        <a class="back small" href="#/">← Dersler</a>
        <h1>${esc(c.title)}</h1>
      </header>
      ${texts.length ? ARA.kutu() : ''}<div data-gerisi>
      ${bolumler}
      ${c.tekrar ? `${yolVar ? `<p class="tip small"><b>Önce</b> ${bolumler ? 'bölümünü açıp' : 'aşağıdaki iki seçenekten biriyle'} anlatımları geç. <b>Ertesi günden başlayarak</b> Tekrar yolu'nda soruları cevapla.</p>` : `<p class="tip small"><b>İki yol var.</b> <b>Defterle:</b> anlatımı oku, haritayı deftere çiz, örneği kapatıp çöz.
        <b>Tekrar yolu:</b> yazmadan kısa oku, hemen soruları cevapla, kartlar aralıklarla geri gelsin. En iyisi önce birincisi, ertesi günden başlayarak ikincisi.</p>`}
      <h2>Tekrar yolu</h2>
      <ul class="courses readings"><li><a class="course" href="#/${c.id}/tekrar">
        <span><span class="chip">Oku ve cevapla</span></span><span class="c-t">Kısa oku, soru cevapla</span>
        <span class="small muted">${tk.seen ? `${tk.seen} kart görüldü${tk.due ? ` · <b>${tk.due} kart bekliyor</b>` : ' · bugün bekleyen yok'}` : 'Deftere yazmadan, aralıklı tekrarla'}</span></a></li></ul>
      ${BULMACA.liste(c)}${TEST.liste(c)}
      ${texts.length && !bolumler ? '<h2>Anlatımlar</h2>' : ''}` : maps.length || !texts.length ? `<p class="tip small"><b>Önerilen sıra:</b> Önce kaynaktan çalış ve kitabı kapatıp hatırladıklarını deftere yaz.
        Sonra haritayı aç: site, yazdıklarını hatırlatarak ve aralıklı tekrarla kalıcı yapar.</p>` : `<p class="tip small"><b>Önerilen sıra:</b> Bölümün başındaki haritayı deftere çiz, anlatımı oku,
        çözümlü örneği kapatıp kendin yap, sonra pratiği çöz. Ertesi gün haritayı bakmadan yeniden çiz.</p>`}
      ${bolumler ? '' : secim}
      ${texts.length && !bolumler ? liste(readings) : ''}
      ${maps.length ? `<ul class="courses">${maps.map((m, i) => {
        const k = keys[i];
        const n = mapCounts(k);
        return `<li><a class="course" href="#/${k}">
          <span class="small muted">Bölüm ${m.chapter} · Harita ${m.map} · ${esc(m.source)}, slayt ${esc(m.slides)}</span>
          <span class="c-t">${esc(m.title)}</span>
          <span class="small muted">${n.open}/${m.nodes.length} kavram açık${n.due ? ` · <b>${n.due} tekrar bekliyor</b>` : ''}</span></a></li>`;
      }).join('')}</ul>` : texts.length ? '' : '<p class="muted">Bu dersin içeriği hazırlanıyor.</p>'}</div></div>`;
    bagla();
  }

  /* ---------- ekranlar: anlatım (kaynak okuma) ---------- */
  function lastRead() {
    try { return JSON.parse(localStorage.getItem(READ_KEY)) || {}; } catch (e) { return {}; }
  }
  function okundu(yol, sayfa) {
    try { localStorage.setItem(READ_KEY, JSON.stringify({ ...lastRead(), [yol]: sayfa })); } catch (e) { /* kayıt yoksa okuma sürer */ }
  }

  /* ---------- yükleme ve yönlendirme ---------- */
  async function loadMap(k) {
    if (!MAPS[k]) {
      const r = await fetch('content/' + k + '.json');
      if (!r.ok) throw new Error(r.status);
      MAPS[k] = L.bolum.cevir(COURSES.courses.find((c) => k.startsWith(c.id + '/')), L.ozel(k, await r.json()));
    }
    return MAPS[k];
  }

  function openMap(k, m) {
    if (MAPKEY !== k) selected = null;
    MAPKEY = k; MAP = m; BY_ID = {}; LADDER = {};
    m.nodes.forEach((n) => {
      BY_ID[n.id] = n;
      LADDER[n.id] = LV.filter((lv) => lv !== 'pretest' && n.items.some((it) => it.level === lv));
    });
    renderHome();
  }

  function fail() {
    app.innerHTML = '<article class="card"><h2>İçerik yüklenemedi</h2><p>Sayfayı bir yerel sunucu üzerinden aç (ör. <code>python -m http.server</code>). Dosyaya çift tıklayınca tarayıcı içerik dosyasını okumaz.</p><p><a href="#/">Derslere dön</a></p></article>';
  }

  async function route() {
    if (sess) { commitSession(); sess = null; }   // oturumdan geri tuşuyla çıkıldıysa cevaplananlar kaydedilir
    const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
    if (!GORUNUM.ayni(parts)) { GORUNUM.birak(); window.scrollTo(0, 0); }   // aynı bölümde okurken yer korunur
    GORUNUM.yaz();
    try {
      if (!COURSES) {
        const r = await fetch(INDEX);
        if (!r.ok) throw new Error(r.status);
        COURSES = L.ozel('courses', await r.json());
      }
      COURSE = COURSES.courses.find((c) => c.id === parts[0]) || null;
      document.title = COURSE ? 'Ders kaynakları · ' + COURSE.title : 'Ders kaynakları';
      if (!COURSE) return renderMenu();
      const mk = parts.length > 1 ? parts.join('/') : null;
      if (parts[1] === 'okuma' && (COURSE.readings || []).includes(parts[2])) {
        return GORUNUM.ciz(COURSE, parts[2], await loadMap(COURSE.id + '/okuma/' + parts[2]), parts[3], parts[4]);
      }
      if (parts[1] === 'tekrar' && COURSE.tekrar) return TEKRAR.home(COURSE, await loadMap(COURSE.id + '/tekrar'));
      if (parts[1] === 'test' && (COURSE.testler || []).some((x) => x.id === parts[2])) return TEST.home(COURSE, parts[2], await loadMap(COURSE.id + '/test'));
      if (parts[1] === 'bulmaca' && COURSE.bulmaca) return BULMACA.home(COURSE, await loadMap(COURSE.id + '/bulmaca'));
      if (parts[1] === 'bolum' && (COURSE.bolumler || [])[parts[2] - 1]) return await renderCourse(COURSE, +parts[2]);
      if (!mk || !COURSE.maps.includes(parts.slice(1).join('/'))) return await renderCourse(COURSE);
      openMap(mk, await loadMap(mk));
    } catch (e) { fail(); }
  }

  /* Klavye: 1–5 seçeneği seçer, Enter görünen [data-next] düğmesine basar (tek dinleyici). */
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const tag = e.target && e.target.tagName;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const a = app.querySelector(e.key === 'ArrowLeft' ? '[data-prev]' : '[data-forward]');
      if (a && !(e.target.closest && e.target.closest('pre, .rd-table'))) a.click();
    } else if (e.key >= '1' && e.key <= '5') {
      const b = app.querySelectorAll('[data-choice] .opt')[+e.key - 1];
      if (b && !b.disabled) b.click();
    } else if (e.key === 'Enter' && !/^(BUTTON|A|SUMMARY)$/.test(tag)) {
      const b = app.querySelector('[data-next]');
      if (b) { e.preventDefault(); b.click(); }
    }
  });

  window.addEventListener('hashchange', route);
  // Kişisel kısımlar (planlar, sınav tarihleri) geldi ya da değişti: içerik yeniden yüklenir. Soru oturumu bölünmez.
  window.addEventListener('ozel-icerik', () => {
    Object.keys(MAPS).forEach((k) => delete MAPS[k]);
    COURSES = null;
    if (!sess && !app.querySelector('.tk .card')) { GORUNUM.birak(); route(); }
  });
  GORUNUM.donus();   // adressiz açılışta kaldığı yere
  route();
})(window.L = window.L || {});
