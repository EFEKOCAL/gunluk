import { DAYS, describe, discardFailed, flush, retryFailed, useOffline } from '../data/offline'

const hhmm = (iso: string) => new Date(iso).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

// Bağlantı durumu, gönderilmeyi bekleyen ve gönderilemeyen kayıtlar. Her şey yolundaysa hiçbir şey göstermez.
export default function OfflineBar() {
  const s = useOffline()
  if (!s.user) return null
  const { offline, pending, failed, syncing, mirrorAt } = s
  if (!offline && !pending && !failed.length) return null

  return (
    <section className="offline-bar" role="status" aria-live="polite">
      {offline ? (
        <p>
          <strong>Çevrimdışı</strong>
          {pending > 0 ? ` · ${pending} kayıt gönderilmeyi bekliyor` : ''}
          <small>
            Son {DAYS} günün kayıtları cihazda{mirrorAt ? ` (${hhmm(mirrorAt)} itibarıyla)` : ''}. Girdiğin kayıtlar burada saklanır,
            internet gelince kendiliğinden gönderilir.
          </small>
        </p>
      ) : pending > 0 ? (
        <p>
          {syncing ? `${pending} kayıt gönderiliyor…` : `${pending} kayıt gönderilmeyi bekliyor`}
          {!syncing && <button className="small" onClick={() => void flush()}>Şimdi gönder</button>}
        </p>
      ) : null}

      {failed.length > 0 && (
        <div className="offline-failed">
          <p className="error">{failed.length} kayıt gönderilemedi. Cihazda saklanıyor, silinmedi.</p>
          <ul>
            {failed.map((f) => (
              <li key={f.id}>
                <span>{describe(f)}</span>
                <small>{f.error}</small>
                <button
                  className="small"
                  onClick={() => { if (confirm('Bu kayıt veritabanına gönderilmeden silinecek. Emin misin?')) discardFailed(f.id) }}
                >
                  Vazgeç
                </button>
              </li>
            ))}
          </ul>
          <button className="small" onClick={retryFailed}>Tekrar dene</button>
        </div>
      )}
    </section>
  )
}
