import { useState, type KeyboardEvent, type MouseEvent } from 'react'
import { fmt } from '../../format'

const hue = (s: string) => {
  let h = 0
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360
  return h
}
const initials = (t: string) =>
  t.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toLocaleUpperCase('tr-TR')

// Kapak görseli; yoksa ya da yüklenemezse başlık harfleriyle renkli yer tutucu.
export function Cover({ url, title, size = 'md' }: { url: string | null; title: string; size?: 'sm' | 'md' | 'lg' }) {
  const [badUrl, setBadUrl] = useState<string | null>(null)
  const ok = url && url !== badUrl
  return (
    <div className={`cover ${size}`} style={ok ? undefined : { background: `hsl(${hue(title)} 45% 40%)` }}>
      {ok ? <img src={url} alt={title} loading="lazy" onError={() => setBadUrl(url)} /> : <span aria-label={title}>{initials(title)}</span>}
    </div>
  )
}

// Yarım adımlı beş yıldız (yalnızca gösterim). decor: ekran okuyucudan gizle (üstteki öğe açıklıyorsa).
export function Stars({ value, decor = false }: { value: number | null; decor?: boolean }) {
  return (
    <span className="stars" role={decor ? undefined : 'img'} aria-hidden={decor || undefined} aria-label={decor ? undefined : value == null ? 'Puan yok' : `5 üzerinden ${fmt(value, 1)}`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const f = Math.max(0, Math.min(1, (value ?? 0) - (i - 1)))
        return (
          <span key={i} className="star">
            ★<span className="star-fill" style={{ width: `${f * 100}%` }}>★</span>
          </span>
        )
      })}
    </span>
  )
}

// Puan girişi: yıldızın sol yarısı yarım puan; aynı değere tekrar dokunmak puanı siler; klavyede ← → yarım adım.
export function StarInput({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  function pick(e: MouseEvent<HTMLSpanElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    const v = Math.min(5, Math.max(0.5, Math.ceil(((e.clientX - r.left) / r.width) * 10) / 2))
    onChange(v === value ? null : v)
  }
  function key(e: KeyboardEvent<HTMLSpanElement>) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault()
      onChange(Math.min(5, (value ?? 0) + 0.5))
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault()
      const v = (value ?? 0) - 0.5
      onChange(v < 0.5 ? null : v)
    }
  }
  return (
    <span
      className="starinput"
      role="slider"
      tabIndex={0}
      aria-label="Puan"
      aria-valuemin={0}
      aria-valuemax={5}
      aria-valuenow={value ?? 0}
      aria-valuetext={value == null ? 'Puan yok' : `5 üzerinden ${fmt(value, 1)}`}
      onClick={pick}
      onKeyDown={key}
    >
      <Stars value={value} decor />
    </span>
  )
}

export function HeartButton({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" className={`heartbtn${on ? ' on' : ''}`} aria-pressed={on} onClick={() => onChange(!on)}>
      ♥ Beğendim
    </button>
  )
}
