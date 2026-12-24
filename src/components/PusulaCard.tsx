import { useState } from 'react'
import { Link } from 'react-router-dom'
import { parseWakePlan, type WakePlan } from '../checkin'
import KasYorgunlugu from './KasYorgunlugu'
import KalkisPlani from './KalkisPlani'
import { fmtClock } from '../sleep'
import { usePusula } from '../data/checkin'
import { useStudyPlan } from '../data/plan'

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))
const HINT_KEY = 'pusula_ipucu'
const BLOCK_KEY = 'pusula_engel'
const WAKE_KEY = 'pusula_kalkis'
const MINS = [5, 10, 15, 20, 25, 30, 45, 60, 90] // Odak'ın (kendine-gel app.js) blok süreleri
const gap = { margin: '.5rem 0 0' }

// Gün sayfasının "Bugün" kartı: tek sonraki adım, kalkış planı, akşam yatış hedefi, isteğe bağlı kas yorgunluğu.
export default function PusulaCard({ today }: { today: string }) {
  const { checkin, bed, lastWake, loggedToday, pending, error, sleepError } = usePusula(today)
  const study = useStudyPlan(today)
  const [hint, setHint] = useState(() => localStorage.getItem(HINT_KEY) ?? '')
  const [block, setBlock] = useState(() => localStorage.getItem(BLOCK_KEY) ?? '')

  const [wakePlan, setWakePlan] = useState(() => parseWakePlan(localStorage.getItem(WAKE_KEY)))
  function saveWakePlan(p: WakePlan | null) {
    if (p) localStorage.setItem(WAKE_KEY, JSON.stringify(p))
    else localStorage.removeItem(WAKE_KEY)
    setWakePlan(p)
  }
  const hour = new Date().getHours()

  const s = study.data

  function step() {
    if (!s) return <p className={study.error ? 'error' : 'muted'} style={gap}>Ders: {study.error ? msg(study.error) : 'yükleniyor…'}</p>
    if (s.hit) return <p style={gap}>Bugünün dersi tamam.</p>
    const len = s.p.done === 0 ? 10 : s.blocks.len
    const dk = [...MINS].reverse().find((m) => m <= len) ?? MINS[0]
    const recall = s.p.done === 0 && s.course?.last != null // günün ilk bloğu, daha önce çalışılmış ders
    const query = new URLSearchParams({ dk: String(dk), ...(s.course && { ders: s.course.name }), ...(recall && { hatirla: '1' }) })
    return (
      <div style={gap}>
        <p style={{ margin: 0 }}><strong>{hint.trim() && `${hint.trim()}: `}{s.course?.name ?? 'Çalışma'}, {dk} dk</strong></p>
        <p className="muted" style={{ margin: '.15rem 0 .5rem' }}><small>Önce telefonu başka odaya koy.{recall && ' İlk 5 dakika: bakmadan, hatırladıklarını yaz.'}</small></p>
        <div className="emptyrow" style={{ justifyContent: 'flex-start' }}>
          <Link to={`/calisma/odak?${query}`} className="primary small">Başla</Link>
          <input
            value={hint}
            maxLength={80}
            aria-label="Ne zaman, nerede?"
            placeholder="Ne zaman, nerede? (ör. kahvaltıdan sonra, masada)"
            style={{ flex: 1, fontSize: '.85rem', padding: '.3rem .5rem' }}
            onChange={(e) => { setHint(e.target.value); localStorage.setItem(HINT_KEY, e.target.value) }}
          />
        </div>
      </div>
    )
  }

  return (
    <section className="card compact">
      <h2>Bugün</h2>
      {step()}
      {!pending && <KalkisPlani today={today} plan={wakePlan} lastWake={lastWake} loggedToday={loggedToday} onChange={saveWakePlan} />}
      {(hour >= 20 || hour < 5) && (
        <>
          {!sleepError && !wakePlan && (
            bed != null ? (
              <div style={gap}>
                <p style={{ margin: 0 }}>Yatış hedefi {fmtClock(bed)} · telefonu yatağın dışında şarja tak</p>
                <p className="muted" style={{ margin: 0 }}><small>Son 14 gecenin düzenine göre, en çok 30 dk erkene çekilir.</small></p>
              </div>
            ) : !pending && <p className="muted" style={gap}><small>Yatış hedefi için en az 3 gece uyku kaydı gerekiyor.</small></p>
          )}
          <input
            value={block}
            maxLength={100}
            aria-label="Akşam engel planı"
            placeholder="Telefona uzanırsam ne yapacağım? (ör. kitabı açarım)"
            style={{ width: '100%', marginTop: '.5rem', fontSize: '.85rem', padding: '.3rem .5rem' }}
            onChange={(e) => { setBlock(e.target.value); localStorage.setItem(BLOCK_KEY, e.target.value) }}
          />
        </>
      )}
      <KasYorgunlugu today={today} checkin={checkin} pending={pending} error={error} />
    </section>
  )
}
