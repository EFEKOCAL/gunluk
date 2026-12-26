// Üç boyutlu vücut: bölgeler renklendirilir, parmakla döner, seçilen bölgeye yaklaşır. Ayrı parça olarak yüklenir (three).
// Model: src/assets/vucut.glb (Z-Anatomy, CC BY-SA 4.0); üretimi scripts/vucut-model-uret.mjs
import { useEffect, useRef } from 'react'
import {
  Box3, CanvasTexture, Color, DirectionalLight, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, NeutralToneMapping, PerspectiveCamera,
  PlaneGeometry, PMREMGenerator, Raycaster, Scene, Vector2, Vector3, WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import modelUrl from '../assets/vucut.glb?url'
import type { Bolge } from '../vucutHaritasi'

export type Bakis = { aci: number; bolge: Bolge | null; n: number } // n: aynı bakış yeniden istenince de çalışsın
type Props = {
  renkler: Record<Bolge, string>[] // gövde başına bölge → CSS değişken adı (1 ya da 2 gövde; sayı değişirse bileşen yeniden kurulur)
  secili: Bolge | null
  bakis: Bakis
  etiketler: string[] // gövde başına seçili bölgenin adı ve durumu
  onSec: (b: Bolge) => void
  onHata: () => void
}

const NOTR = '--govde-3b'
const BOY = 1.71
const FOV = 24
const ARA = 0.43 // iki gövde yan yanayken ortadan uzaklıkları

// Kas malzemesi: lif yönünde ince kabartma, uçlarda tendona açılan ton, seçilince kenar ışığı; seçim varken öbür bölgeler geri çekilir.
function kasMalzemesi() {
  const m = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.52, metalness: 0, clearcoat: 0.22, clearcoatRoughness: 0.45, envMapIntensity: 0.55 })
  const u = { uSec: { value: 0 }, uGeri: { value: 0 } }
  m.userData = u
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 lif;\nattribute vec2 uc;\nvarying vec2 vLif;\nvarying vec2 vUc;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLif = (lif - 0.5) * 0.4;\nvUc = uc;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vLif; varying vec2 vUc; uniform float uSec; uniform float uGeri;
        float hsh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float gur(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hsh(i), hsh(i + vec2(1, 0)), f.x), mix(hsh(i + vec2(0, 1)), hsh(i + vec2(1, 1)), f.x), f.y); }
        // Demet (~5 mm) ve lif (~1,6 mm); pikselden ince kalınca söner, uzaktan titremez.
        float lifBoy(vec2 p) {
          float w = max(length(fwidth(p)), 1e-6);
          return gur(p * 200.0) * smoothstep(0.005, 0.0015, w) + 0.45 * gur(p * 620.0) * smoothstep(0.0016, 0.0005, w);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float lb = lifBoy(vLif) * vUc.y;
        diffuseColor.rgb *= mix(1.0, 0.86 + 0.22 * lb, vUc.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(0.93, 0.9, 0.84) * vColor.rgb, 0.5), vUc.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * 0.45, uGeri * 0.6);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); float hx = dFdx(lb) * 0.0011, hy = dFdy(lb) * 0.0011;
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1);
        normal = normalize(abs(dt) * normal - sign(dt) * (hx * r1 + hy * r2));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(1.0, 0.95, 0.88) * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0) * 0.55 * uSec; // kendi rengi değişmez, yalnızca kenarı parlar`)
  }
  return m
}

// Ayak altındaki yumuşak gölge
function golge() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(0,0,0,.5)'); g.addColorStop(0.5, 'rgba(0,0,0,.18)'); g.addColorStop(1, 'rgba(0,0,0,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 128, 128)
  const m = new Mesh(new PlaneGeometry(0.95, 0.62), new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false }))
  m.rotation.x = -Math.PI / 2
  return m
}

