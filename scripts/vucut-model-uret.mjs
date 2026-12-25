// Z-Anatomy modelini (Muscle Map'in sadeleştirdiği GLB) vücut haritasının bölgelerine ayırır, gizli iç yüzeyleri atar, küçültür, gölgeyi köşelere işler.
// Kullanım: node vucut-model-uret.mjs body.glb cikti.glb   (gerekenler: @gltf-transform/{core,extensions,functions} draco3dgltf meshoptimizer)
import { NodeIO, Document } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt, weld } from '@gltf-transform/functions'
import draco3d from 'draco3dgltf'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'

const [, , girdi, cikti] = process.argv
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.decoder': await draco3d.createDecoderModule(), 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder,
})
const doc = await io.read(girdi)

const KURAL = [
  ['asil', /^calcaneal tendon/i],
  ['kaval', /^tibia/i],
  ['baldir', /gastrocnemius|soleus|plantaris muscle/i],
  ['onbacak', /rectus femoris|vastus|sartorius/i],
  ['arkabacak', /biceps femoris|semitendinosus|semimembranosus/i],
  ['kalca', /gluteus/i],
  ['karin', /rectus abdominis|abdominal oblique|linea alba|transversus abdominis|pyramidalis/i],
  ['bel', /lumborum/i],
  ['sirt', /latissimus|trapezius|rhomboid|infraspinatus|teres m|supraspinatus|thoracis muscle/i],
  ['gogus', /pectoralis/i],
  ['omuz', /deltoid/i],
  ['kol', /biceps brachii|triceps brachii|brachialis|brachioradialis|coracobrachialis|anconeus|carpi|extensor digitorum(?! (longus|brevis))|extensor digiti minimi|extensor indicis|flexor digitorum (superficialis|profundus)|pollicis longus|pronator|supinator|palmaris longus|digitorum superficialis/i],
]
const AT = /sheath|retinaculum|intercostal|diaphragm|pharyn|laryn|arytenoid|thyroid|platysma|tarsus|levator (palp|ani)|coccygeus|anal|iliopectineal/i
const BAS_KEMIK = /bone$|maxilla|mandible|vomer|incus|malleus|stapes|tooth|canine|premolar|incisor|ethmoid|sinus/i
const EL_AYAK = /carp|capitate|cuboid|hamate|lunate|cuneiform|navicular|pisiform|scaphoid|trapez|triquetrum|sesamoid|hip|hyoid/i

const parcalar = []
for (const n of doc.getRoot().listNodes()) {
  const mesh = n.getMesh(); if (!mesh) continue
  const { zname: ad, kind } = n.getExtras(); const M = n.getWorldMatrix()
  if (AT.test(ad)) continue
  for (const p of mesh.listPrimitives()) {
    const a = p.getAttribute('POSITION'), ix = p.getIndices().getArray()
    const pos = new Float32Array(a.getCount() * 3), v = []
    for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); for (let k = 0; k < 3; k++) pos[i * 3 + k] = M[k] * v[0] + M[4 + k] * v[1] + M[8 + k] * v[2] + M[12 + k] }
    const det = M[0] * (M[5] * M[10] - M[6] * M[9]) - M[4] * (M[1] * M[10] - M[2] * M[9]) + M[8] * (M[1] * M[6] - M[2] * M[5])
    const idx = Uint32Array.from(ix)
    if (det < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t }
    parcalar.push({ ad, kind, pos, idx })
  }
}
const kutu = (ps) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const { pos } of ps) for (let i = 0; i < pos.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k], pos[i]); hi[k] = Math.max(hi[k], pos[i]) } return { lo, hi } }
const G = kutu(parcalar)
const cene = kutu(parcalar.filter((p) => /^mandible/i.test(p.ad)))

