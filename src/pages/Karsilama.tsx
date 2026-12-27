import { useState } from 'react'
import { ornegeGec } from '../data/ornek'
import Login from './Login'

// Giriş yapılmamış ilk açılış: hesapla giriş ya da örnek verilerle misafir modu.
export default function Karsilama() {
  const [giris, setGiris] = useState(false)
  return (
    <main className="karsilama">
      <h1>Günlük</h1>
      <p className="muted">Kilo, yemek, uyku, spor, ders ve okuma takibi tek yerde.</p>
      {giris ? <Login onCancel={() => setGiris(false)} /> : (
        <>
          <button type="button" className="primary" onClick={() => setGiris(true)}>Giriş yap</button>
          <button type="button" onClick={() => ornegeGec(true)}>Misafir modunda örnek verilerle başlat</button>
          <p className="aciklama">Örnekler uydurmadır. İstediğin an boş sayfayla kendi kaydına geçebilirsin; misafir kayıtları yalnızca bu tarayıcıda durur.</p>
        </>
      )}
    </main>
  )
}