export default function Vucut3B(props: Props) {
  const kutu = useRef<HTMLDivElement>(null)
  const yazilar = useRef<(HTMLDivElement | null)[]>([])
  const son = useRef(props)
  son.current = props
  const api = useRef<{ boya: () => void; bak: () => void } | null>(null)

  useEffect(() => {
    const el = kutu.current!
    let bitti = false
    let kare = 0
    let gl: WebGLRenderer
    try {
      gl = new WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      son.current.onHata()
      return
    }
    gl.setPixelRatio(Math.min(2, window.devicePixelRatio))
    el.appendChild(gl.domElement)
    const sahne = new Scene()
    const kamera = new PerspectiveCamera(FOV, 1, 0.1, 20)
    gl.toneMapping = NeutralToneMapping // renkler lejanttakiyle aynı kalsın
    gl.toneMappingExposure = document.documentElement.dataset.theme === 'light' ? 0.68 : 0.92 // açık temada açık renkler patlamasın
    const pm = new PMREMGenerator(gl)
    const ortam = pm.fromScene(new RoomEnvironment(), 0.04)
    sahne.environment = ortam.texture
    pm.dispose()
    const ana = new DirectionalLight(0xfff2e2, 2.6)
    ana.position.set(1.6, 2.8, 2.2)
    const kenar = new DirectionalLight(0xc4d8ea, 2.2)
    kenar.position.set(-2.4, 1.2, -1.6)
    sahne.add(ana, kenar)
    const adet = son.current.renkler.length
    const govdeler = son.current.renkler.map((_, i) => {
      const x = adet > 1 ? (i ? ARA : -ARA) : 0
      const grup = new Group()
      const g = golge()
      grup.position.x = g.position.x = x
      sahne.add(grup, g)
      return { x, grup, parca: new Map<string, Mesh<never, MeshPhysicalMaterial>>(), hedefRenk: new Map<string, Color>() }
    })
    const merkez = new Map<string, Vector3>()
    // Bakış: gövdenin açısı, kameranın baktığı yükseklik ve uzaklığı; hedefe yumuşakça yaklaşır.
    const TAN = Math.tan((FOV / 2) * (Math.PI / 180))
    const tam = () => Math.max((BOY * 1.08) / 2, adet > 1 ? (ARA + 0.36) / kamera.aspect : 0) / TAN
    const simdi = { aci: -0.35, y: BOY / 2, uzak: tam() }
    const hedef = { ...simdi }
    const hareketAz = matchMedia('(prefers-reduced-motion: reduce)').matches

    const ciz = () => { if (!kare && !bitti) kare = requestAnimationFrame(adim) }
    function adim() {
      kare = 0
      const k = hareketAz ? 1 : 0.14
      let suruyor = false
      for (const a of ['aci', 'y', 'uzak'] as const) {
        const f = hedef[a] - simdi[a]
        if (Math.abs(f) > 0.0005) { simdi[a] += f * k; suruyor = true } else simdi[a] = hedef[a]
      }
      const { secili } = son.current
      for (const { parca, hedefRenk } of govdeler) parca.forEach((m, id) => {
        const r = hedefRenk.get(id)
        if (r && !m.material.color.equals(r)) {
          m.material.color.lerp(r, k)
          if (Math.abs(m.material.color.r - r.r) + Math.abs(m.material.color.g - r.g) + Math.abs(m.material.color.b - r.b) < 0.004) m.material.color.copy(r)
          suruyor = true
        }
        for (const [u, h] of [[m.material.userData.uSec, id === secili ? 1 : 0], [m.material.userData.uGeri, secili && parca.has(secili) && id !== secili ? 1 : 0]] as [{ value: number }, number][]) {
          if (Math.abs(h - u.value) > 0.01) { u.value += (h - u.value) * k; suruyor = true } else u.value = h
        }
      })
      for (const { grup } of govdeler) grup.rotation.y = simdi.aci
      kamera.position.set(0, simdi.y, simdi.uzak)
      kamera.lookAt(0, simdi.y, 0)
      gl.render(sahne, kamera)
      // Etiket: seçili bölgenin yanında durur, çizgisi bölgeye değer. İki gövdede dışa doğru açılır.
      const yer = secili && merkez.get(secili)
      yazilar.current.forEach((yz, i) => {
        if (!yz || !govdeler[i]) return
        yz.style.opacity = yer ? '1' : '0'
        if (!yer) return
        const p = yer.clone()
        if (adet > 1 && i === 0) p.x = -p.x
        const v = p.applyAxisAngle(new Vector3(0, 1, 0), simdi.aci).add(new Vector3(govdeler[i].x, 0, 0)).project(kamera)
        yz.classList.toggle('sola', adet > 1 ? v.x < 0 : v.x > 0.2) // sağda yer yoksa sola açılır
        yz.style.transform = `translate(${((v.x + 1) / 2) * el.clientWidth}px, ${((1 - v.y) / 2) * el.clientHeight}px)`
      })
      if (suruyor) ciz()
    }

    const oku = (ad: string) => getComputedStyle(document.documentElement).getPropertyValue(ad).trim() || '#888'
    const boya = () => {
      govdeler.forEach(({ parca, hedefRenk }, i) => parca.forEach((_, id) => {
        hedefRenk.set(id, new Color(oku(son.current.renkler[i]?.[id as Bolge] ?? NOTR)))
      }))
      ciz()
    }
    const bak = () => {
      const { aci, bolge } = son.current.bakis
      // En kısa yoldan dön.
      hedef.aci = simdi.aci + Math.atan2(Math.sin(aci - simdi.aci), Math.cos(aci - simdi.aci))
      const m = bolge && merkez.get(bolge)
      hedef.uzak = m ? tam() * (adet > 1 ? 0.8 : 0.62) : tam()
      const pay = hedef.uzak * TAN
      hedef.y = m ? Math.min(BOY + 0.03 - pay, Math.max(pay - 0.03, m.y)) : BOY / 2
      ciz()
    }
    api.current = { boya, bak }

    const boyut = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = el
      if (!w || !h) return
      gl.setSize(w, h)
      kamera.aspect = w / h
      kamera.updateProjectionMatrix()
      bak()
    })
    boyut.observe(el)

    // Yatay sürükleme döndürür (dikey kaydırma sayfaya kalır: touch-action pan-y); sürüklemeden bırakmak seçer.
    let bas: { x: number; y: number; aci: number; tasi: boolean } | null = null
    const c = gl.domElement
    const indi = (e: PointerEvent) => { bas = { x: e.clientX, y: e.clientY, aci: hedef.aci, tasi: false }; c.setPointerCapture(e.pointerId) }
    const oynadi = (e: PointerEvent) => {
      if (!bas) return
      if (Math.hypot(e.clientX - bas.x, e.clientY - bas.y) > 6) bas.tasi = true
      if (bas.tasi) { hedef.aci = bas.aci + (e.clientX - bas.x) * 0.011; ciz() }
    }
    const kalkti = (e: PointerEvent) => {
      if (bas && !bas.tasi) {
        const r = c.getBoundingClientRect()
        const isin = new Raycaster()
        isin.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), kamera)
        const id = isin.intersectObjects(govdeler.flatMap((g) => [...g.parca.values()]))[0]?.object.name
        if (id && id in son.current.renkler[0]) son.current.onSec(id as Bolge)
      }
      bas = null
    }
    const birakti = () => { bas = null }
    c.addEventListener('pointerdown', indi)
    c.addEventListener('pointermove', oynadi)
    c.addEventListener('pointerup', kalkti)
    c.addEventListener('pointercancel', birakti)
    const koptu = (e: Event) => { e.preventDefault(); son.current.onHata() }
    c.addEventListener('webglcontextlost', koptu)

    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(modelUrl).then((g) => {
      if (bitti) return
      g.scene.updateMatrixWorld(true)
      govdeler.forEach(({ grup, parca }, i) => {
        const kok = i ? g.scene.clone() : g.scene // biçimler ortak, malzemeler ayrı
        const meshler: Mesh[] = []
        kok.traverse((o) => { if ((o as Mesh).isMesh) meshler.push(o as Mesh) })
        for (const m of meshler) {
          const id = m.name || m.parent!.name
          const geo = m.geometry
          const mal = kasMalzemesi()
          mal.color.set(oku(son.current.renkler[i][id as Bolge] ?? NOTR))
          if (geo.hasAttribute('uv1')) { geo.setAttribute('lif', geo.getAttribute('uv')); geo.setAttribute('uc', geo.getAttribute('uv1')) } else mal.vertexColors = false
          m.name = id
          m.material = mal
          parca.set(id, m as never)
          // Etiket ve odak noktası: bölgenin sol (ekranda sağ) yarısının dış yanı; gövdenin kendi ekseninde.
          if (!i) {
            const b = new Box3().setFromObject(m)
            merkez.set(id, b.getCenter(new Vector3()).setX(b.max.x * 0.72))
          }
        }
        grup.add(kok)
      })
      el.dataset.hazir = '1'
      boya()
      bak()
    }).catch(() => { if (!bitti) son.current.onHata() })

    return () => {
      bitti = true
      cancelAnimationFrame(kare)
      boyut.disconnect()
      c.removeEventListener('webglcontextlost', koptu)
      for (const { parca } of govdeler) parca.forEach((m) => { (m as Mesh).geometry.dispose(); m.material.dispose() })
      ortam.dispose()
      gl.dispose()
      gl.forceContextLoss()
      c.remove()
      api.current = null
    }
  }, [])

  const imza = JSON.stringify(props.renkler) + props.secili
  useEffect(() => { api.current?.boya() }, [imza])
  useEffect(() => { api.current?.bak() }, [props.bakis])

  return (
    <div ref={kutu} className="govde3b" role="img" aria-label="Döndürülebilir vücut modeli. Bölgelerin durumu aşağıdaki Tüm bölgeler listesinde yazıyor.">
      {props.etiketler.map((e, i) => <div key={i} ref={(x) => { yazilar.current[i] = x }} className="etiket3b"><span>{e}</span></div>)}
    </div>
  )
}