// Baş: kafatası ve yüz yerine, yön başına en uzak noktadan yumuşatılmış manken baş.
const kafa = parcalar.filter((p) => p.kind === 'bone' && BAS_KEMIK.test(p.ad) && !EL_AYAK.test(p.ad) && kutu([p]).lo[1] >= cene.lo[1] - 0.005)
const kk = kutu(kafa); const merkez = kk.lo.map((x, i) => (x + kk.hi[i]) / 2)
const atilan = new Set(parcalar.filter((p) => { const b = kutu([p]); return (b.lo[1] + b.hi[1]) / 2 > cene.lo[1] + 0.01 && !/sternocleido|trapezius|splenius|semispinalis|longissimus/i.test(p.ad) }))
// Kafatası + yüz kaslarının dış kabuğu 3 mm'lik hücrelerle çıkarılır, bulanıklaştırılıp yeniden yüzey örülür: göz ve diş boşlukları kapanır, yüz hatları kalır.
function manken(parcalar) {
  const H = 0.003, P = 9, lo = parcalar.reduce((m, p) => { const b = kutu([p]).lo; return m.map((x, i) => Math.min(x, b[i])) }, [9, 9, 9]).map((x) => x - P * H)
  const hi = parcalar.reduce((m, p) => { const b = kutu([p]).hi; return m.map((x, i) => Math.max(x, b[i])) }, [-9, -9, -9]).map((x) => x + P * H)
  const [X, Y, Z] = hi.map((h, i) => Math.ceil((h - lo[i]) / H) + 1), at = (x, y, z) => x + X * (y + Y * z)
  const dolu = new Uint8Array(X * Y * Z)
  for (const { pos, idx } of parcalar) for (let i = 0; i < idx.length; i += 3) {
    const v = [0, 1, 2].map((j) => [0, 1, 2].map((k) => (pos[idx[i + j] * 3 + k] - lo[k]) / H)), n = Math.ceil(Math.max(...[0, 1, 2].map((j) => Math.hypot(...v[j].map((q, k) => q - v[(j + 1) % 3][k])))) * 1.5) + 1
    for (let a = 0; a <= n; a++) for (let b = 0; a + b <= n; b++) dolu[at(...[0, 1, 2].map((k) => Math.round(v[0][k] + (v[1][k] - v[0][k]) * (a / n) + (v[2][k] - v[0][k]) * (b / n))))] = 1
  }
  // Eksen çizgilerinden dışarı çıkamayan hücre içeridedir (6 yönün en az 5'i kapalı).
  const sayi = new Uint8Array(X * Y * Z), tara = (n1, n2, n3, f) => { for (let i = 0; i < n1; i++) for (let j = 0; j < n2; j++) for (const yon of [1, -1]) { let k = yon > 0 ? 0 : n3 - 1; while (k >= 0 && k < n3 && !dolu[f(i, j, k)]) k += yon; for (; k >= 0 && k < n3; k += yon) sayi[f(i, j, k)]++ } }
  tara(Y, Z, X, (y, z, x) => at(x, y, z)); tara(X, Z, Y, (x, z, y) => at(x, y, z)); tara(X, Y, Z, (x, y, z) => at(x, y, z))
  let g = Float32Array.from(sayi, (q) => (q >= 5 ? 1 : 0))
  for (let tur = 0; tur < 4; tur++) for (const ad of [1, X, X * Y]) { const h = new Float32Array(g.length); for (let i = 2 * ad; i < g.length - 2 * ad; i++) h[i] = (g[i - 2 * ad] + g[i - ad] + g[i] + g[i + ad] + g[i + 2 * ad]) / 5; g = h }
  // Yüzey ağı (surface nets)
  const no = new Int32Array(g.length).fill(-1), pos = [], idx = [], E = 0.45
  for (let z = 0; z < Z - 1; z++) for (let y = 0; y < Y - 1; y++) for (let x = 0; x < X - 1; x++) {
    const t = [0, 0, 0]; let m = 0
    for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) {
      const A = [a & 1, (a >> 1) & 1, a >> 2], B = [b & 1, (b >> 1) & 1, b >> 2], va = g[at(x + A[0], y + A[1], z + A[2])], vb = g[at(x + B[0], y + B[1], z + B[2])]
      if ((va < E) === (vb < E)) continue
      const f = (E - va) / (vb - va); m++; for (let k = 0; k < 3; k++) t[k] += A[k] + (B[k] - A[k]) * f
    }
    if (m) { no[at(x, y, z)] = pos.length / 3; pos.push(...[x, y, z].map((q, k) => lo[k] + (q + t[k] / m) * H)) }
  }
  const D = [1, X, X * Y]
  for (let z = 1; z < Z - 1; z++) for (let y = 1; y < Y - 1; y++) for (let x = 1; x < X - 1; x++) { const i = at(x, y, z); for (let k = 0; k < 3; k++) { const ic = g[i] >= E, dis = g[i + D[k]] >= E; if (ic === dis) continue; const u = D[(k + 1) % 3], w = D[(k + 2) % 3], q = [no[i], no[i - u], no[i - u - w], no[i - w]]; if (q.some((e) => e < 0)) continue; idx.push(...(ic ? [q[0], q[1], q[2], q[0], q[2], q[3]] : [q[0], q[2], q[1], q[0], q[3], q[2]])) } }
  return { pos: Float32Array.from(pos), idx: Uint32Array.from(idx) }
}
const YUZ = /frontalis|occipitalis|temporalis|temporoparietalis|orbicularis|masseter|bucinator|zygomaticus|nasalis|procerus|mentalis|levator (labii|nasolabialis|anguli)|depressor|epicranial/i
const bas = manken([...kafa, ...parcalar.filter((p) => YUZ.test(p.ad))])

