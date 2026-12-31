/* Kalıcı → Günlük eşitleme: cevap günlüğünden çalışma oturumları türetir ve Supabase'e gönderir.
   app.js'e dokunmaz; yalnızca localStorage'daki 'ogrenme.v2' kaydını okur. */

const SB_URL = 'https://jaqqapwfmhfjdkdipijw.supabase.co';
const SB_KEY = 'sb_publishable_dNPAKKKro3jO1qrsS_4QNw_hTwASc_y'; // herkese açık (publishable) anahtar
const GAP = 30 * 60 * 1000;
const SENT_KEY = 'gunluk.sync.sent';
const META_KEY = 'gunluk.sync.meta';
const OWNER_KEY = 'gunluk.sync.owner'; // bu cihazdaki oturumların son eşitlendiği kullanıcı
const SENT_MAX = 20000;

/* Saf fonksiyon: log -> kapanmış oturumlar. Son kaydı GAP'ten yeni olan oturum "açık" sayılıp atlanır. */
export function deriveSessions(log, titles = {}, now = Date.now()) {
  const recs = (Array.isArray(log) ? log : [])
    .filter((r) => r && Number.isFinite(r.t) && typeof r.map === 'string' && r.map.length > 0)
    .sort((a, b) => a.t - b.t);
  const groups = [];
  let g = null;
  for (const r of recs) {
    if (!g || g.map !== r.map || r.t - g.last.t > GAP) {
      g = { map: r.map, first: r, last: r, answers: 0, correct: 0 };
      groups.push(g);
    }
    g.last = r;
    if (!r.retry && r.level !== 'pretest') { g.answers++; if (r.ok) g.correct++; }
  }
  return groups
    .filter((s) => now - s.last.t > GAP)
    .map((s) => {
      /* r.t cevap (bitiş) anı, r.ms soruda geçen süre */
      const lead = Math.min(Math.max(Number(s.first.ms) || 0, 0), GAP);
      const start = s.first.t - lead;
      const end = s.last.t;
      const courseId = s.map.split('/')[0];
      return {
        client_key: `${s.map}@${s.first.t}`,
        course_id: courseId,
        course_title: titles[courseId] || courseId,
        map: s.map,
        started_at: new Date(start).toISOString(),
        ended_at: new Date(end).toISOString(),
        minutes: Math.max(1, Math.round((end - start) / 60000)),
        answers: s.answers,
        correct: s.correct,
      };
    });
}

/* ---------- tarayıcı kısmı ---------- */
if (typeof document !== 'undefined') init();

