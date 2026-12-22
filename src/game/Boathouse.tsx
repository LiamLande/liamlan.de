import { club, site } from '../site'
import { useMemo } from 'react'
import { CanvasTexture, DoubleSide, ExtrudeGeometry, InstancedMesh, MeshStandardMaterial, Object3D, SRGBColorSpace, Shape, Texture, Vector2 } from 'three'
import { assets } from './assets'
import { woodBox } from './Landscape'
import { Hull, makeOar } from './Scull'
import { planks, screenTexture } from './textures'

const WHITE = '#f6f1e6'
export const SCREEN = { x: 5.44, y: 1.17, z: -2.5, w: 0.8, h: 0.45 }

function gable(w: number, h: number, d: number) {
  const s = new Shape()
  s.moveTo(-w / 2, 0)
  s.lineTo(w / 2, 0)
  s.lineTo(0, h)
  s.closePath()
  return new ExtrudeGeometry(s, { depth: d, bevelEnabled: false })
}

type P = [number, number, number]
function Box({ p, s, c, map, r = 0.9, shadow = true, rot }: { p: P; s: P; c?: string; map?: ReturnType<typeof planks>; r?: number; shadow?: boolean; rot?: P }) {
  return <mesh position={p} rotation={rot} castShadow={shadow} receiveShadow><boxGeometry args={s} /><meshStandardMaterial color={c ?? '#fff'} map={map ?? null} roughness={r} envMapIntensity={p[2] < 4 && Math.abs(p[0]) < 6 ? 0.3 : 1} /></mesh>
}

function Window({ p, ry = 0, w = 1.1, h = 1.3 }: { p: P; ry?: number; w?: number; h?: number }) {
  return (
    <group position={p} rotation-y={ry}>
      <Box p={[0, 0, 0]} s={[w + 0.22, h + 0.22, 0.08]} c={WHITE} />
      <mesh position-z={0.05}><planeGeometry args={[w, h]} /><meshStandardMaterial color="#0d1112" roughness={0.04} metalness={0.2} envMapIntensity={1.2} /></mesh>
      <Box p={[0, 0, 0.06]} s={[0.05, h, 0.04]} c={WHITE} shadow={false} />
      <Box p={[0, h * 0.12, 0.06]} s={[w, 0.05, 0.04]} c={WHITE} shadow={false} />
    </group>
  )
}

function Racks() {
  const hulls = ['#e9e9e4', '#d9dad6', '#23272a', '#e9e9e4', '#e4e2da', '#23272a']
  return (
    <group position={[-4.85, 0, -4.4]}>
      {[-5, -1.6, 1.8, 5].map((z) => (
        <group key={z} position-z={z}>
          <Box p={[-1, 1.75, 0]} s={[0.12, 3.5, 0.12]} c="#8a6443" />
          {[0.7, 1.7, 2.7].map((y) => <Box key={y} p={[-0.05, y, 0]} s={[1.9, 0.09, 0.12]} c="#8a6443" />)}
        </group>
      ))}
      {hulls.map((c, i) => (
        <group key={i} position={[i % 2 ? 0.5 : -0.4, 0.98 + Math.floor(i / 2), 0]} rotation-z={Math.PI}><Hull color={c} rigged={false} /></group>
      ))}
    </group>
  )
}

function OarWall() {
  const oars = useMemo(() => [club.green, club.green, club.black, club.black, club.yellow, club.yellow, '#2f7f86', '#2f7f86'].map((c) => {
    const o = makeOar(1, c)
    o.group.rotation.z = Math.PI / 2
    return o.group
  }), [])
  return (
    <group position={[0, 1.1, -11.86]}>
      <Box p={[0, 0.9, 0]} s={[4.6, 0.12, 0.08]} c="#8a6443" />
      {oars.map((o, i) => <primitive key={i} object={o} position={[-1.95 + i * 0.555, 0, 0.1]} />)}
    </group>
  )
}