const grup = {}; const TON = (ad) => { let h = 7; for (const c of ad) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 0.93 + (h % 100) / 100 * 0.07 }
// Lif koordinatı: kasın uzun ekseni bulunur; lif çizgileri bu eksen boyunca uzanır, uçlarda toplanır. Uçlar tendona açılır.
const TENDONLU = /biceps|triceps|vastus|rectus femoris|sartorius|gracilis|semi(tend|memb)|gastrocnemius|soleus|plantaris|tibialis|fibularis|carpi|digitorum|digiti|hallucis longus|pollicis longus|brachioradialis|palmaris longus|indicis|deltoid/i
function lif(pos, ad, kind) {
  const n = pos.length / 3, o = [0, 0, 0]; for (let i = 0; i < pos.length; i++) o[i % 3] += pos[i] / n
  const K = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) K[a][b] += (pos[i * 3 + a] - o[a]) * (pos[i * 3 + b] - o[b]) / n
  const oz = (M) => { let v = [0.5, 0.7, 0.4]; for (let t = 0; t < 60; t++) { v = M.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]); const l = Math.hypot(...v) || 1; v = v.map((x) => x / l) } return [v, v.reduce((s, x, i) => s + x * (M[i][0] * v[0] + M[i][1] * v[1] + M[i][2] * v[2]), 0)] }
  const [a, l1] = oz(K), K2 = K.map((r, i) => r.map((x, j) => x - l1 * a[i] * a[j])), [b, l2] = oz(K2), c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const l3 = Math.max(1e-9, K[0][0] + K[1][1] + K[2][2] - l1 - l2), yassi = l2 / l3 > 5, R = Math.sqrt(l2 + l3) * 1.2
  const T = new Float32Array(n), f = new Float32Array(n * 2), uc = new Float32Array(n)
  for (let i = 0; i < n; i++) { const d = [0, 1, 2].map((k) => pos[i * 3 + k] - o[k]), dot = (v) => d[0] * v[0] + d[1] * v[1] + d[2] * v[2]; T[i] = dot(a); let x = dot(b), y = dot(c); if (!yassi) { const l = Math.hypot(x, y) || 1; x = x / l * R; y = y / l * R } f[i * 2] = x; f[i * 2 + 1] = y }
  let mn = 1e9, mx = -1e9; for (const t of T) { mn = Math.min(mn, t); mx = Math.max(mx, t) }
  const alt = a[1] < 0 ? 1 : -1, ss = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x) } // alt uçta tendon daha uzun
  for (let i = 0; i < n; i++) { const t = (T[i] - mn) / (mx - mn), asagi = alt > 0 ? 1 - t : t; uc[i] = kind === 'tendon' ? (/calcaneal/i.test(ad) ? 0.15 : 0.4) : TENDONLU.test(ad) ? Math.max(ss((0.24 - asagi) / 0.16), ss((asagi - 0.9) / 0.1)) : 0 }
  return { f, uc, kas: kind === 'muscle' || /calcaneal/i.test(ad) ? 1 : 0 }
}
const koy = (g, pos, idx, ton, p) => (grup[g] ??= []).push({ pos, idx, ton, ...(p ? lif(pos, p.ad, p.kind) : { f: new Float32Array(pos.length / 3 * 2), uc: new Float32Array(pos.length / 3), kas: 0 }) })
for (const p of parcalar) {
  if (atilan.has(p) || kafa.includes(p)) continue
  const g = KURAL.find(([, r]) => r.test(p.ad))?.[0] ?? (p.kind === 'bone' ? 'kemik' : 'notr')
  // Bel kasları geniş sırt kasının altında kalır: onun belkemiğine yakın alt parçası bel sayılır.
  if (/latissimus|serratus posterior inferior/i.test(p.ad)) {
    const bel = (i) => { const o = (k) => (p.pos[p.idx[i] * 3 + k] + p.pos[p.idx[i + 1] * 3 + k] + p.pos[p.idx[i + 2] * 3 + k]) / 3; return o(1) < 1.17 - Math.abs(o(0)) * 0.35 }
    koy('bel', p.pos, p.idx.filter((_, i) => bel(i - (i % 3))), 1, p)
    koy('sirt', p.pos, p.idx.filter((_, i) => !bel(i - (i % 3))), TON(p.ad), p)
    continue
  }
  koy(g, p.pos, p.idx, TON(p.ad), p)
}
koy('notr', bas.pos, bas.idx, 1)
// Diz tendonu modelde yok: diz kapağının alt ucundan kaval kemiği çıkıntısına uzanan yassı bant. Diz kapağı da bu bölgeye boyanır.
for (const p of parcalar.filter((p) => /^patella/i.test(p.ad))) {
  koy('diztendon', p.pos, p.idx, 1)
  const b = kutu([p]), cx = (b.lo[0] + b.hi[0]) / 2, on = b.hi[2], U = 14, A = 12, pos = [], idx = []
  const tib = parcalar.filter((q) => /^tibia/i.test(q.ad)).find((q) => Math.sign(kutu([q]).lo[0]) === Math.sign(cx))
  const zOn = (y, x) => { let z = -1e9; for (let i = 0; i < tib.pos.length; i += 3) if (Math.abs(tib.pos[i + 1] - y) < 0.008 && Math.abs(tib.pos[i] - x) < 0.014) z = Math.max(z, tib.pos[i + 2]); return z }
  const y0 = b.lo[1] + 0.012, y1 = b.lo[1] - 0.055, z0 = on - 0.008, z1 = zOn(y1, cx) + 0.001
  for (let u = 0; u <= U; u++) for (let a = 0; a < A; a++) {
    const t = u / U, f = (a / A) * 2 * Math.PI, en = 0.0135 - 0.003 * t
    pos.push(cx + Math.cos(f) * en, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t + Math.sin(f) * 0.0035)
    if (u < U) { const q = u * A + a, r = u * A + ((a + 1) % A); idx.push(q, q + A, r, r, q + A, r + A) }
  }
  // yön: dışa bakmıyorsa çevir
  koy('diztendon', Float32Array.from(pos), Uint32Array.from(idx.flatMap((_, i) => (i % 3 ? [] : [idx[i], idx[i + 2], idx[i + 1]]))), 1)
}

