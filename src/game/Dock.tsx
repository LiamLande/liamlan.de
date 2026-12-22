import { useMemo } from 'react'
import {
  BoxGeometry,
} from 'three'
import { assets } from './assets'
import { hash } from './light'
import { DOCK_Y, WATER_Y } from './state'

// ---- Dock ---------------------------------------------------------------

/** A box whose texture keeps its real-world scale. `along` turns the boards. */
export function woodBox(w: number, h: number, d: number, metres: number, along = false) {
  const g = new BoxGeometry(w, h, d)
  const uv = g.attributes.uv, off = hash(w, d)
  const faces: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]
  faces.forEach(([a, b], f) => {
    for (let i = f * 4; i < f * 4 + 4; i++) {
      const u = (uv.getX(i) * a) / metres + off, v = (uv.getY(i) * b) / metres + off
      if (along) uv.setXY(i, v, u)
      else uv.setXY(i, u, v)
    }
  })
  return g
}

export function Dock() {
  const g = useMemo(() => ({ deck: woodBox(3.2, 0.12, 12, 2.2, true), ramp: woodBox(2.4, 0.1, 3.1, 2.2, true), side: woodBox(0.12, 0.34, 12.1, 2.2, true), end: woodBox(3.4, 0.34, 0.12, 2.2, true) }), [])
  const deck = <meshStandardMaterial map={assets.map.deck} normalMap={assets.map.deck_n} roughness={0.82} />
  return (
    <group>
      <mesh geometry={g.ramp} position={[0, DOCK_Y / 2 - 0.05, 11.75]} rotation-x={0.075} receiveShadow castShadow>{deck}</mesh>
      <mesh geometry={g.deck} position={[0, DOCK_Y - 0.06, 19]} receiveShadow castShadow>{deck}</mesh>
      {[-1.64, 1.64].map((x) => <mesh key={x} geometry={g.side} position={[x, DOCK_Y - 0.2, 19]} castShadow receiveShadow><meshStandardMaterial map={assets.map.deck} normalMap={assets.map.deck_n} color="#8f8a7c" roughness={0.9} /></mesh>)}
      {[13, 25].map((z) => <mesh key={z} geometry={g.end} position={[0, DOCK_Y - 0.2, z]} castShadow receiveShadow><meshStandardMaterial map={assets.map.deck} normalMap={assets.map.deck_n} color="#8f8a7c" roughness={0.9} /></mesh>)}
      {[14.5, 19, 23.5].flatMap((z) => [-1.2, 1.2].map((x) => <mesh key={`${x}${z}`} position={[x, WATER_Y - 0.02, z]}><boxGeometry args={[0.7, 0.4, 1.6]} /><meshStandardMaterial color="#1a1c1b" roughness={0.7} /></mesh>))}
    </group>
  )
}
