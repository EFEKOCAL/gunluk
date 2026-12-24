/*
 * ozel.js — Kişisel kısımlar (çalışma planı, sınav tarihi) açık dosyalarda yoktur: private_content tablosundan gelir,
 * girişliyken yüklenen içeriğin üstüne yerleşir. Çeken: gunluk-sync.js; cihazdaki kopya OZEL anahtarında durur.
 */
(function (L) {
  'use strict';
  const OZEL = 'ozel.v1';   // { '<dosya>': [[yol, açık değer, özel değer], ...] }
  const OTURUM = 'sb-jaqqapwfmhfjdkdipijw-auth-token';

  function yamalar(dosya) {
    try {
      if (!JSON.parse(localStorage.getItem(OTURUM))?.user) return [];
      return JSON.parse(localStorage.getItem(OZEL))?.[dosya] || [];
    } catch (e) { return []; }
  }
  /** Yalnızca açık değer beklenen hâldeyse değiştirir: içerik sonradan yenilenip kaydıysa yanlış yere yazmaz. */
  L.ozel = function (dosya, veri) {
    for (const [yol, acik, ozel] of yamalar(dosya)) {
      const son = yol[yol.length - 1];
      const o = yol.slice(0, -1).reduce((x, k) => x?.[k], veri);
      if (o && (o[son] ?? null) === acik) o[son] = ozel;
    }
    return veri;
  };
})(window.L = window.L || {});