// ---- Görünürlük: her yönden derinlik haritası; hiçbir yönden görünmeyen üçgen atılır, görünme oranı gölge olur ----
const N = 900, YON = []
for (let i = 0; i < 90; i++) { const y = 1 - (2 * (i + 0.5)) / 90, r = Math.sqrt(1 - y * y), f = i * 2.399963; YON.push([Math.cos(f) * r, y, Math.sin(f) * r]) }
const olcek = N / (Math.hypot(...G.hi.map((h, i) => h - G.lo[i])) * 1.02), C = G.hi.map((h, i) => (h + G.lo[i]) / 2)
function gez(liste, geri) {
  const z = new Float32Array(N * N)
  for (const d of YON) {
    const up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]
    let u = [up[1] * d[2] - up[2] * d[1], up[2] * d[0] - up[0] * d[2], up[0] * d[1] - up[1] * d[0]]; const l = Math.hypot(...u); u = u.map((x) => x / l)
    const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]
    const iz = liste.map(({ pos }) => { const o = new Float32Array(pos.length); for (let i = 0; i < pos.length; i += 3) { const a = pos[i] - C[0], b = pos[i + 1] - C[1], c = pos[i + 2] - C[2]; o[i] = (a * u[0] + b * u[1] + c * u[2]) * olcek + N / 2; o[i + 1] = (a * v[0] + b * v[1] + c * v[2]) * olcek + N / 2; o[i + 2] = a * d[0] + b * d[1] + c * d[2] } return o })
    z.fill(-1e9)
    liste.forEach(({ idx }, k) => { const o = iz[k]
      for (let i = 0; i < idx.length; i += 3) {
        const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, x0 = o[a], y0 = o[a + 1], x1 = o[b], y1 = o[b + 1], x2 = o[c], y2 = o[c + 1]
        const D = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(D) < 1e-9) continue
        for (let y = Math.max(0, Math.ceil(Math.min(y0, y1, y2))); y <= Math.min(N - 1, Math.max(y0, y1, y2)); y++) for (let x = Math.max(0, Math.ceil(Math.min(x0, x1, x2))); x <= Math.min(N - 1, Math.max(x0, x1, x2)); x++) {
          const s = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / D, t = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / D
          if (s < 0 || t < 0 || s + t > 1) continue
          const q = o[a + 2] + s * (o[b + 2] - o[a + 2]) + t * (o[c + 2] - o[a + 2]); if (q > z[y * N + x]) z[y * N + x] = q
        }
      } })
    iz.forEach((o, k) => geri(k, d, (X, Y, Z, pay) => { const x = Math.round(X), y = Math.round(Y); return x < 0 || y < 0 || x >= N || y >= N || Z + pay >= z[y * N + x] }, o))
  }
}
const say = (l) => l.reduce((s, p) => s + p.idx.length / 3, 0)
let hepsi = Object.entries(grup).flatMap(([g, l]) => l.map((p) => ({ ...p, g })))
console.log('once', say(hepsi))
const gor = hepsi.map((p) => new Uint8Array(p.idx.length / 3))
gez(hepsi, (k, d, acik, o) => { const { idx } = hepsi[k]; for (let i = 0; i < idx.length; i += 3) { if (gor[k][i / 3]) continue; const m = [0, 1, 2].map((j) => (o[idx[i] * 3 + j] + o[idx[i + 1] * 3 + j] + o[idx[i + 2] * 3 + j]) / 3); if (acik(...m, 0.004)) gor[k][i / 3] = 1 } })
// Görünenin iki sıra komşusu da kalsın: kasların birleştiği yerde delik açılmasın.
hepsi.forEach(({ idx }, k) => { for (let t = 0; t < 2; t++) { const v = new Set(); idx.forEach((q, i) => { if (gor[k][(i / 3) | 0]) v.add(q) }); for (let i = 0; i < idx.length; i++) if (v.has(idx[i])) gor[k][(i / 3) | 0] = 1 } })
hepsi = hepsi.map((p, k) => ({ ...p, idx: p.idx.filter((_, i) => gor[k][(i / 3) | 0]) })).filter((p) => p.idx.length > 60)
console.log('gorunen', say(hepsi))

