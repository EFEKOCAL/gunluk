import { useState } from 'react'
import { SORENESS, type Checkin } from '../checkin'
import { useSaveCheckin } from '../data/checkin'
import { useAllActivities } from '../data/plan'
import { addDays } from '../date'
import { activityDate } from '../strava'

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))
const gap = { margin: '.75rem 0 0' }
const option = { textAlign: 'left', borderRadius: 10 } as const

// İsteğe bağlı kas yorgunluğu seçimi: yalnızca koşu önerisini etkiler.
export default function KasYorgunlugu({ today, checkin, pending, error }: { today: string; checkin: Checkin | null; pending: boolean; error: unknown }) {
  const save = useSaveCheckin()
  const acts = useAllActivities()
  const [open, setOpen] = useState(false)

  if (error) return <p className="error" style={gap}>{msg(error)}</p>
  if (pending) return <p className="muted" style={gap}>Kas yorgunluğu: yükleniyor…</p>

  const record = checkin && (checkin.sharp || checkin.soreness != null) ? checkin : null
  const level = SORENESS.find((x) => x.level === record?.soreness)
  const trained = acts.data?.some((a) => activityDate(a) === addDays(today, -1))
  const pick = (soreness: Checkin['soreness'], sharp: boolean) =>
    save.mutate({ date: today, soreness, sharp }, { onSuccess: () => setOpen(false) })

  if (!open) {
    return (
      <div className="emptyrow" style={gap}>
        <p>
          {record
            ? record.sharp ? 'Keskin ya da eklemde ağrı · koşu önerisi durdu' : `Kas yorgunluğu: ${level?.label} · ${level?.hint}`
            : trained ? 'Dün antrenman vardı, kasların nasıl?' : <>Kas yorgunluğu <small className="muted">isteğe bağlı</small></>}
        </p>
        <button type="button" className="small" onClick={() => { save.reset(); setOpen(true) }}>{record ? 'Düzenle' : 'Ekle'}</button>
      </div>
    )
  }

  return (
    <div style={gap}>
      <p style={{ margin: '0 0 .4rem' }}>Kas yorgunluğu</p>
      <div className="chips" role="group" aria-label="Kas yorgunluğu" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
        {SORENESS.map((x) => (
          <button key={x.level} type="button" style={option} className={record?.soreness === x.level && !record.sharp ? 'active' : ''} aria-pressed={record?.soreness === x.level && !record.sharp} disabled={save.isPending} onClick={() => pick(x.level, false)}>
            <strong>{x.label}</strong> <small className="muted">{x.hint}</small>
          </button>
        ))}
        <button type="button" style={{ ...option, marginTop: '.4rem' }} className={record?.sharp ? 'active' : ''} aria-pressed={Boolean(record?.sharp)} disabled={save.isPending} onClick={() => pick(null, true)}>
          <strong>Keskin ya da eklemde ağrı</strong> <small className="muted">kas yorgunluğu değil; koşu önerisi durur</small>
        </button>
      </div>
      <p style={{ margin: '.5rem 0 0' }}>
        {record && <><button type="button" className="small" disabled={save.isPending} onClick={() => pick(null, false)}>Temizle</button> </>}
        <button type="button" className="small" disabled={save.isPending} onClick={() => setOpen(false)}>Vazgeç</button>
      </p>
      {save.error && <p className="error" style={gap}>Kaydedilemedi: {msg(save.error)}</p>}
    </div>
  )
}
