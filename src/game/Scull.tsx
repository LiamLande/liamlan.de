import { club } from '../site'
import { useMemo } from 'react'
import { BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardMaterial, BoxGeometry, CylinderGeometry } from 'three'

/** An 8 m racing hull, bow towards +z. y = 0 is the waterline. */
export function hullGeometry() {
  const N = 40, M = 12, L = 4
  const pos: number[] = [], idx: number[] = []
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * 2 - 1
    const k = Math.pow(Math.max(0, 1 - Math.abs(t) ** 2.2), 0.72)
    const w = 0.012 + 0.135 * k
    const top = 0.13 + 0.05 * t * t
    const depth = 0.02 + 0.2 * k
    for (let j = 0; j < M; j++) {
      const a = (j / M) * Math.PI * 2
      const s = Math.sin(a)
      pos.push(Math.cos(a) * w, s > 0 ? top + s * 0.035 * (0.3 + k) : top + s * depth, t * L)
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const a = i * M + j, b = i * M + ((j + 1) % M), c = a + M, d = b + M
    idx.push(a, b, c, b, d, c)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export function Hull({ color, rigged = true }: { color: string; rigged?: boolean }) {
  const geo = useMemo(hullGeometry, [])
  return (
    <group>
      <mesh geometry={geo} castShadow receiveShadow><meshStandardMaterial color={color} roughness={0.28} /></mesh>
      <mesh position={[0, 0.17, 4]}><sphereGeometry args={[0.04, 10, 8]} /><meshStandardMaterial color="#ffffff" /></mesh>
      <mesh position={[0, -0.13, -2.6]}><boxGeometry args={[0.01, 0.14, 0.2]} /><meshStandardMaterial color="#1b2a35" /></mesh>
      <mesh position={[0, 0.155, 0.02]}><boxGeometry args={[0.2, 0.03, 1.5]} /><meshStandardMaterial color="#1b2a35" roughness={0.9} /></mesh>
      {[1, -1].map((s) => (
        <group key={s}>
          <mesh position={[s * 0.115, 0.185, 0.02]}><boxGeometry args={[0.02, 0.07, 1.6]} /><meshStandardMaterial color="#f6f1e6" /></mesh>
          {rigged && <Rigger s={s} />}
        </group>
      ))}
    </group>
  )
}

function Rigger({ s }: { s: number }) {
  const bar = (z: number) => {
    const dx = 0.7, dy = 0.14, dz = -0.15 - z
    const len = Math.hypot(dx, dy, dz)
    return (
      <group key={z} position={[s * 0.12, 0.2, z]} rotation-y={Math.atan2(-dz * s, dx) * 1 + (s < 0 ? Math.PI : 0)}>
        <mesh position={[len / 2, dy / 2, 0]} rotation-z={Math.PI / 2 + Math.atan2(dy, len)} castShadow><cylinderGeometry args={[0.013, 0.013, len, 8]} /><meshStandardMaterial color="#d9dcdd" metalness={0.5} roughness={0.4} /></mesh>
      </group>
    )
  }
  return <>{[-0.55, 0.2].map(bar)}<mesh position={[s * 0.8, 0.36, -0.15]}><boxGeometry args={[0.06, 0.08, 0.07]} /><meshStandardMaterial color="#1b2a35" /></mesh></>
}

export const INBOARD = 0.88
export const OUTBOARD = 2

/** Oar along +x (times side): handle at -INBOARD, blade tip at OUTBOARD. Pivot is the gate. */
export function makeOar(side: number, bladeColor = club.green) {
  const g = new Group()
  const add = (geo: BufferGeometry, color: string, x: number, parent: Group = g) => {
    const m = new Mesh(geo, new MeshStandardMaterial({ color, roughness: 0.45 }))
    m.position.x = x * side
    m.castShadow = true
    parent.add(m)
    return m
  }
  const tube = (r: number, len: number) => new CylinderGeometry(r, r, len, 10).rotateZ(Math.PI / 2)
  add(tube(0.02, INBOARD + OUTBOARD - 0.42), '#23303a', (OUTBOARD - 0.42 - INBOARD) / 2)
  add(tube(0.025, 0.14), club.yellow, -INBOARD + 0.06)
  add(tube(0.032, 0.12), '#f6f1e6', 0)
  const blade = new Group()
  blade.position.x = side * (OUTBOARD - 0.22)
  add(new BoxGeometry(0.44, 0.2, 0.014), bladeColor, 0, blade)
  const tip = add(new BoxGeometry(0.1, 0.202, 0.016), '#f6f1e6', 0.12, blade)
  tip.castShadow = false
  g.add(blade)
  return { group: g, blade }
}