function Desk() {
  const screen = useMemo(screenTexture, [])
  return (
    <group>
      <Box p={[5.4, 0.74, -2.5]} s={[1.05, 0.06, 2.1]} c="#c79a67" r={0.6} />
      {[-3.45, -1.55].map((z) => <Box key={z} p={[5.4, 0.36, z]} s={[0.95, 0.72, 0.06]} c={WHITE} />)}
      {/* monitor faces -x, into the room */}
      <group position={[SCREEN.x, SCREEN.y, SCREEN.z]} rotation-y={-Math.PI / 2}>
        <Box p={[0, 0, -0.021]} s={[SCREEN.w + 0.05, SCREEN.h + 0.05, 0.035]} c="#1b2023" r={0.4} />
        <Box p={[0, -0.286, -0.021]} s={[SCREEN.w + 0.05, 0.07, 0.036]} c="#dfe2e3" r={0.35} />
        <Box p={[0, -0.34, -0.06]} s={[0.12, 0.16, 0.02]} c="#dfe2e3" r={0.35} />
        <Box p={[0, -0.395, -0.03]} s={[0.26, 0.012, 0.2]} c="#dfe2e3" r={0.35} />
        <mesh><planeGeometry args={[SCREEN.w, SCREEN.h]} /><meshBasicMaterial map={screen} toneMapped={false} /></mesh>
      </group>
      <Box p={[5.05, 0.78, -2.5]} s={[0.15, 0.015, 0.44]} c="#eef0f0" r={0.5} />
      <Box p={[5.05, 0.782, -2.12]} s={[0.1, 0.02, 0.06]} c="#eef0f0" r={0.5} />
      <mesh position={[5.3, 0.82, -3.2]} castShadow><cylinderGeometry args={[0.045, 0.04, 0.1, 16]} /><meshStandardMaterial color={club.green} roughness={0.4} /></mesh>
      <Box p={[5.45, 0.8, -1.75]} s={[0.22, 0.05, 0.3]} c={club.black} />
      <Box p={[5.45, 0.84, -1.76]} s={[0.2, 0.03, 0.28]} c={club.yellow} />
      {/* stool */}
      <mesh position={[4.32, 0.44, -2.5]} castShadow><cylinderGeometry args={[0.21, 0.21, 0.07, 20]} /><meshStandardMaterial color={club.black} /></mesh>
      <mesh position={[4.32, 0.21, -2.5]}><cylinderGeometry args={[0.03, 0.03, 0.42, 10]} /><meshStandardMaterial color="#6b7378" /></mesh>
      <mesh position={[4.32, 0.02, -2.5]}><cylinderGeometry args={[0.2, 0.22, 0.03, 20]} /><meshStandardMaterial color="#6b7378" /></mesh>
      <pointLight position={[4.7, 1.5, -2.5]} intensity={1.6} distance={4} color="#cfe6ff" />
    </group>
  )
}

function Erg() {
  return (
    <group position={[4.2, 0, -8.2]}>
      <Box p={[0, 0.36, -0.2]} s={[0.1, 0.07, 1.7]} c="#cfd3d4" r={0.4} />
      <Box p={[0, 0.17, -1]} s={[0.4, 0.34, 0.06]} c="#2b3338" />
      <Box p={[0, 0.45, -0.35]} s={[0.26, 0.05, 0.22]} c="#1b2023" />
      <mesh position={[0, 0.36, 0.95]} rotation-z={Math.PI / 2} castShadow><cylinderGeometry args={[0.32, 0.32, 0.18, 24]} /><meshStandardMaterial color="#2b3338" roughness={0.6} /></mesh>
      <Box p={[0, 0.62, 0.55]} s={[0.46, 0.03, 0.03]} c="#c79a67" />
      <Box p={[0, 0.72, 0.78]} s={[0.03, 0.5, 0.03]} c="#cfd3d4" />
      <Box p={[0, 1, 0.72]} s={[0.2, 0.17, 0.05]} c="#2b3338" />
      <mesh position={[0, 1.01, 0.69]} rotation-y={Math.PI}><planeGeometry args={[0.15, 0.1]} /><meshBasicMaterial color="#b9cfa8" /></mesh>
      <Box p={[0, 0.17, 0.95]} s={[0.55, 0.05, 0.08]} c="#cfd3d4" />
    </group>
  )
}

