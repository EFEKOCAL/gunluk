/* Odak ↔ Günlük veritabanı: blok ve kronometre kayıtları Supabase'te (study_sessions) yaşar.
   Satır anahtarı 'kg:' + entry.id; entry'nin tamamı `detail` (jsonb) sütununda saklanır.
   Oturum Günlük'ten gelir (aynı localStorage); oturum yoksa Odak yalnızca yerel çalışır. */

const SB_URL = 'https://jaqqapwfmhfjdkdipijw.supabase.co';
const SB_KEY = 'sb_publishable_dNPAKKKro3jO1qrsS_4QNw_hTwASc_y'; // herkese açık (publishable) anahtar
const STORE_KEY = 'kendinegel.v1';
const SENT_KEY = 'kendinegel.gunluk.sent';
const OWNER_KEY = 'kendinegel.gunluk.owner'; // bu cihazdaki kayıtların son eşitlendiği kullanıcı
const SENT_MAX = 20000;
const PAGE = 1000;
const OTHER = 'diger'; // app.js'teki OTHER ile aynı

/* app.js'teki tanımların aynısı */
const courseLabel = (e) => !e.course ? '' : e.course === OTHER ? `Diğer${e.courseOther ? `: ${e.courseOther}` : ''}` : e.course;
const validShare = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;

/* Saf fonksiyon: entries -> bitmiş bloklar (endTs dolu). Aktif blok atlanır.
   Aynı id birden çok kez varsa sonuncusu kalır.
   Satırın `sig` alanı yalnızca yerelde, değişiklik tespiti için kullanılır (gönderilmez). */
export function deriveBlocks(entries, _now = Date.now()) {
  const byKey = new Map();
  for (const e of Array.isArray(entries) ? entries : []) {
    if (!e || String(e.id ?? '').trim() === '' || !e.endTs || !Number.isFinite(e.ts) || !Number.isFinite(e.endTs)) continue;
    const share = validShare(e.focusShare) ? e.focusShare : null;
    const timer = Math.max(0, Math.round(e.actualMin || 0));
    const row = {
      source: 'kendine_gel',
      client_key: 'kg:' + String(e.id).trim(),
      course_id: e.course || null,
      course_title: courseLabel(e) || e.task || null,
      map: null,
      started_at: new Date(e.ts).toISOString(),
      ended_at: new Date(e.endTs).toISOString(),
      minutes: timer,
      net_minutes: share == null ? null : Math.max(0, Math.round((e.actualMin || 0) * share)),
      focus_share: share,
      distractions: (e.distr || []).length,
      task: e.task || null,
      answers: 0,
      correct: 0,
      detail: e,
    };
    const { course_id, course_title, task, started_at, ended_at, minutes, net_minutes, focus_share, distractions, detail } = row;
    const sig = JSON.stringify([course_id, course_title, task, started_at, ended_at, minutes, net_minutes, focus_share, distractions, detail]);
    byKey.delete(row.client_key); // sonuncusu kalsın (sıra da sona kayar)
    byKey.set(row.client_key, { ...row, sig });
  }
  return [...byKey.values()];
}

const sigOf = (e) => deriveBlocks([e])[0]?.sig;

/* store.js'teki validEntry'nin aynısı (uzaktan gelen kayıt yerel şemaya uymalı) */
const okEntry = (e) => e && typeof e.id === 'string' && Number.isFinite(e.ts) && Number.isFinite(e.endTs)
  && [0, 1, 2, 3, 4].includes(e.level) && (e.actualMin == null || Number.isFinite(e.actualMin))
  && (!e.feedback || ['evet', 'kismen', 'hayir'].includes(e.feedback.worked));

/* Uzak satır -> entry. detail varsa o; yoksa (eski satır) sütunlardan asgari entry kurulur. */
function entryFromRow(r) {
  const key = String(r?.client_key ?? '');
  if (!key.startsWith('kg:')) return null;
  const id = key.slice(3);
  const ts = Date.parse(r.started_at), endTs = Date.parse(r.ended_at);
  let e;
  if (r.detail && typeof r.detail === 'object' && !Array.isArray(r.detail)) {
    e = { ...r.detail, id };
    if (!Number.isFinite(e.endTs)) e.endTs = endTs;
  } else {
    e = { id, ts, endTs, actualMin: r.minutes, task: r.task || '', course: r.course_id || null, courseOther: '',
      focusShare: validShare(r.focus_share) ? r.focus_share : null, sw: true, plannedMin: null, level: 0, env: null,
      intv: null, plan: null, trigger: null, completed: true, feedback: null, distr: [], pauses: [] };
  }
  return okEntry(e) ? e : null;
}