const sikistir = (p) => { const m = new Map(), pos = [], f = [], uc = [], idx = p.idx.map((i) => { if (!m.has(i)) { m.set(i, m.size); pos.push(p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]); f.push(p.f[i * 2], p.f[i * 2 + 1]); uc.push(p.uc[i]) } return m.get(i) }); return { ...p, pos: Float32Array.from(pos), f, uc, idx } }
const kaynak = (p) => { const m = new Map(), pos = [], es = [], f = [], uc = []; for (let i = 0; i < p.pos.length; i += 3) { const k = [0, 1, 2].map((j) => Math.round(p.pos[i + j] * 2e4)).join(); if (!m.has(k)) { m.set(k, m.size); pos.push(p.pos[i], p.pos[i + 1], p.pos[i + 2]); f.push(p.f[i / 3 * 2], p.f[i / 3 * 2 + 1]); uc.push(p.uc[i / 3]) } es.push(m.get(k)) } const idx = []; for (let i = 0; i < p.idx.length; i += 3) { const [a, b, c] = [es[p.idx[i]], es[p.idx[i + 1]], es[p.idx[i + 2]]]; if (a !== b && b !== c && a !== c) idx.push(a, b, c) } return { ...p, pos: Float32Array.from(pos), f, uc, idx: Uint32Array.from(idx) } }
const ORAN = { kemik: 0.3, notr: 0.32, kol: 0.45, karin: 0.5, sirt: 0.8 }
hepsi = hepsi.map((p) => { const q = kaynak(sikistir(p)); const hedef = Math.floor(q.idx.length * (ORAN[p.g] ?? 1) / 3) * 3; const [idx] = MeshoptSimplifier.simplify(q.idx, q.pos, 3, hedef, 0.01, []); return sikistir({ ...q, idx }) }).filter((p) => p.idx.length)
console.log('sade', say(hepsi))

