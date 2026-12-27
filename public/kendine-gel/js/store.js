// localStorage sarmalayıcısı. Tüm veri yalnızca kullanıcının tarayıcısında kalır.
// Şema sürümü (v) değiştikçe migrate() eski veriyi yeni alanlara taşır.
const Store = (() => {
  const KEY = "kendinegel.v1";
  const VERSION = 2;
  // Site sahibinin dersleri ve yoklama aralıkları yalnızca oturum açıkken (Günlük'e giriş yapılmışsa) varsayılan olur;
  // misafir boş listeyle başlar ve kendi derslerini "Ders ekle"den girer. Oturum Günlük ile aynı localStorage'da durur.
  const OWNER_COURSES = ["İşletim Sistemleri", "Sinyaller ve Sistemler", "Mikrodenetleyiciler", "Yapay Sinir Ağları", "Nesne Yönelimli Programlama", "Atatürk İlkeleri ve İnkılap Tarihi", "Algoritma Analizi"];
  const OWNER_NOATTEND = [{ from: "2026-11-16", to: "2026-11-20", label: "Vize haftası" }];
  const signedIn = () => { try { return !!JSON.parse(localStorage.getItem("sb-jaqqapwfmhfjdkdipijw-auth-token"))?.user; } catch { return false; } };
  const emptyPrefs = () => { const own = signedIn(); return { env: null, minutes: 20, goalMin: 120, introSeen: false, notifAsked: false, wakeLock: true, plans: [], lastExport: null,
    // Yoklama alınmayan aralıklar (sınav haftası vb.).
    noAttend: own ? OWNER_NOATTEND : [],
    // Blok başlatırken buton olarak çıkan dersler ("Diğer" ayrıca her zaman bulunur). Formdan düzenlenebilir.
    courses: own ? OWNER_COURSES : [] }; };
  // schedule: haftalık ders programı, attend: yoklama kayıtları (ayrıntı app.js → Program).
  const empty = () => ({ v: VERSION, entries: [], active: null, break: null, prefs: emptyPrefs(), guide: {}, prep: null, tomorrow: null, weekly: null, schedule: [], attend: {}, deletedIds: [] });
  let mem = null, saveFailed = false;

  function migrate(d) {
    const out = Object.assign(empty(), d);
    out.prefs = { ...emptyPrefs(), ...(d.prefs || {}) };
    out.guide = d.guide || {};
    out.schedule = Array.isArray(d.schedule) ? d.schedule : [];
    out.attend = d.attend && typeof d.attend === "object" ? d.attend : {};
    // Bu cihazda silinen, veritabanından henüz silinmemiş kayıt id'leri (odak-db.js siler ve boşaltır).
    out.deletedIds = Array.isArray(d.deletedIds) ? d.deletedIds : [];
    // v1 → v2: focusShare (bloğun odaklı kısmı) ve distr (dağılma kaydı) alanları.
    // pauses: blok içi duraklatmalar [{t, min, note, dur(ms), over}].
    // course: ders adı, "diger" ya da null; courseOther: "Diğer" seçildiyse serbest metin.
    out.entries = (d.entries || []).map(e => ({ focusShare: null, distr: [], trigger: null, pauses: [], course: null, courseOther: "", ...e }));
    out.v = VERSION;
    return out;
  }
  function load() {
    if (mem) return mem;
    try { const raw = JSON.parse(localStorage.getItem(KEY)); mem = raw ? migrate(raw) : empty(); }
    catch { mem = empty(); }
    return mem;
  }
  const saveListeners = [];
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(mem)); saveFailed = false; }
    catch { saveFailed = true; }
    saveListeners.forEach(f => { try { f(); } catch {} });
  }

  const validEntry = e => e && typeof e.id === "string" && Number.isFinite(e.ts)
    && [0, 1, 2, 3, 4].includes(e.level) && (e.actualMin == null || Number.isFinite(e.actualMin))
    && (!e.feedback || ["evet", "kismen", "hayir"].includes(e.feedback.worked));

  return {
    KEY, signedIn,
    get: () => load(),
    // Başka sekmede yazılmış olabilecek veriyi ezmemek için her yazmadan önce yeniden okunur.
    // Değişen ya da yeni entry'lere `upd` (ms) yazılır: cihazlar arası birleştirmede en yeni kazanır.
    update(fn) {
      mem = null; const s = load();
      const before = new Map(s.entries.map(e => [e.id, JSON.stringify(e)]));
      fn(s);
      const now = Date.now();
      s.entries.forEach(e => { if (before.get(e.id) !== JSON.stringify(e)) e.upd = now; });
      save();
    },
    reload() { mem = null; },
    failed: () => saveFailed,
    exportJSON: () => JSON.stringify(load(), null, 2),
    // Dosyayı doğrular, geçersiz kayıtları atar. Aktif blok / mola içe aktarılmaz.
    parseImport(text) {
      const d = JSON.parse(text);
      if (!d || !Array.isArray(d.entries)) throw new Error("Geçersiz dosya");
      const good = d.entries.filter(validEntry);
      return { data: migrate({ ...d, entries: good, active: null, break: null }), dropped: d.entries.length - good.length };
    },
    replace(data) { mem = data; save(); },
    // Her yazmadan sonra çağrılır (ör. dosyaya otomatik kayıt).
    onSave: f => saveListeners.push(f),
  };
})();
