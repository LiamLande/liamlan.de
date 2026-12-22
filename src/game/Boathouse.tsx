import { club } from '../site'
import { useMemo } from 'react'
import { DoubleSide, ExtrudeGeometry, Shape } from 'three'
import { Hull, makeOar } from './Scull'
import { planks, screenTexture, signTexture } from './textures'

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
  return <mesh position={p} rotation={rot} castShadow={shadow} receiveShadow><boxGeometry args={s} /><meshStandardMaterial color={c ?? '#fff'} map={map ?? null} roughness={r} /></mesh>
}

function Window({ p, ry = 0, w = 1.1, h = 1.3 }: { p: P; ry?: number; w?: number; h?: number }) {
  return (
    <group position={p} rotation-y={ry}>
      <Box p={[0, 0, 0]} s={[w + 0.22, h + 0.22, 0.08]} c={WHITE} />
      <mesh position-z={0.05}><planeGeometry args={[w, h]} /><meshStandardMaterial color="#ffdba0" emissive="#ffb765" emissiveIntensity={0.55} roughness={0.2} /></mesh>
      <Box p={[0, 0, 0.06]} s={[0.05, h, 0.04]} c={WHITE} shadow={false} />
      <Box p={[0, h * 0.12, 0.06]} s={[w, 0.05, 0.04]} c={WHITE} shadow={false} />
    </group>
  )
}

/** Neighbouring wharf houses along the quay. */
function Wharf({ x, w, d, h, color }: { x: number; w: number; d: number; h: number; color: string }) {
  const [wall, roof, tex] = useMemo(() => {
    const t = planks(color, 12, undefined, 0.05)
    t.repeat.set(2, 1)
    return [gable(w, w * 0.42, d), gable(w + 0.9, w * 0.42 + 0.38, d + 0.9), t]
  }, [w, d, color])
  const rows = Math.floor((h - 1) / 2.3)
  const cols = Math.max(2, Math.floor(w / 2.6))
  return (
    <group position={[x, 0, 9.4 - d]}>
      <mesh position={[0, h / 2, d / 2]} castShadow receiveShadow><boxGeometry args={[w, h, d]} /><meshStandardMaterial map={tex} roughness={0.95} /></mesh>
      <mesh geometry={wall} position-y={h}><meshStandardMaterial color={color} roughness={0.95} /></mesh>
      <mesh geometry={roof} position={[0, h - 0.16, -0.6]} castShadow><meshStandardMaterial color="#4c4650" roughness={0.9} /></mesh>
      <mesh geometry={wall} position={[0, h, 0.34]}><meshStandardMaterial color={color} roughness={0.95} /></mesh>
      {[-1, 1].map((s) => <Box key={s} p={[s * (w / 2 - 0.08), h / 2, d]} s={[0.26, h, 0.12]} c={WHITE} />)}
      {Array.from({ length: rows * cols }, (_, i) => (
        <Window key={i} p={[((i % cols) - (cols - 1) / 2) * (w / cols), 1.7 + Math.floor(i / cols) * 2.3, d + 0.02]} w={0.85} h={1.15} />
      ))}
      <Window p={[0, h + w * 0.15, d + 0.36]} w={0.8} h={0.95} />
    </group>
  )
}

function Racks() {
  const hulls = ['#f6f1e6', club.yellow, '#2f7f86', club.green, club.black, '#f6f1e6']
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
      <group position-y={0.86} rotation-y={Math.PI / 2}><Hull color="#2f7f86" /></group>
    </group>
  )
}

function Flag() {
  return (
    <group position={[10, 0, 8]}>
      <mesh position-y={4.2} castShadow><cylinderGeometry args={[0.04, 0.07, 8.4, 10]} /><meshStandardMaterial color={WHITE} /></mesh>
      <mesh position-y={8.45}><sphereGeometry args={[0.1, 12, 10]} /><meshStandardMaterial color={club.yellow} /></mesh>
      <group position={[-1.18, 7.4, 0]} rotation-y={0.12}>
        <Box p={[0, 0, 0]} s={[2.2, 1.6, 0.02]} c="#c8322f" />
        <Box p={[0.3, 0, 0]} s={[0.4, 1.6, 0.03]} c={WHITE} /><Box p={[0, 0, 0]} s={[2.2, 0.4, 0.03]} c={WHITE} />
        <Box p={[0.3, 0, 0]} s={[0.2, 1.6, 0.04]} c="#1f3f77" /><Box p={[0, 0, 0]} s={[2.2, 0.2, 0.04]} c="#1f3f77" />
      </group>
    </group>
  )
}

