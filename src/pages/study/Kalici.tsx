import { useLayoutEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { KALICI_URL } from '../../study'

// Kalıcı, üst çubuk ile alt gezinme arasındaki alanı dolduran bir iframe içinde açılır.
export default function Kalici() {
  const [box, setBox] = useState({ top: 0, bottom: 0 })

  useLayoutEffect(() => {
    function measure() {
      const t = document.querySelector<HTMLElement>('.topbar')
      const n = document.querySelector<HTMLElement>('.bottomnav')
      setBox({ top: t ? t.offsetTop + t.offsetHeight : 0, bottom: n ? n.offsetHeight : 0 })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  return (
    <div className="kalici" style={{ top: box.top, bottom: box.bottom }}>
      <div className="kalici-bar">
        <Link to="/calisma">← Çalışma</Link>
        <a href={KALICI_URL} target="_blank" rel="noopener noreferrer">Yeni sekmede aç</a>
      </div>
      <iframe src={KALICI_URL} title="Kalıcı" />
    </div>
  )
}