function init() {
  let sb = null;
  let user = null;
  let busy = false;        // eşitleme
  let loginBusy = false;   // giriş
  let status = '';   // panelde gösterilen kısa durum / hata
  let panelOpen = false;
  let pendingSync = false; // eşitleme sürerken gelen istek, bitince çalışır
  const jget = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const jset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* yok say */ } };

  /* --- arayüz --- */
  const css = document.createElement('style');
  css.textContent = `
  #gs-root{position:fixed;right:max(8px,env(safe-area-inset-right));bottom:max(8px,env(safe-area-inset-bottom));z-index:50;font:12px/1.4 system-ui,sans-serif;color:var(--ink)}
  #gs-badge{font:inherit;padding:3px 9px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--muted);cursor:pointer;opacity:.85}
  #gs-badge.ok{color:var(--accent);border-color:var(--accent-mid)}
  #gs-panel{position:absolute;right:0;bottom:30px;width:230px;padding:10px;border-radius:var(--radius);border:1px solid var(--line);background:var(--card);box-shadow:0 4px 16px rgba(0,0,0,.15)}
  #gs-panel[hidden]{display:none}
  #gs-panel input{width:100%;box-sizing:border-box;margin:0 0 6px;padding:6px;font:inherit;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--ink)}
  #gs-panel button{font:inherit;margin:2px 4px 2px 0;padding:4px 9px;border-radius:6px;border:1px solid var(--line);background:var(--bg);color:var(--ink);cursor:pointer}
  #gs-panel button.primary{background:var(--accent);color:var(--card);border-color:var(--accent)}
  #gs-panel p{margin:0 0 6px}
  #gs-panel .err{color:var(--no)}
  #gs-panel .note{color:var(--muted);font-size:11px}`;
  document.head.appendChild(css);

  const root = document.createElement('div');
  root.id = 'gs-root';
  root.innerHTML = `<button id="gs-badge" type="button" aria-haspopup="dialog" aria-expanded="false"></button>
    <div id="gs-panel" role="dialog" aria-label="Günlük eşitleme" hidden></div>`;
  document.body.appendChild(root);
  const badge = root.querySelector('#gs-badge');
  const panel = root.querySelector('#gs-panel');

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hhmm = (t) => new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

  /* Yerel oturumlar başka bir kullanıcıya eşitlenmişse, bu kullanıcıya onaysız gönderilmez. */
  const isForeign = () => { const o = jget(OWNER_KEY, null); return Boolean(user && o && o !== user.id); };

  function render() {
    root.hidden = !user; // oturum yoksa (misafir) rozet ve giriş formu gösterilmez; eşitleme sessizce kapalı kalır
    badge.textContent = user ? (isForeign() ? 'Günlük: onay gerek' : 'Günlük ✓') : 'Günlük\'e bağlan';
    badge.className = user && !isForeign() ? 'ok' : '';
    badge.setAttribute('aria-label', user ? 'Günlük eşitleme durumu' : 'Günlük\'e bağlan');
    badge.setAttribute('aria-expanded', String(panelOpen));
    panel.hidden = !panelOpen;
    if (!panelOpen) return;
    const err = status ? `<p class="err" role="alert">${esc(status)}</p>` : '';
    if (user && isForeign()) {
      panel.innerHTML = `<p>Bu cihazdaki oturumlar başka bir hesaba eşitlenmiş. Bu hesaba da gönderilsin mi?</p>${err}
        <button type="button" class="primary" data-a="confirm"${busy ? ' disabled' : ''}>Evet, gönder</button>
        <button type="button" data-a="out">Çıkış yap</button>`;
    } else if (user) {
      const m = jget(`${META_KEY}.${user.id}`, null);
      const line = m ? `Son eşitleme: ${hhmm(m.at)} · ${m.count} oturum gönderildi` : 'Henüz eşitleme yapılmadı';
      panel.innerHTML = `<p>${esc(line)}</p>${err}
        <button type="button" class="primary" data-a="sync"${busy ? ' disabled' : ''}>${busy ? 'Eşitleniyor…' : 'Şimdi eşitle'}</button>
        <button type="button" data-a="out">Çıkış yap</button>`;
    } else {
      panel.innerHTML = `<form><input type="email" name="e" placeholder="E-posta" autocomplete="username" required aria-label="E-posta">
        <input type="password" name="p" placeholder="Şifre" autocomplete="current-password" required aria-label="Şifre">${err}
        <button type="submit" class="primary"${loginBusy ? ' disabled' : ''}>Giriş yap</button>
        <p class="note">Aynı tarayıcıda Günlük'e giriş yaptıysan bu otomatik olur.</p></form>`;
    }
  }

  badge.addEventListener('click', () => { panelOpen = !panelOpen; render(); });
  panel.addEventListener('click', async (ev) => {
    const a = ev.target.closest('button')?.dataset.a;
    if (a === 'sync') sync(true);
    if (a === 'confirm') sync(true, true);
    if (a === 'out' && sb) { await sb.auth.signOut(); status = ''; render(); }
  });
  panel.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!sb) { status = 'Bağlantı kurulamadı, internetini kontrol et.'; render(); return; }
    const f = ev.target;
    if (loginBusy) return;
    loginBusy = true; status = ''; render();
    try {
      const { error } = await sb.auth.signInWithPassword({ email: f.e.value.trim(), password: f.p.value });
      if (error) {
        status = /invalid login/i.test(error.message) ? 'E-posta ya da şifre hatalı.'
          : /fetch|network/i.test(error.message) ? 'Bağlantı kurulamadı.' : 'Giriş yapılamadı.';
      }
    } catch (e) { status = 'Bağlantı kurulamadı.'; }
    loginBusy = false;
    render();
    /* başarılıysa onAuthStateChange devreye girer ve eşitler */
  });

  /* --- eşitleme --- */
  async function titles() {
    try {
      const r = await fetch('content/courses.json');
      const j = await r.json();
      return Object.fromEntries((j.courses || []).map((c) => [c.id, c.title]));
    } catch (e) { return {}; }
  }

  async function sync(manual, confirmed) {
    if (!sb || !user) return;
    if (busy) { pendingSync = true; return; }
    const uid = user.id;
    if (isForeign() && !confirmed) { render(); return; }
    const sentKey = `${SENT_KEY}.${uid}`;
    busy = true; if (manual) status = ''; render();
    let aborted = false; // oturum arada değişti: sonuç yazılmaz
    try {
      if (!jget(OWNER_KEY, null) || confirmed) jset(OWNER_KEY, uid);
      const log = jget('ogrenme.v2', null)?.log || [];
      const rows = deriveSessions(log, await titles(), Date.now());
      const sent = new Set(jget(sentKey, []));
      const save = () => jset(sentKey, [...sent].slice(-SENT_MAX));
      let fresh = rows.filter((r) => !sent.has(r.client_key));
      let count = 0;
      if (fresh.length) {
        const remote = new Set();
        for (let from = 0; ; from += 1000) {
          const { data, error } = await sb.from('study_sessions').select('client_key')
            .order('client_key').range(from, from + 999);
          if (error) throw error;
          data.forEach((d) => remote.add(d.client_key));
          if (data.length < 1000) break;
        }
        if (user?.id !== uid) { aborted = true; throw new Error('hesap değişti'); }
        remote.forEach((k) => sent.add(k));
        fresh = fresh.filter((r) => !remote.has(r.client_key));
        for (let i = 0; i < fresh.length; i += 200) {
          if (user?.id !== uid) { aborted = true; break; }
          const chunk = fresh.slice(i, i + 200);
          const payload = chunk.map((r) => ({ ...r, user_id: uid }));
          const { error: e2 } = await sb.from('study_sessions').upsert(payload, { onConflict: 'user_id,client_key', ignoreDuplicates: true });
          if (user?.id !== uid) { aborted = true; break; }
          if (e2) throw e2;
          chunk.forEach((r) => sent.add(r.client_key));
          count += chunk.length;
          save();
        }
        if (!aborted) save();
      }
      if (!aborted) {
        jset(`${META_KEY}.${uid}`, { at: Date.now(), count });
        status = '';
      }
    } catch (e) {
      if (!aborted && user?.id === uid) {
        const msg = String(e && e.message || e);
        status = /fetch|network|load failed/i.test(msg) ? 'Bağlantı yok, sonra yeniden denenecek.' : 'Eşitlenemedi: ' + msg.slice(0, 80);
      }
    }
    busy = false; render();
    if (pendingSync) { pendingSync = false; sync(false); }
  }

  /* --- kişisel içerik (ozel.js uygular) --- */
  async function ozelCek() {
    if (!sb || !user) return;
    const uid = user.id;
    try {
      const { data, error } = await sb.from('private_content').select('data').eq('user_id', uid).maybeSingle();
      if (error || !data || user?.id !== uid) return;
      const yeni = JSON.stringify(data.data);
      if (localStorage.getItem('ozel.v1') === yeni) return;
      localStorage.setItem('ozel.v1', yeni);
      window.dispatchEvent(new Event('ozel-icerik'));
    } catch (e) { /* bağlantı yok: cihazdaki kopya geçerli */ }
  }

  /* --- hocanın PDF'leri: özel depodaki dosyalara süreli adres (pdf.js kullanır) --- */
  const PDF_SURE = 12 * 3600; // saniye; yarısı dolunca yenilenir
  let pdfAni = 0;
  async function pdfCek() {
    if (!sb || !user || Date.now() - pdfAni < PDF_SURE * 500) return;
    const uid = user.id;
    pdfAni = Date.now();
    try {
      const { courses } = await (await fetch('content/courses.json')).json();
      const yollar = courses.flatMap((c) => Object.values(c.pdf || {}).map((f) => `${c.id}/${f}`));
      const { data, error } = await sb.storage.from('ders-pdf').createSignedUrls(yollar.map((y) => `${uid}/${y}`), PDF_SURE);
      if (error) throw error;
      if (user?.id === uid) window.L.pdf.yukle(Object.fromEntries(data.flatMap((x, i) => (x.signedUrl ? [[yollar[i], x.signedUrl]] : []))));
    } catch (e) { pdfAni = 0; /* bağlantı yok: etiketler düz yazı kalır, sonra yeniden denenir */ }
  }

  /* --- başlat --- */
  import('https://esm.sh/@supabase/supabase-js@2').then(async ({ createClient }) => {
    sb = createClient(SB_URL, SB_KEY);
    const { data } = await sb.auth.getSession();
    user = data.session?.user || null;
    render();
    sb.auth.onAuthStateChange((_ev, session) => {
      const was = user;
      user = session?.user || null;
      if (user?.id !== was?.id) status = '';
      if (user && user.id !== was?.id) setTimeout(() => { sync(false); ozelCek(); pdfCek(); }, 0);
      if (user?.id !== was?.id) pdfAni = 0;
      if (!user && was) { window.L.pdf.yukle({}); localStorage.removeItem('ozel.v1'); window.dispatchEvent(new Event('ozel-icerik')); }
      render();
    });
    sync(false);
    ozelCek();
    pdfCek();
    setInterval(() => { sync(false); pdfCek(); }, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { sync(false); pdfCek(); } });
  }).catch(() => { status = 'Günlük bağlantısı yüklenemedi.'; render(); });

  render();
}