function Trestles() {
  return (
    <group position={[-9.2, 0, 7.3]}>
      {[-2.2, 2.2].map((x) => (
        <group key={x} position-x={x}>
          {[-1, 1].map((s) => <Box key={s} p={[0, 0.36, s * 0.2]} s={[0.05, 0.78, 0.05]} c="#c79a67" rot={[s * 0.3, 0, 0]} />)}
          <Box p={[0, 0.7, 0]} s={[0.07, 0.05, 0.62]} c="#c79a67" />
        </group>
      ))}
      <group position-y={0.86} rotation-y={Math.PI / 2}><Hull color="#eceeec" /></group>
    </group>
  )
}


// ---- Outside, after the real boathouse by Jonsvatnet ---------------------

const EAVE = 4, RISE = 3, HALF = 6.2
const PAINT = '#ebe9e3'
const roofAt = (x: number) => EAVE + RISE * (1 - Math.abs(x) / HALF)

type Look = { red: MeshStandardMaterial; siding: MeshStandardMaterial; white: MeshStandardMaterial; roof: MeshStandardMaterial; door: MeshStandardMaterial }
function useLook(): Look {
  return useMemo(() => {
    const m = assets.map
    const red = new MeshStandardMaterial({ map: m.redwall, normalMap: m.redwall_n, normalScale: new Vector2(0.7, 0.7), roughness: 0.78 })
    const siding = new MeshStandardMaterial({ map: m.redsiding, normalMap: m.redsiding_n, roughness: 0.74 })
    const white = new MeshStandardMaterial({ color: '#d6d4cd', normalMap: m.redwall_n, normalScale: new Vector2(0.35, 0.35), roughness: 0.62 })
    const worn = paint(512, 512, (c) => {
      c.fillStyle = '#fff'
      c.fillRect(0, 0, 512, 512)
      const r = (i: number) => { const v = Math.sin(i * 127.1) * 43758.5; return v - Math.floor(v) }
      for (let i = 0; i < 260; i++) {
        c.fillStyle = `rgba(${90 + r(i) * 60},${84 + r(i) * 50},${70 + r(i) * 40},${0.03 + r(i + 900) * 0.07})`
        const w = 2 + r(i + 1) * 40
        c.fillRect(r(i + 2) * 512, r(i + 3) * 512, w, 20 + r(i + 4) * 300)
      }
      const g = c.createLinearGradient(0, 512, 0, 380)
      g.addColorStop(0, 'rgba(70,64,48,.6)')
      g.addColorStop(1, 'rgba(70,64,48,0)')
      c.fillStyle = g
      c.fillRect(0, 380, 512, 132)
    })
    const door = new MeshStandardMaterial({ map: worn, color: '#d3d2cc', roughness: 0.6 })
    const roof = new MeshStandardMaterial({ color: '#17191b', roughness: 0.42, metalness: 0.35 })
    // Under the eaves and close to the ground, less of the sky reaches the wall.
    for (const w of [red, door, white]) {
      w.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWall;').replace('#include <begin_vertex>', `#include <begin_vertex>
          vec4 wallAt = vec4(position, 1.);
          #ifdef USE_INSTANCING
            wallAt = instanceMatrix * wallAt;
          #endif
          vWall = (modelMatrix * wallAt).xyz;`)
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWall;').replace('#include <map_fragment>', `#include <map_fragment>
          float under = ${EAVE + RISE}. - ${(RISE / HALF).toFixed(4)} * abs(vWall.x) - vWall.y;
          float shade = mix(.42, 1., smoothstep(-.1, .75, under)) * mix(.62, 1., smoothstep(0., .8, vWall.y));
          float lintel = 1. - .3 * smoothstep(.35, 0., abs(vWall.y - 3.5)) * step(vWall.y, 3.55);
          diffuseColor.rgb *= abs(vWall.x) < 6.5 && under > -.1 ? shade * lintel : 1.;`)
      }
    }
    return { red, siding, white, roof, door }
  }, [])
}

function Solid({ p, s, m, rot, tile = 1.7, along }: { p: P; s: P; m: MeshStandardMaterial; rot?: P; tile?: number; along?: boolean }) {
  const g = useMemo(() => woodBox(s[0], s[1], s[2], tile, along), [s[0], s[1], s[2], tile, along])
  return <mesh geometry={g} material={m} position={p} rotation={rot} castShadow receiveShadow />
}

/** Red boards with narrow strips over the joints. Each strip runs up to the roof line. */
function Battens({ from, to, base, top, z, m, step = 0.21 }: { from: number; to: number; base: number; top: (x: number) => number; z: number; m: MeshStandardMaterial; step?: number }) {
  const n = Math.floor((to - from) / step)
  const place = (mesh: InstancedMesh | null) => {
    if (!mesh) return
    const o = new Object3D()
    for (let i = 0; i < n; i++) {
      const x = from + (i + 0.5) * step, h = top(x) - base
      // No two strips are nailed up quite the same.
      o.position.set(x + Math.sin(i * 7.7) * 0.012, base + h / 2, z + Math.sin(i * 3.1) * 0.003)
      o.scale.set(1, h, 1)
      o.rotation.z = Math.sin(i * 5.3) * 0.002
      o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)
    }
    mesh.computeBoundingSphere()
  }
  return <instancedMesh ref={place} args={[undefined, undefined, n]} material={m} castShadow receiveShadow><boxGeometry args={[0.07, 1, 0.03]} /></instancedMesh>
}

function gableShape(w: number, h: number, d: number) {
  const g = gable(w, h, d), uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.7, uv.getY(i) / 1.7)
  return g
}

/** Paints onto a canvas and returns it as a texture. */
function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): Texture {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  draw(el.getContext('2d')!)
  const t = new CanvasTexture(el)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return t
}

const FACE = '"Familjen Grotesk Variable", Arial, sans-serif'

function Letters({ text }: { text: string }) {
  const tex = useMemo(() => paint(2048, 192, (c) => {
    c.font = `700 178px ${FACE}`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.letterSpacing = '10px'
    c.fillStyle = '#fff'
    c.strokeStyle = '#fff'
    c.lineWidth = 16
    c.strokeText(text, 1024, 104, 1980)
    c.fillText(text, 1024, 104, 1980)
  }), [text])
  return (
    <group position={[0, 4.3, 4.285]}>
      <mesh position={[0.015, -0.03, 0]}><planeGeometry args={[7.4, 0.694]} /><meshBasicMaterial map={tex} color="#1c0806" transparent opacity={0.6} depthWrite={false} /></mesh>
      <mesh position-z={0.03}><planeGeometry args={[7.4, 0.694]} /><meshStandardMaterial map={tex} color="#e6e4dd" transparent roughness={0.6} /></mesh>
    </group>
  )
}

function BeachFlag() {
  const tex = useMemo(() => paint(512, 2048, (c) => {
    const edge = (y: number) => (y < 620 ? 470 * Math.sin((Math.max(0, y - 14) / 606) * (Math.PI / 2)) ** 0.62 : 470)
    c.beginPath()
    c.moveTo(24, 14)
    for (let y = 14; y <= 1960; y += 10) c.lineTo(24 + edge(y), y)
    c.quadraticCurveTo(470, 2010, 380, 2020)
    c.lineTo(24, 2040)
    c.closePath()
    c.clip()
    c.fillStyle = '#1f8247'
    c.fillRect(0, 0, 512, 2048)
    for (const y of [300, 1850]) {
      c.save()
      c.translate(0, y)
      c.rotate(-0.06)
      c.fillStyle = '#e9d23a'
      c.fillRect(-20, 0, 560, 118)
      c.fillStyle = '#1c2320'
      c.fillRect(-20, 38, 560, 42)
      c.restore()
    }
    c.translate(262, 1050)
    c.rotate(-Math.PI / 2)
    c.fillStyle = '#ecd940'
    c.font = `700 210px ${FACE}`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('NTNUI ROING', 0, 0, 1080)
  }), [])
  return (
    <group position={[-7.9, 0, 5.6]} rotation-y={0.18}>
      <mesh position={[-0.36, 2.05, 0]} castShadow><cylinderGeometry args={[0.012, 0.02, 4.1, 8]} /><meshStandardMaterial color="#1b1d1e" roughness={0.4} /></mesh>
      <mesh position={[0, 2.35, 0]} castShadow><planeGeometry args={[0.86, 3.44, 6, 12]} /><meshStandardMaterial map={tex} alphaTest={0.5} side={DoubleSide} roughness={0.7} /></mesh>
      {[0, Math.PI / 2].map((r) => <mesh key={r} position={[-0.36, 0.02, 0]} rotation-y={r}><boxGeometry args={[0.8, 0.03, 0.05]} /><meshStandardMaterial color="#1b1d1e" /></mesh>)}
    </group>
  )
}

function Doors({ look }: { look: Look }) {
  // Both leaves stand open, so you see their worn white insides.
  return <>{[-1, 1].map((s) => (
    <group key={s} position={[s * 2.62, 0, 4.24]} rotation-y={-s * 0.1}>
      <Solid p={[s * 1.24, 1.74, 0.06]} s={[2.44, 3.36, 0.07]} m={look.door} tile={3.4} />
      <Solid p={[s * 1.24, 1.74, 0.02]} s={[2.5, 3.42, 0.05]} m={look.red} />
      {[0.55, 2.9].map((y) => <mesh key={y} position={[s * 0.16, y, 0.105]}><boxGeometry args={[0.42, 0.06, 0.012]} /><meshStandardMaterial color="#3a2723" roughness={0.6} metalness={0.5} /></mesh>)}
    </group>
  ))}</>
}

function MainBuilding({ look }: { look: Look }) {
  const inn = useMemo(() => { const t = planks('#5d4731', 10); t.repeat.set(5, 1); return t }, [])
  const floor = useMemo(() => gableShape(2 * HALF, RISE, 0.14), [])
  const slope = Math.atan2(RISE, HALF)
  const long = Math.hypot(HALF, RISE) + 0.62
  const inside = <meshStandardMaterial map={inn} roughness={0.95} envMapIntensity={0.14} />
  return (
    <group>
      <mesh position={[0, 0.02, -4]} rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[12.2, 16.3]} /><meshStandardMaterial map={assets.map.asphalt} color="#9a958e" roughness={0.9} envMapIntensity={0.3} /></mesh>
      <Solid p={[0, -0.12, 4.2]} s={[12.7, 0.3, 0.36]} m={look.roof} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Solid p={[s * 6.13, 2, -4]} s={[0.14, 4, 16.4]} m={look.red} />
          <mesh position={[s * 6.02, 2, -4]}><boxGeometry args={[0.06, 4, 16.2]} />{inside}</mesh>
          <Solid p={[s * 4.4, 1.86, 4.13]} s={[3.6, 3.72, 0.14]} m={look.red} />
          <mesh position={[s * 4.4, 2, 4.02]}><boxGeometry args={[3.6, 4, 0.06]} />{inside}</mesh>
          <Solid p={[s * 6.2, 1.98, 4.2]} s={[0.2, 3.96, 0.2]} m={look.white} />
          <group rotation-y={(s * Math.PI) / 2} position={[s * 6.2, 0, -4]}><Battens from={-8.2} to={8.2} base={0.05} top={() => 3.9} z={0.014} m={look.red} /></group>
          {[-9, -5, 0.6].map((z) => <Window key={z} p={[s * 6.22, 2.2, z]} ry={(s * Math.PI) / 2} />)}
          <group position={[(s * (HALF + 0.52)) / 2, EAVE + RISE / 2 - 0.02, -3.9]} rotation-z={-s * slope}>
            <mesh material={look.roof} castShadow receiveShadow><boxGeometry args={[long, 0.09, 17.5]} /></mesh>
            {Array.from({ length: 44 }, (_, i) => <mesh key={i} material={look.roof} position={[0, 0.06, -8.6 + i * 0.4]}><boxGeometry args={[long, 0.04, 0.035]} /></mesh>)}
            <Solid p={[0, -0.13, 8.72]} s={[long, 0.2, 0.05]} m={look.white} along />
            <Solid p={[0, -0.03, 8.76]} s={[long, 0.1, 0.05]} m={look.white} along />
            <Solid p={[0, -0.1, 0]} s={[long - 0.1, 0.05, 17.2]} m={look.red} />
          </group>
        </group>
      ))}
      <Solid p={[0, 3.6, 4.13]} s={[5.4, 0.3, 0.14]} m={look.red} />
      <Solid p={[0, 3.44, 4.21]} s={[5.5, 0.09, 0.1]} m={look.roof} />
      <Solid p={[0, 2, -12.13]} s={[12.4, 4, 0.14]} m={look.red} />
      <mesh position={[0, 2, -12.02]}><boxGeometry args={[12, 4, 0.06]} />{inside}</mesh>
      {/* the gable boards hang a little in front of the wall below */}
      <mesh geometry={floor} material={look.red} position={[0, EAVE - 0.24, 4.1]} castShadow receiveShadow />
      <Solid p={[0, EAVE - 0.31, 4.17]} s={[12.4, 0.2, 0.14]} m={look.red} />
      <Battens from={-6.05} to={6.05} base={EAVE - 0.4} top={(x) => roofAt(x) - 0.16} z={4.255} m={look.red} />
      <Battens from={-6.1} to={-5.1} base={0.05} top={() => 3.6} z={4.212} m={look.red} />
      <Battens from={5.1} to={6.1} base={0.05} top={() => 3.6} z={4.212} m={look.red} />
      <mesh geometry={floor} material={look.red} position={[0, EAVE - 0.24, -12.2]} />
      <Doors look={look} />
      <Letters text={site.sign} />
      {[-10, -6.5, -3, 0.5].map((z) => <mesh key={z} position={[0, 3.98, z]}><boxGeometry args={[12, 0.18, 0.1]} /><meshStandardMaterial color="#6b5138" envMapIntensity={0.15} /></mesh>)}
      {[-8.4, -4.4, -0.4].map((z) => (
        <group key={z} position={[0.8, 3.6, z]}>
          <mesh><boxGeometry args={[0.1, 0.05, 1.5]} /><meshBasicMaterial color={[2.4, 2.3, 2]} /></mesh>
          <pointLight position-y={-0.3} intensity={2.6} distance={12} decay={1.7} color="#fff0d2" />
        </group>
      ))}
    </group>
  )
}

/** The little clubhouse beside the boathouse, with its porch. */
function Clubhouse({ look }: { look: Look }) {
  const W = 8, D = 9, H = 2.9, R = 1.75
  const face = useMemo(() => gableShape(W, R, 0.14), [])
  const slope = Math.atan2(R, W / 2)
  const long = Math.hypot(W / 2, R) + 0.6
  const pickets = Array.from({ length: 34 }, (_, i) => -W / 2 + 0.2 + i * 0.176)
  return (
    <group position={[-14.4, 0, -3]}>
      <Solid p={[0, 0.2, 0]} s={[W + 0.1, 0.5, D + 0.1]} m={useMemo(() => new MeshStandardMaterial({ map: assets.map.asphalt, color: '#c9c5bd', roughness: 0.95 }), [])} />
      <Solid p={[0, 0.45 + H / 2, 0]} s={[W, H, D]} m={look.siding} tile={1.15} />
      <mesh geometry={face} material={look.siding} position={[0, 0.45 + H, D / 2 - 0.14]} castShadow receiveShadow />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Solid p={[s * (W / 2 - 0.02), 0.45 + H / 2, D / 2 + 0.02]} s={[0.16, H, 0.08]} m={look.white} />
          <group position={[(s * (W / 2 + 0.5)) / 2, 0.45 + H + R / 2 - 0.06, 0.45]} rotation-z={-s * slope}>
            <mesh castShadow receiveShadow material={look.roof}><boxGeometry args={[long, 0.1, D + 2]} /></mesh>
            {Array.from({ length: 13 }, (_, i) => <mesh key={i} material={look.roof} position={[-long / 2 + (i + 0.5) * (long / 13), 0.065, 0]} rotation-z={0.1}><boxGeometry args={[long / 13, 0.03, D + 2]} /></mesh>)}
            <Solid p={[0, -0.1, D / 2 + 1.01]} s={[long, 0.24, 0.05]} m={look.white} along />
          </group>
        </group>
      ))}
      {[-2.5, -0.2].map((x) => <Window key={x} p={[x, 2, D / 2 + 0.03]} w={1.35} h={1.15} />)}
      <Solid p={[2.3, 1.55, D / 2 + 0.03]} s={[1.05, 2.15, 0.09]} m={look.white} />
      <mesh position={[2.3, 1.75, D / 2 + 0.085]}><planeGeometry args={[0.72, 1.2]} /><meshStandardMaterial color="#0d1112" roughness={0.05} /></mesh>
      {/* porch */}
      <Solid p={[0, 0.38, D / 2 + 1]} s={[W, 0.14, 2]} m={look.siding} along />
      {[-1, 1].map((s) => <Solid key={s} p={[s * (W / 2 - 0.12), 1.85, D / 2 + 1.35]} s={[0.12, 2.9, 0.12]} m={look.red} />)}
      <Solid p={[-1, 1.36, D / 2 + 1.98]} s={[6, 0.05, 0.17]} m={look.white} along />
      <Solid p={[-1, 0.5, D / 2 + 1.99]} s={[6, 0.14, 0.05]} m={look.white} along />
      {pickets.map((x) => <Solid key={x} p={[x, 0.95, D / 2 + 1.96]} s={[0.115, 0.76, 0.025]} m={look.red} />)}
      {[0, 1].map((i) => <Solid key={i} p={[2.9, 0.12 + i * 0.13, D / 2 + 2.5 - i * 0.28]} s={[1.5, 0.05, 0.3]} m={look.siding} along />)}
    </group>
  )
}

export function Boathouse() {
  const look = useLook()
  return (
    <group>
      <MainBuilding look={look} />
      <Clubhouse look={look} />
      <Racks /><OarWall /><Desk /><Erg /><Trestles /><BeachFlag />
      {[9.4, 13.2].map((x) => <mesh key={x} position={[x, 4, 8.4]} castShadow><cylinderGeometry args={[0.035, 0.065, 8, 12]} /><meshStandardMaterial color="#dcdcd8" roughness={0.45} /></mesh>)}
      <Box p={[5.5, 0.45, -11]} s={[0.9, 0.9, 1.1]} c="#4a3a2a" />
      <mesh position={[5.5, 1.1, -11]}><cylinderGeometry args={[0.13, 0.05, 0.24, 18]} /><meshStandardMaterial color="#e8b64a" metalness={0.8} roughness={0.3} /></mesh>
    </group>
  )
}
