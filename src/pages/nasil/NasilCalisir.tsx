import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ALANLAR, DURUM, STRAVA_ADIMLARI, VERI_NOTLARI, type Durum, type Hesap, type Kaynak } from './icerik'

const Baglanti = ({ k }: { k: Kaynak }) => <a href={k.url} target="_blank" rel="noreferrer">{k.ad}</a>

function HesapSatiri({ h }: { h: Hesap }) {
  const satirlar: [string, string][] = [
    ['Nasıl hesaplanıyor', h.hesap],
    ['Dayanak', h.dayanak],
    ['Hata payı', h.hata],
    ['Güncel literatürde yeri', h.literatur],
    ['Sınırı', h.sinir],
  ]
  return (
    <details className="nasil-hesap">
      <summary>
        <span className="nasil-ad">{h.ad}</span>
        <small>{h.olcer}</small>
        <small className={`nasil-durum ${h.durum}`}>{DURUM[h.durum].ad}</small>
      </summary>
      <dl>
        {satirlar.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        {h.kaynaklar.length > 0 && (
          <div>
            <dt>Kaynaklar</dt>
            <dd><ul>{h.kaynaklar.map((k) => <li key={k.url}><Baglanti k={k} /></li>)}</ul></dd>
          </div>
        )}
      </dl>
    </details>
  )
}

const Baslik = ({ ad, ozet }: { ad: string; ozet: string }) => (
  <summary><span className="nasil-ad">{ad}</span><small>{ozet}</small></summary>
)

// Profil'den açılır: uygulamadaki hesaplar, dayanakları, hata payları ve veri akışı. Metinler icerik.ts içinde.
export default function NasilCalisir() {
  useEffect(() => { window.scrollTo(0, 0) }, [])
  return (
    <div className="nasil">
      <p style={{ margin: '0 0 .75rem' }}><Link to="/profil" className="linkbtn">← Profil</Link></p>
      <h1>Uygulama nasıl çalışıyor</h1>
      <p className="muted" style={{ marginTop: 0 }}>Hangi sayı nereden geliyor, ne kadar güvenilir. Merak ettiğin alanı aç.</p>

      {ALANLAR.map((a) => (
        <details key={a.id} className="card nasil-alan">
          <Baslik ad={a.ad} ozet={a.ozet} />
          {a.hesaplar.map((h) => <HesapSatiri key={h.ad} h={h} />)}
        </details>
      ))}

      <details className="card nasil-alan">
        <Baslik ad="Veri akışı" ozet="Strava, çevrimdışı çalışma, verinin yeri" />
        <h3>Strava&apos;dan Spor sayfasına</h3>
        <ol className="nasil-akis">
          {STRAVA_ADIMLARI.map((s) => <li key={s.ad}><strong>{s.ad}</strong><p>{s.metin}</p></li>)}
        </ol>
        <dl>
          {VERI_NOTLARI.map((n) => (
            <div key={n.ad}><dt>{n.ad}</dt><dd>{n.metin}{n.kaynak && <> <Baglanti k={n.kaynak} /></>}</dd></div>
          ))}
        </dl>
      </details>

      <details className="card nasil-alan">
        <Baslik ad="Etiketler ve hata payı" ozet="bu sayfa nasıl okunur" />
        <dl>
          {(Object.keys(DURUM) as Durum[]).map((d) => (
            <div key={d}><dt className={`nasil-durum ${d}`}>{DURUM[d].ad}</dt><dd>{DURUM[d].aciklama}</dd></div>
          ))}
          <div><dt>Standart hata, ± puan</dt><dd>Tahminin gerçekten tipik olarak ne kadar saptığı. ±3,5 puan, %20 yerine %16,5 ya da %23,5 çıkabileceği anlamına gelir; bazen daha da fazlası.</dd></div>
          <div><dt>%95 güven aralığı</dt><dd>Araştırmanın verisiyle uyumlu değerlerin aralığı. Dar aralık daha kesin bilgi demektir.</dd></div>
          <div><dt>Risk oranı</dt><dd>1 fark yok demektir; 1,64 ise o grupta olayın 1,64 kat sık görüldüğünü anlatır.</dd></div>
          <div><dt>Neden her satırda yüzde yok?</dt><dd>Hata payı yalnızca kaynakta varsa ve kaynağın kendi birimiyle yazıldı. Olmayan yerde uydurulmadı.</dd></div>
        </dl>
      </details>

      <p className="muted"><small>Kaynaklar Aralık 2026&apos;da kontrol edildi. Bilgi amaçlıdır; tanı ya da tedavi yerine geçmez.</small></p>
    </div>
  )
}