// yumuşak normal + gölge
for (const p of hepsi) { const n = new Float32Array(p.pos.length); for (let i = 0; i < p.idx.length; i += 3) { const [a, b, c] = [p.idx[i] * 3, p.idx[i + 1] * 3, p.idx[i + 2] * 3], e = [0, 1, 2].map((k) => p.pos[b + k] - p.pos[a + k]), f = [0, 1, 2].map((k) => p.pos[c + k] - p.pos[a + k]), r = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; for (const v of [a, b, c]) for (let k = 0; k < 3; k++) n[v + k] += r[k] } for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; for (let k = 0; k < 3; k++) n[i + k] /= l } p.n = n; p.ao = new Float32Array(n.length / 3); p.aw = new Float32Array(n.length / 3) }
gez(hepsi, (k, d, acik, o) => { const p = hepsi[k]; for (let i = 0; i < p.ao.length; i++) { const c = p.n[i * 3] * d[0] + p.n[i * 3 + 1] * d[1] + p.n[i * 3 + 2] * d[2]; if (c <= 0) continue; p.aw[i] += c; if (acik(o[i * 3], o[i * 3 + 1], o[i * 3 + 2], 0.004)) p.ao[i] += c } })

const cik = new Document(); const buf = cik.createBuffer(), sahne = cik.createScene()
const ozet = {}
for (const g of [...new Set(hepsi.map((p) => p.g))]) {
  const l = hepsi.filter((p) => p.g === g); let kay = 0; const pos = [], nor = [], col = [], idx = [], f = [], uc = []
  for (const p of l) { pos.push(...p.pos); nor.push(...p.n); for (const x of p.f) f.push(Math.min(1, Math.max(0, x / 0.4 + 0.5))); for (const x of p.uc) uc.push(x, p.kas); for (let i = 0; i < p.ao.length; i++) { const s = Math.min(1, (0.3 + 0.7 * Math.pow(p.aw[i] ? p.ao[i] / p.aw[i] : 0, 0.8)) * p.ton); col.push(Math.round(s * 255), Math.round(s * 255), Math.round(s * 255), 255) } for (const i of p.idx) idx.push(i + kay); kay += p.ao.length }
  const A = (t, a) => cik.createAccessor().setType(t).setArray(a).setBuffer(buf)
  const pr = cik.createPrimitive().setIndices(A('SCALAR', Uint32Array.from(idx))).setAttribute('POSITION', A('VEC3', Float32Array.from(pos))).setAttribute('NORMAL', A('VEC3', Float32Array.from(nor))).setAttribute('TEXCOORD_0', A('VEC2', Float32Array.from(f))).setAttribute('TEXCOORD_1', A('VEC2', Float32Array.from(uc))).setAttribute('COLOR_0', A('VEC4', Uint8Array.from(col)).setNormalized(true))
  sahne.addChild(cik.createNode(g).setMesh(cik.createMesh(g).addPrimitive(pr))); ozet[g] = idx.length / 3
}
cik.getRoot().getAsset().copyright = 'Z-Anatomy, CC BY-SA 4.0; BodyParts3D (c) DBCLS, CC BY 4.0; Muscle Map (kalpokasaugustinas) sadeleştirmesinden uyarlandı'
const io2 = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
await cik.transform(weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12 }))
await io2.write(cikti, cik)
console.log(ozet, (await import('node:fs')).statSync(cikti).size)
