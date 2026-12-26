import { Link } from 'react-router-dom'
import { addDays, parseDate, todayStr, weekStart } from '../../date'
import { fmtMin, fmtNum } from '../../format'
import Progress from '../../Progress'
import Ikon, { type IkonAd } from '../../components/Ikon'
import { useCoursePlans } from '../../data/coursePlans'
import { activeBlock, focusCourses, nextBlock, useAllSessions, useReading, useStudyPlan } from '../../data/plan'
import { courseRows, studyTotals } from '../../plan'
import { useGenis } from '../../genis'

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))
const GUN = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz']

function Arac({ to, ikon, ad, alt }: { to: string; ikon: IkonAd; ad: string; alt: string }) {
  return (
    <Link to={to} className="satir">
      <Ikon ad={ikon} />
      <span><b>{ad}</b><small>{alt}</small></span>
      <Ikon ad="ileri" boy={18} />
    </Link>
  )
}

// Çalışma'nın girişi: önce "şimdi ne yapacağım", sonra haftanın durumu, en altta araçlar.
export default function CalismaGiris() {
  const today = todayStr()
  const { data: s, error } = useStudyPlan(today)
  const sessions = useAllSessions().data ?? []
  const plans = useCoursePlans().data
  const kitap = useReading().data?.current
  const suren = activeBlock()
  const genis = useGenis()

  const blok = s && nextBlock(s)
  const totals = studyTotals(sessions)
  const ws = weekStart(today)
  const hafta = GUN.map((ad, i) => ({ ad, date: addDays(ws, i), min: totals.get(addDays(ws, i)) ?? 0 }))
  const enCok = Math.max(60, ...hafta.map((g) => g.min))
  const toplam = hafta.reduce((t, g) => t + g.min, 0)
  const sinavlar = plans
    ? courseRows(sessions, new Map([...plans].map(([k, v]) => [k, v.exam_date])), focusCourses(), today).filter((c) => c.daysLeft != null && c.daysLeft >= 0).slice(0, genis ? 10 : 4)
    : []

  const simdi = (
        <section className="card one-cikan">
          <p className="ust-etiket">{suren != null ? 'Blok sürüyor' : 'Şimdi'}</p>
          {suren != null ? (
            <>
              <h1>{suren || 'Odak bloğu'}</h1>
              <Link to="/calisma/odak?ekran=odak" className="cta">Bloğa dön</Link>
            </>
          ) : !s ? (
            <p className={error ? 'error' : 'muted'}>{error ? msg(error) : 'Yükleniyor…'}</p>
          ) : (
            <>
              <h1>{s.hit ? 'Bugünün dersi tamam' : s.course?.name ?? 'Çalışmaya başla'}</h1>
              <p className="muted">
                {s.hit
                  ? `${fmtMin(s.p.done)} çalıştın`
                  : [s.course?.daysLeft != null && `Sınava ${s.course.daysLeft} gün`, blok!.recall ? 'ilk 5 dakika bakmadan, hatırladıklarını yaz' : `plan ${s.blocks.n} × ${s.blocks.len} dk`].filter(Boolean).join(' · ')}
              </p>
              {s.hit
                ? <Link to="/calisma/odak?ekran=blok" className="cta secondary">Bir blok daha</Link>
                : <Link to={blok!.to} className="cta">{blok!.dk} dakikalık blok başlat</Link>}
            </>
          )}
          <p className="alt-eylem">
            <Link to="/calisma/odak?ekran=blok">Kendim ayarlayayım</Link>
            <Link to="/calisma/odak?ekran=acil">Odağım kaçtı</Link>
          </p>
          {s && (
            <div className="olcu-satir">
              <span>Bugün</span>
              <span><b>{Math.round(s.p.done)}</b> / {s.goal} dk</span>
              <Progress thin kind="floor" value={s.p.done} target={s.goal} label="Bugünün ders hedefi" />
            </div>
          )}
        </section>
  )
  const kaynaklar = (
        <nav className="karolar" aria-label="Kaynaklar">
          <Link to="/calisma?sekme=kaynaklar"><Ikon ad="calisma" /><b>Ders kaynakları</b><small>anlatımlar, haritalar, tekrar kartları</small></Link>
          <Link to="/calisma?sekme=kitaplar"><Ikon ad="kitap" /><b>Kitaplar</b><small>{kitap ? `okuyorsun: ${kitap.title}` : 'okuma kaydı ve arşiv'}</small></Link>
        </nav>
  )
  const buHafta = (
        <section className="card">
          <div className="kart-bas"><h2>Bu hafta</h2><span className="deger">{fmtMin(toplam)}</span></div>
          <ol className="hafta-cubuk">
            {hafta.map((g) => (
              <li key={g.date} className={g.date === today ? 'bugun' : undefined} aria-label={`${parseDate(g.date).toLocaleDateString('tr-TR', { weekday: 'long' })}: ${fmtMin(g.min)}`}>
                <small>{g.min > 0 ? fmtNum(Math.round(g.min)) : ''}</small>
                <i style={{ height: Math.round((g.min / enCok) * 84) }} />
                <span>{g.ad}</span>
              </li>
            ))}
          </ol>
          <p className="aciklama">Günlük net çalışma (dk): dağıldığın süre çıkarılmış hâli</p>
        </section>
  )
  const sinavKarti = sinavlar.length > 0 && (
          <section className="card">
            <div className="kart-bas"><h2>Dersler</h2><h2>Sınav tarihi</h2></div>
            <ul className="list">
              {sinavlar.map((c) => (
                <li key={c.key}>
                  <span>{c.name}<small className="alt">son 3 haftada {fmtMin(c.recentMin)} çalıştın</small></span>
                  <span className="deger">{c.daysLeft === 0 ? 'bugün' : `${c.daysLeft} gün`} <small className="muted">({parseDate(c.exam!).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })})</small></span>
                </li>
              ))}
            </ul>
          </section>
        )
  const araclar = (
    <>
        <section className="card satirlar">
          <h2>Takip</h2>
          <Arac to="/calisma?sekme=durum" ikon="durum" ad="Ders durumu" alt="ders planı, final tarihleri, hatırlama tahmini" />
          <Arac to="/calisma/odak?ekran=gecmis" ikon="gecmis" ad="Çalışma geçmişi" alt="bloklar, süreler, dağılma nedenleri" />
          <Arac to="/calisma/odak?ekran=program" ikon="program" ad="Ders programı" alt="haftalık dersler ve yoklama" />
        </section>
        <section className="card satirlar">
          <h2>Odak desteği</h2>
          <Arac to="/calisma/odak?ekran=hazirlik" ikon="hazirlik" ad="Hazırlık" alt="oturmadan önce 2 dakikalık liste" />
          <Arac to="/calisma/odak?ekran=rehber" ikon="rehber" ad="Rehber" alt="odak, telefon ve uyku üzerine kısa yazılar" />
          <Arac to="/calisma/odak?ekran=pano" ikon="pano" ad="Odak panosu" alt="haftalık değerlendirme, yoklama ve yedek" />
        </section>
    </>
  )

  return (
    <div className="genis">
      {genis ? (
        // şimdi ne yapacağım | neden o ders | araçlar
        <div className="sutunlar calisma-izgara">
          <div>{simdi}{buHafta}</div>
          <div>{sinavKarti}{kaynaklar}</div>
          <div>{araclar}</div>
        </div>
      ) : (
        <div className="duzen">
          <div>{simdi}{kaynaklar}{buHafta}</div>
          <div>{sinavKarti}{araclar}</div>
        </div>
      )}
    </div>
  )
}
