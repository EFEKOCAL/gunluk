/*
 * java.js — Java kod kutularındaki "Çalıştır" düğmesi: kodu hazır hâlde OneCompiler'ın gömülü düzenleyicisinde açar ve çalıştırır.
 *
 * Çalışacak programlar content/<ders>/calistir.json'da durur (scripts/java-hazirla.py üretir, her birini derleyip dener);
 * anahtar, kutudaki metnin karmasıdır. Orada olmayan kutuda (pencereli program, yarım parça) düğme çıkmaz.
 * Kod kutudan üçüncü tarafa yalnızca düğmeye basılınca gider.
 */
(function (L) {
  'use strict';
  const YER = 'https://onecompiler.com';
  const programlar = {};   // ders → { karma: program } sözü

  /** java-hazirla.py'deki karma() ile aynı. */
  function karma(s) {
    let h = 5381;
    for (const c of s) h = (Math.imul(h, 33) + c.codePointAt(0)) >>> 0;
    return h.toString(16);
  }

  async function bagla(c, article) {
    if (!c.java) return;
    programlar[c.id] ||= fetch(`content/${c.id}/calistir.json`).then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .catch(() => { delete programlar[c.id]; return {}; });
    const p = await programlar[c.id];
    article.querySelectorAll('.rd-kod').forEach((w) => {
      const kod = p[karma(w.querySelector('pre').textContent)];
      if (!kod || w.querySelector('[data-calistir]')) return;
      const b = document.createElement('button');   // yazısı CSS'ten gelir: metin düğümü ara.js'in konumlarını kaydırır
      b.type = 'button';
      b.dataset.calistir = '';
      b.setAttribute('aria-label', 'Çalıştır');
      b.title = 'Kodu hazır aç ve çalıştır';
      b.onclick = (e) => { e.stopPropagation(); ac(kod); };
      w.prepend(b);
    });
  }

  function ac(kod) {
    const tema = document.documentElement.dataset.theme === 'light' ? '' : '&theme=dark';
    const dar = window.innerWidth < 800;   // telefonda düzenleyicinin kendi Run düğmesi ve konsolu sığmaz: ikisi de bizden
    const dlg = document.createElement('dialog');
    dlg.className = 'rd-pencere rd-java';
    dlg.setAttribute('aria-label', 'Java kodunu çalıştır');
    dlg.innerHTML = `<div class="rd-p-bar">
        <span class="rd-p-ad">${dar ? '' : "Kodu değiştir, sonra Run'a bas"}</span>
        <button type="button" class="btn" data-bastan>Baştan al</button>
        ${dar ? '<button type="button" class="btn primary" data-kos>Çalıştır</button>' : ''}
        <button type="button" class="rd-d" data-kapat aria-label="Kapat" title="Kapat (Esc)">×</button></div>
      <p class="rd-java-not small muted" role="status">Java düzenleyicisi açılıyor…</p>
      <iframe title="Java düzenleyicisi" allow="clipboard-read; clipboard-write"
        src="${YER}/embed/java?listenToEvents=true&codeChangeEvent=true&hideLanguageSelection=true&hideNew=true&hideTitle=true${dar ? '&hideResult=true&hideRun=true&hideStdin=true' : ''}${tema}"></iframe>
      ${dar ? '<pre class="rd-java-cikti" role="status" aria-label="Çıktı"></pre>' : ''}`;
    const pencere = dlg.querySelector('iframe'), not = dlg.querySelector('.rd-java-not');
    const yolla = (m) => pencere.contentWindow.postMessage(m, YER);
    const cikti = dlg.querySelector('.rd-java-cikti');
    let hazir = false, sayac = null;
    const kos = () => { if (cikti) { cikti.textContent = 'Çalışıyor…'; cikti.classList.remove('hata'); } yolla({ eventType: 'triggerRun' }); };
    /** Düzenleyici hazır olduğunu haber vermez: kodu aldığını bildirene kadar yeniden yollanır, sonra çalıştırılır. */
    function yukle() {
      clearInterval(sayac);
      const at = () => yolla({ eventType: 'populateCode', language: 'java', files: [{ name: 'Main.java', content: kod }] });
      hazir = false;
      sayac = setInterval(at, 600);
      if (not.hidden) at();
    }
    function dinle(e) {
      if (e.source !== pencere.contentWindow || e.origin !== YER || !e.data || !Array.isArray(e.data.files)) return;
      if (!hazir && e.data.files.some((f) => f.content === kod)) {
        hazir = true;
        clearInterval(sayac);
        not.hidden = true;
        setTimeout(kos, 500);
      }
      const r = e.data.result;
      if (cikti && r && (r.stdout != null || r.stderr != null)) {
        cikti.textContent = [r.stdout, r.stderr || r.exception].filter(Boolean).join('\n') || '(çıktı yok)';
        cikti.classList.toggle('hata', !!(r.stderr || r.exception));
      }
    }
    pencere.onload = yukle;
    const gec = setTimeout(() => { if (!hazir) not.textContent = 'Düzenleyici açılmadı. İnternet bağlantını kontrol edip yeniden dene.'; }, 15000);
    window.addEventListener('message', dinle);
    dlg.onclose = () => { clearTimeout(gec); clearInterval(sayac); window.removeEventListener('message', dinle); dlg.remove(); };
    let disari = false;
    dlg.onpointerdown = (e) => { disari = e.target === dlg; };
    dlg.onclick = (e) => { if ((e.target === dlg && disari) || e.target.closest('[data-kapat]')) dlg.close(); };
    dlg.onkeydown = (e) => e.stopPropagation();   // ok tuşları alttaki sayfayı çevirmesin
    dlg.querySelector('[data-bastan]').onclick = () => { if (hazir) yukle(); };
    if (dar) dlg.querySelector('[data-kos]').onclick = () => { if (hazir) kos(); };
    document.body.appendChild(dlg);
    dlg.showModal();
  }

  L.java = { bagla, ac, karma };
})(window.L = window.L || {});
