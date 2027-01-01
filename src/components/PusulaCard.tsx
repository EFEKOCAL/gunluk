import { useState } from 'react'
import { Link } from 'react-router-dom'
import { parseWakePlan, type WakePlan } from '../checkin'
import SabahOzeti from './SabahOzeti'
import KalkisPlani from './KalkisPlani'
import { fmtClock } from '../sleep'
import { usePusula } from '../data/checkin'
import { activeBlock, nextBlock, useStudyPlan } from '../data/plan'

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))
const HINT_KEY = 'pusula_ipucu'
const BLOCK_KEY = 'pusula_engel'
const WAKE_KEY = 'pusula_kalkis'
const gap = { margin: '.5rem 0 0' }

export const aksamMi = (h = new Date().getHours()) => h >= 20 || h < 5

// Gün sayfasının öne çıkan "Şimdi" kartı: tek sonraki adım.
export default function PusulaCard({ today }: { today: string }) {
  const study = useStudyPlan(today)
  const [hint, setHint] = useState(() => localStorage.getItem(HINT_KEY) ?? '')
  const s = study.data
  const suren = activeBlock()

  function step() {
    if (!s) return <p className={study.error ? 'error' : 'muted'} style={gap}>Ders: {study.error ? msg(study.error) : 'yükleniyor…'}</p>
    if (s.hit) return <h1>Bugünün dersi tamam</h1>
    const { dk, recall, to } = nextBlock(s)
    return (
      <>
        <h1>{s.course?.name ?? 'Çalışma'}</h1>
        <p className="muted">
          {hint.trim() && `${hint.trim()} · `}Önce telefonu başka odaya koy.{recall && ' İlk 5 dakika: bakmadan, hatırladıklarını yaz.'}
        </p>
        <Link to={to} className="cta">{dk} dakikalık blok başlat</Link>
        <details>
          <summary>{hint.trim() ? 'Zamanı ve yeri değiştir' : 'Zaman ve yer ekle'}</summary>
          <input
            value={hint}
            maxLength={80}
            aria-label="Ne zaman, nerede?"
            placeholder="kahvaltıdan sonra, masada"
            style={{ width: '100%' }}
            onChange={(e) => { setHint(e.target.value); localStorage.setItem(HINT_KEY, e.target.value) }}
          />
        </details>
      </>
    )
  }

  return (
    <section className="card one-cikan">
      <p className="ust-etiket">{suren != null ? 'Blok sürüyor' : 'Şimdi'}</p>
      {suren != null ? <><h1>{suren || 'Odak bloğu'}</h1><Link to="/calisma/odak?ekran=odak" className="cta">Bloğa dön</Link></> : step()}
    </section>
  )
}

// Kalkış planı, akşam yatış hedefi, sabah soruları ve kişisel normal. Akşam "Şimdi"nin altında, gündüz Uyku'nun altında durur (Day).
export function DinlenmeCard({ today }: { today: string }) {
  const { checkin, son28, bed, lastWake, loggedToday, pending, error, sleepError } = usePusula(today)
  const [block, setBlock] = useState(() => localStorage.getItem(BLOCK_KEY) ?? '')
  const [wakePlan, setWakePlan] = useState(() => parseWakePlan(localStorage.getItem(WAKE_KEY)))
  function saveWakePlan(p: WakePlan | null) {
    if (p) localStorage.setItem(WAKE_KEY, JSON.stringify(p))
    else localStorage.removeItem(WAKE_KEY)
    setWakePlan(p)
  }

  return (
    <section className="card">
      <h2>{aksamMi() ? 'Bu akşam' : 'Dinlenme'}</h2>
      {!pending && <KalkisPlani today={today} plan={wakePlan} lastWake={lastWake} loggedToday={loggedToday} onChange={saveWakePlan} />}
      {aksamMi() && (
        <>
          {!sleepError && !wakePlan && (
            bed != null ? (
              <p style={gap}>
                Yatış hedefi <span className="deger">{fmtClock(bed)}</span> · telefonu yatağın dışında şarja tak
                <small className="alt">Son 14 gecenin düzenine göre, en çok 30 dk erkene çekilir.</small>
              </p>
            ) : !pending && <p className="muted" style={gap}><small>Yatış hedefi için en az 3 gece uyku kaydı gerekiyor.</small></p>
          )}
          <details>
            <summary>{block.trim() ? `Telefona uzanırsam: ${block.trim()}` : 'Telefona uzanırsam ne yapacağım?'}</summary>
            <input
              value={block}
              maxLength={100}
              aria-label="Akşam engel planı"
              placeholder="kitabı açarım"
              style={{ width: '100%' }}
              onChange={(e) => { setBlock(e.target.value); localStorage.setItem(BLOCK_KEY, e.target.value) }}
            />
          </details>
        </>
      )}
      <SabahOzeti today={today} checkin={checkin} son28={son28} pending={pending} error={error} />
    </section>
  )
}