/* Saf birleştirme: yerel state + uzak satırlar -> { state, sent, changed }.
   - deletedIds'tekiler atlanır.
   - Uzak yoksa eklenir; varsa `upd`'si daha yeniyse uzaktaki alınır. Aktif yerel blok ezilmez.
   - Yerelde olup uzakta olmayan bitmiş kayıt: daha önce gönderildiyse (sent) başka cihazda silinmiştir, kaldırılır;
     hiç gönderilmediyse kalır (sonra gönderilir).
   - Alınan/aynı olan kayıtların imzası sent'e yazılır ki geri gönderilmesin. */
export function mergeRemote(local, rows, sent, deletedIds = []) {
  const del = new Set(deletedIds);
  const nextSent = { ...sent };
  const remote = new Map();
  const remoteIds = new Set();
  for (const r of rows) {
    const e = entryFromRow(r);
    if (e) { remote.set(e.id, e); remoteIds.add(e.id); }
  }
  const localEntries = Array.isArray(local.entries) ? local.entries : [];
  const localIds = new Set(localEntries.map((e) => e.id));
  let changed = false;
  const out = [];
  for (const le of localEntries) {
    const key = 'kg:' + le.id;
    const re = remote.get(le.id);
    if (re && !del.has(le.id) && le.endTs) {
      if ((re.upd || 0) > (le.upd || 0)) {
        out.push(re); changed = true; nextSent[key] = sigOf(re);
        continue;
      }
      if (sigOf(le) === sigOf(re)) nextSent[key] = sigOf(re);
    } else if (!re && le.endTs && nextSent[key]) {
      changed = true; delete nextSent[key]; // başka cihazda silinmiş
      continue;
    }
    out.push(le);
  }
  for (const [id, re] of remote) {
    if (del.has(id) || localIds.has(id)) continue;
    out.push(re); changed = true; nextSent['kg:' + id] = sigOf(re);
  }
  if (changed) out.sort((a, b) => a.ts - b.ts);
  return { state: changed ? { ...local, entries: out } : local, sent: nextSent, changed };
}

/* ---------- tarayıcı kısmı ---------- */
if (typeof document !== 'undefined') init();

