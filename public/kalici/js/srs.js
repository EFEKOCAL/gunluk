/*
 * srs.js — Kavram bazında aralıklı tekrar.
 *
 * Her kavramın (düğümün) kendi hafıza durumu vardır:
 *   S     hafıza gücü (stability), gün cinsinden. Hatırlama ihtimalinin %90'a düşmesi için geçen süre.
 *   stage zorluk merdiveninde ulaşılan basamak (0 = tanıma)
 *   last  son çalışıldığı gün, due bir sonraki tekrar günü
 *
 * Hatırlama ihtimali FSRS'in unutma eğrisiyle hesaplanır: R(t) = (1 + t / (9·S))^-1.
 * Bir kavram, R hedef değere (%85) düştüğü gün tekrar gelir. Böylece başarı oranı
 * kendiliğinden %85 civarında kalır ("%85 kuralı").
 *
 * Bu, FSRS'in sadeleştirilmiş bir sürümüdür. Yeterli veri toplanınca gerçek FSRS
 * parametreleri review_log'dan öğrenilecek.
 */
(function (L) {
  'use strict';

  const TARGET = 0.85;
  const DAY_MS = 86400000;
  const WINDOW = 3;   // sınavdan önceki son tekrar penceresi (gün)

  const SRS = {
    TARGET,

    /** Bugünün gün numarası (yerel saat). offset: test için ileri sarılan gün sayısı. */
    today(offset) {
      const d = new Date();
      const local = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
      return Math.floor(local / DAY_MS) + (offset || 0);
    },

    /** t gün sonra hatırlama ihtimali. */
    retrievability(S, t) {
      if (!S) return 0;
      return Math.pow(1 + Math.max(0, t) / (9 * S), -1);
    },

    /** Hatırlama ihtimalinin TARGET'a düşmesi için geçen gün sayısı. */
    interval(S) {
      return Math.max(1, Math.round(9 * S * (1 / TARGET - 1)));
    },

    /** Kavramın bugünkü hatırlama ihtimali. Hiç öğrenilmediyse null. */
    currentR(st, today) {
      if (!st || st.intro == null) return null;
      return SRS.retrievability(st.S, today - st.last);
    },

    /** İlk tanıtımdan sonra durum. ok: oturumdaki ilk denemeler doğru mu. conf: en düşük güven. */
    introduce(today, ok, conf) {
      const S = ok ? (conf === 'low' ? 0.7 : 1.0) : 0.5;   // tahminle bilinen cevap tam sayılmaz
      return { intro: today, stage: ok ? 1 : 0, S, last: today, due: today + 1, reps: 1, lapses: ok ? 0 : 1 };
    },

    /**
     * Tekrardan sonra durum.
     * ok: oturumdaki ilk denemeler doğru mu. conf: 'high' | 'mid' | 'low' (en düşük güven).
     * maxStage: düğümün merdiveninde son basamağın sırası.
     */
    review(st, today, ok, conf, maxStage) {
      const R = SRS.retrievability(st.S, today - st.last);
      const n = Object.assign({}, st, { last: today, reps: (st.reps || 0) + 1 });
      if (ok) {
        // Unutmaya yakınken hatırlamak hafızayı daha çok güçlendirir (istenen zorluk).
        let f = 1.8 + 4 * (1 - R);
        if (conf === 'low') f *= 0.7;          // tahminle bilinen cevap tam sayılmaz
        n.S = Math.max(st.S + 1, st.S * f);
        n.stage = Math.min(maxStage, (st.stage || 0) + 1);
      } else {
        n.S = Math.max(0.4, st.S * 0.3);
        n.stage = Math.max(0, (st.stage || 0) - 1);
        n.lapses = (st.lapses || 0) + 1;
      }
      n.due = today + SRS.interval(n.S);
      return n;
    },

    /** 'YYYY-AA-GG' tarihinin gün numarası; geçersizse null. */
    dayOf(iso) {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
      return m ? Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY_MS) : null;
    },

    /**
     * Sınava göre tekrar gününü sınırlar: sınavdan önceki son 3 güne düşmeyen her kavram
     * o pencerede bir kez daha gelir. Pencere günü kavramın id'sine göre dağıtılır, yük tek güne yığılmaz.
     * Pencerenin içinde ya da sınavdan sonra çalışılan kavrama dokunmaz.
     */
    capForExam(st, exam, key) {
      if (exam == null || !st) return st;
      const start = exam - WINDOW;
      if (st.last >= start || st.due < start) return st;
      let h = 0;
      for (const c of String(key)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      return Object.assign({}, st, { due: Math.min(st.due, start + (h % WINDOW)) });
    },

    /** Haritadaki durum etiketi. */
    label(st, today) {
      if (!st || st.intro == null) return 'new';
      const R = SRS.currentR(st, today);
      if (R < 0.7) return 'fading';
      if (st.stage >= 3 && st.S >= 5) return 'strong';
      return 'learning';
    }
  };

  L.SRS = SRS;
})(window.L = window.L || {});
