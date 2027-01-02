/*
 * satir.js — kod kutularında satır numarası ve "Satır satır" penceresi.
 *
 * Numaralar CSS'ten çizilir (code[data-no]::before): metin düğümü eklenmez, kopyalanan kodda ve ara.js'te görünmez.
 * Açıklamalar content/<ders>/satir.json'da durur (scripts/satir-uret.py üretir); anahtar, kutudaki metnin karmasıdır.
 */
(function (L) {
  'use strict';
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const dersler = {};   // ders → { karma: [özet, [[ilk, son, açıklama], …]] } sözü

  const satirlar = (s) => s.replace(/\n+$/, '').split('\n');
  /** Çizim ve formül kutuları numaralanmaz. */
  const kodMu = (s) => !/[┌└├│─═↗↘]/.test(s)
    && (/[;{]\s*(\/\/.*|\/\*.*)?$/m.test(s) || /^\s*(for|while|if|else|def|return|repeat)\b/m.test(s) || /^\s*[\w.]+(\s*=\s*[\w.]+)?\([^)]*(\)\s*)?$/m.test(s) || /^\s*\w+( = \w+)?\.\w+[([]/m.test(s)
      || /\b(MOVLW|MOVWF|BCF|BSF|CLRF|GOTO|BTFSS|BTFSC)\b/.test(s) || /^\s*(#!|#include|(awk|grep|cut|sort|cat|echo|chmod|sed) )/m.test(s));

  /** hepsi: kutu kod olmasa da numaralansın (açıklamalı derste UML ve çıktı kutuları da satır numarasıyla anlatılıyor). */
  function numarala(kok, hepsi) {
    kok.querySelectorAll('pre > code:not([data-no]):not([data-nosuz])').forEach((c) => {
      const s = satirlar(c.textContent);
      if (/^\s*1\.\s/.test(s[0]) || (!hepsi && !kodMu(c.textContent))) { c.dataset.nosuz = ''; return; }   // numarası metninde
      c.dataset.no = s.map((_, i) => i + 1).join('\n');
      c.style.setProperty('--nb', String(s.length).length);
    });
  }

  async function bagla(c, article) {
    numarala(article, c.java);
    if (!c.java) return;
    dersler[c.id] ||= fetch(`content/${c.id}/satir.json`).then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .catch(() => { delete dersler[c.id]; return {}; });
    const d = await dersler[c.id];
    article.querySelectorAll('.rd-kod').forEach((w) => {
      const kod = w.querySelector('pre').textContent, a = d[L.java.karma(kod)];
      if (!a || w.querySelector('[data-satir]')) return;
      const b = document.createElement('button');   // yazısı CSS'ten gelir, java.js'teki gibi
      b.type = 'button';
      b.dataset.satir = '';
      b.setAttribute('aria-label', 'Satır satır açıkla');
      b.title = 'Her satırın ne yaptığını göster';
      b.onclick = (e) => { e.stopPropagation(); ac(kod, a); };
      w.querySelector('pre').before(b);
    });
  }

  function ac(kod, [ozet, acik]) {
    const s = satirlar(kod), yaz = (t) => esc(t).replace(/`([^`]+)`/g, '<code>$1</code>');
    const numarali = /^\s*1\.\s/.test(s[0]);
    const dlg = document.createElement('dialog');
    dlg.className = 'rd-pencere rd-satir';
    dlg.setAttribute('aria-label', 'Satır satır açıklama');
    dlg.innerHTML = `<div class="rd-p-bar"><span class="rd-p-ad">Satır satır</span>
        <button type="button" class="rd-d" data-kapat aria-label="Kapat" title="Kapat (Esc)">×</button></div>
      <div class="rd-p-ic" tabindex="0"><p class="st-ozet">${yaz(ozet)}</p><ol>${acik.map(([a, b, t]) => `<li><div class="st-kod">${
        s.slice(a - 1, b).map((x, i) => (x.trim() ? `<i>${a + i}</i><code style="--g:${x.match(/^ */)[0].length}">${esc(numarali ? x.replace(/^\s*\d+\.\s?/, '') : x.trimStart())}</code>` : '')).join('')
      }</div><p>${yaz(t)}</p></li>`).join('')}</ol></div>`;
    let disari = false;
    dlg.onclose = () => dlg.remove();
    dlg.onpointerdown = (e) => { disari = e.target === dlg; };
    dlg.onclick = (e) => { if ((e.target === dlg && disari) || e.target.closest('[data-kapat]')) dlg.close(); };
    dlg.onkeydown = (e) => e.stopPropagation();   // ok tuşları alttaki sayfayı çevirmesin
    document.body.appendChild(dlg);
    dlg.showModal();
    dlg.querySelector('.rd-p-ic').focus();
  }

  /* Tekrar, test ve bulmaca ekranları kendi kutularını sonradan çizer. */
  new MutationObserver(() => document.querySelectorAll('.tk').forEach((x) => numarala(x))).observe(document.documentElement, { childList: true, subtree: true });

  L.satir = { bagla };
})(window.L = window.L || {});