function init() {
  let sb = null;
  let user = null;
  let busy = false;         // gönder/çek çalışıyor
  let pending = null;       // çalışırken gelen istek: { pull }
  let status = '';          // kısa hata metni
  const jget = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const jset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* yok say */ } };

  /* --- arayüz: yalnızca hata ya da başka hesap uyarısı için küçük bir kutu --- */
  const css = document.createElement('style');
  css.textContent = `
  #od-note{position:fixed;right:max(8px,env(safe-area-inset-right));bottom:max(8px,env(safe-area-inset-bottom));z-index:50;max-width:260px;padding:8px 10px;border-radius:var(--radius);border:1px solid var(--line);background:var(--surface);color:var(--text);font:12px/1.4 system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.15)}
  #od-note[hidden]{display:none}
  #od-note p{margin:0 0 6px}
  #od-note p:last-child{margin:0}
  #od-note .err{color:var(--warn-text)}
  #od-note button{font:inherit;padding:4px 9px;border-radius:6px;border:1px solid var(--accent);background:var(--accent);color:var(--accent-ink);cursor:pointer}`;
  document.head.appendChild(css);
  const note = document.createElement('div');
  note.id = 'od-note';
  note.hidden = true;
  document.body.appendChild(note);

  /* Yerel kayıtlar başka bir kullanıcıya eşitlenmişse, bu kullanıcıya onaysız gönderilmez/çekilmez. */
  const isForeign = () => { const o = jget(OWNER_KEY, null); return Boolean(user && o && o !== user.id); };

  function render() {
    if (!user) { note.hidden = true; return; }
    if (isForeign()) {
      note.innerHTML = `<p>Bu cihazdaki kayıtlar başka bir hesaba ait. Bu hesaba da eklensin mi?</p><button type="button" data-a="confirm">Bu hesaba da ekle</button>`;
      note.hidden = false;
    } else if (status) {
      note.innerHTML = `<p class="err" role="alert"></p>`;
      note.firstChild.textContent = status;
      note.hidden = false;
    } else note.hidden = true;
  }
  note.addEventListener('click', (ev) => {
    if (ev.target.closest('button')?.dataset.a !== 'confirm' || !user) return;
    jset(OWNER_KEY, user.id);
    render();
    run(true);
  });

  const readSent = (sentKey) => { const s = jget(sentKey, {}); return (s && typeof s === 'object' && !Array.isArray(s)) ? s : {}; };

  /* Tek kuyruk: gönderme ve çekme aynı anda koşmaz. pull=true ise önce gönderir, sonra çeker. */
  async function run(pull) {
    if (!sb || !user) return;
    if (localStorage.getItem('gunluk.cihaz.sahip') === 'ornek') return; // örnek veriler hesaba gönderilmez (src/data/ornek.ts)
    if (busy) { pending = { pull: Boolean(pending?.pull || pull) }; return; }
    const uid = user.id;
    if (isForeign()) { render(); return; }
    if (!jget(OWNER_KEY, null)) jset(OWNER_KEY, uid);
    const sentKey = `${SENT_KEY}.${uid}`;
    busy = true;
    try {
      const sent = readSent(sentKey);
      const save = () => jset(sentKey, Object.fromEntries(Object.entries(sent).slice(-SENT_MAX)));
      const alive = () => user?.id === uid; // oturum arada değiştiyse sonuç yazılmaz

      /* 1) silinenleri veritabanından sil */
      const dels = (jget(STORE_KEY, null)?.deletedIds || []).filter((x) => typeof x === 'string' && x);
      for (let i = 0; i < dels.length && alive(); i += 200) {
        const ids = dels.slice(i, i + 200);
        const keys = ids.map((id) => 'kg:' + id);
        const { error } = await sb.from('study_sessions').delete().eq('user_id', uid).in('client_key', keys);
        if (!alive()) return;
        if (error) throw error;
        keys.forEach((k) => { delete sent[k]; });
        save();
        Store.update((s) => { s.deletedIds = (s.deletedIds || []).filter((x) => !ids.includes(x)); });
      }

      /* 2) değişen bitmiş kayıtları gönder */
      const rows = deriveBlocks(jget(STORE_KEY, null)?.entries || [], Date.now());
      const fresh = rows.filter((r) => sent[r.client_key] !== r.sig);
      for (let i = 0; i < fresh.length && alive(); i += 200) {
        const chunk = fresh.slice(i, i + 200);
        const payload = chunk.map(({ sig, ...r }) => ({ ...r, user_id: uid }));
        const { error } = await sb.from('study_sessions').upsert(payload, { onConflict: 'user_id,client_key' });
        if (!alive()) return;
        if (error) throw error;
        chunk.forEach((r) => { sent[r.client_key] = r.sig; });
        save();
      }

      /* 3) çek ve birleştir */
      if (pull && alive()) {
        const remoteRows = [];
        for (let from = 0; ; from += PAGE) {
          const { data, error } = await sb.from('study_sessions')
            .select('client_key, detail, started_at, ended_at, minutes, focus_share, distractions, task, course_id, course_title')
            .eq('user_id', uid).eq('source', 'kendine_gel').order('client_key').range(from, from + PAGE - 1);
          if (error) throw error;
          remoteRows.push(...data);
          if (data.length < PAGE) break;
        }
        if (!alive()) return;
        Store.reload();
        const local = Store.get();
        const m = mergeRemote(local, remoteRows, sent, local.deletedIds || []);
        Object.keys(sent).forEach((k) => { delete sent[k]; });
        Object.assign(sent, m.sent);
        save(); // sent önce yazılır: Store.replace'in tetiklediği gönderimde fresh boş kalır
        if (m.changed) {
          Store.replace(m.state);
          window.dispatchEvent(new Event('kendinegel:data'));
        }
      }
      status = '';
    } catch (e) {
      if (user?.id === uid) status = 'Kaydedilemedi, yeniden denenecek.';
    } finally {
      busy = false; // oturum değişip erken dönülse de kuyruk kilitli kalmasın
    }
    render();
    if (pending) { const p = pending; pending = null; run(p.pull); }
  }

  /* --- başlat --- */
  import('https://esm.sh/@supabase/supabase-js@2').then(async ({ createClient }) => {
    /* keepalive: blok bitince hemen başka sayfaya geçilirse (iframe kapanır) gönderim yarıda kesilmesin.
       Tarayıcı keepalive gövdesini ~64 KB ile sınırlar; büyük toplu gönderimler normal gider. */
    const kfetch = (u, o = {}) => fetch(u, typeof o.body === 'string' && o.body.length < 60000 ? { ...o, keepalive: true } : o);
    sb = createClient(SB_URL, SB_KEY, { global: { fetch: kfetch } });
    const { data } = await sb.auth.getSession();
    user = data.session?.user || null;
    render();
    sb.auth.onAuthStateChange((_ev, session) => {
      const was = user;
      user = session?.user || null;
      if (user?.id !== was?.id) status = '';
      if (user && user.id !== was?.id) setTimeout(() => run(true), 0);
      render();
    });
    run(true);
    setInterval(() => run(true), 5 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') run(true); });
    /* Blok ya da kronometre bitince (ya da kayıt düzenlenince) beklemeden gönder; yoksa Günlük'e geçildiğinde
       kayıt henüz gitmemiş olur. Store, app.js'teki global. */
    let saveTimer = 0;
    if (typeof Store !== 'undefined' && Store.onSave) Store.onSave(() => { clearTimeout(saveTimer); saveTimer = setTimeout(() => run(false), 300); });
  }).catch(() => { /* yüklenemezse Odak yerel çalışır */ });
}