export function Boathouse() {
  const t = useMemo(() => {
    const out = planks('#a63a2b', 10)
    const inn = planks('#cda171', 10)
    const long = (t: typeof out, n: number) => { const c = t.clone(); c.repeat.set(n, 1); return c }
    const floor = planks('#a37a54', 14)
    const door = planks(club.green, 7, undefined, 0.03)
    floor.repeat.set(3, 2)
    return { out, inn, outL: long(out, 5), innL: long(inn, 5), outB: long(out, 4), innB: long(inn, 4), floor, door, sign: signTexture(), gable: gable(12.4, 3, 0.2), inner: gable(12.4, 3, 0.06) }
  }, [])
  const slope = Math.atan2(3, 6.2)
  const half = Math.hypot(6.2, 3) + 0.7
  return (
    <group>
      <mesh position={[0, 0.015, -4]} rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[12.2, 16.2]} /><meshStandardMaterial map={t.floor} roughness={0.75} /></mesh>
      {/* walls: red outside, bare pine inside */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box p={[s * 6.13, 2, -4]} s={[0.14, 4, 16.4]} map={t.outL} />
          <Box p={[s * 6.03, 2, -4]} s={[0.06, 4, 16.2]} map={t.innL} />
          <Box p={[s * 4.4, 2, 4.13]} s={[3.6, 4, 0.14]} map={t.out} />
          <Box p={[s * 4.4, 2, 4.03]} s={[3.6, 4, 0.06]} map={t.inn} />
          <Box p={[s * 6.14, 2, 4.2]} s={[0.3, 4, 0.12]} c={WHITE} />
          <Box p={[s * 2.68, 1.75, 4.22]} s={[0.2, 3.5, 0.1]} c={WHITE} />
          {/* open door leaf, folded back against the wall */}
          <Box p={[s * 4.05, 1.7, 4.32]} s={[2.4, 3.3, 0.08]} map={t.door} />
          {[0.35, 1.7, 3.05].map((y) => <Box key={y} p={[s * 4.05, y, 4.38]} s={[2.4, 0.16, 0.05]} c={WHITE} />)}
          {[-9, -5, 0.6].map((z) => <Window key={z} p={[s * 6.21, 2.2, z]} ry={(s * Math.PI) / 2} />)}
          <Window p={[5.98, 2.35, 1.4]} ry={-Math.PI / 2} />
          <mesh position={[s * 3.33, 5.52, -4]} rotation-z={-s * slope} castShadow receiveShadow><boxGeometry args={[half, 0.16, 17.6]} /><meshStandardMaterial color="#4c4650" roughness={0.9} /></mesh>
          <mesh position={[s * 3.33, 5.4, -4]} rotation-z={-s * slope}><boxGeometry args={[half - 0.8, 0.06, 16]} /><meshStandardMaterial color="#b98b5c" roughness={0.9} /></mesh>
          <Box p={[s * 3.33, 5.56, 4.78]} s={[half, 0.3, 0.1]} c={WHITE} rot={[0, 0, -s * slope]} />
        </group>
      ))}
      <Box p={[0, 3.72, 4.13]} s={[5.4, 0.56, 0.14]} map={t.out} />
      <Box p={[0, 3.72, 4.03]} s={[5.4, 0.56, 0.06]} map={t.inn} />
      <Box p={[0, 3.52, 4.22]} s={[5.56, 0.2, 0.1]} c={WHITE} />
      <Box p={[0, 2, -12.13]} s={[12.4, 4, 0.14]} map={t.outB} />
      <Box p={[0, 2, -12.03]} s={[12, 4, 0.06]} map={t.innB} />
      <mesh geometry={t.gable} position={[0, 4, 4]} castShadow><meshStandardMaterial color="#a63a2b" roughness={0.95} /></mesh>
      <mesh geometry={t.gable} position={[0, 4, -12.2]}><meshStandardMaterial color="#a63a2b" roughness={0.95} /></mesh>
      <mesh geometry={t.inner} position={[0, 4, 3.93]}><meshStandardMaterial color="#cda171" roughness={0.95} /></mesh>
      <mesh geometry={t.inner} position={[0, 4, -11.98]}><meshStandardMaterial color="#cda171" roughness={0.95} /></mesh>
      <mesh position={[0, 4.72, 4.27]}><planeGeometry args={[4.6, 0.86]} /><meshStandardMaterial map={t.sign} side={DoubleSide} roughness={0.7} /></mesh>
      <Window p={[0, 5.9, 4.23]} w={0.8} h={0.75} />
      {/* rafters and lamps */}
      {[-10, -6.5, -3, 0.5].map((z) => <Box key={z} p={[0, 4.02, z]} s={[12, 0.18, 0.18]} c="#8a6443" />)}
      {[-8.2, -1.2].map((z) => (
        <group key={z} position={[0.8, 3.45, z]}>
          <mesh position-y={0.3}><cylinderGeometry args={[0.012, 0.012, 0.6, 6]} /><meshStandardMaterial color="#1b2a35" /></mesh>
          <mesh><coneGeometry args={[0.32, 0.22, 20, 1, true]} /><meshStandardMaterial color={club.green} side={DoubleSide} /></mesh>
          <mesh position-y={-0.08}><sphereGeometry args={[0.09, 12, 10]} /><meshBasicMaterial color="#ffe6b0" /></mesh>
          <pointLight position-y={-0.3} intensity={26} distance={16} decay={1.7} color="#ffcf92" />
        </group>
      ))}
      <Racks /><OarWall /><Desk /><Erg /><Trestles /><Flag />
      {/* cabinet with a cup on it */}
      <Box p={[5.5, 0.45, -11]} s={[0.9, 0.9, 1.1]} c={club.green} />
      <mesh position={[5.5, 1.1, -11]} castShadow><cylinderGeometry args={[0.13, 0.05, 0.24, 18]} /><meshStandardMaterial color="#e8b64a" metalness={0.6} roughness={0.3} /></mesh>
      <mesh position={[5.5, 0.94, -11]}><cylinderGeometry args={[0.03, 0.09, 0.1, 14]} /><meshStandardMaterial color="#e8b64a" metalness={0.6} roughness={0.3} /></mesh>
      <Wharf x={-20} w={8} d={11} h={6} color="#d59a3a" />
      <Wharf x={-29.2} w={7.4} d={12} h={8} color="#efe4d0" />
      <Wharf x={-38} w={8} d={11} h={6.4} color="#4f7a68" />
      <Wharf x={20.5} w={8.4} d={12} h={7.6} color="#efe4d0" />
      <Wharf x={30} w={7.6} d={11} h={6} color="#8f3b2e" />
      <Wharf x={39} w={8} d={12} h={8.2} color="#d59a3a" />
    </group>
  )
}
