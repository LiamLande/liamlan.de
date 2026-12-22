import { useMemo } from 'react'
import { Color, InstancedMesh, Object3D } from 'three'
import { club } from '../site'
import { useStore } from '../store'
import { LANE_X, RACE_M, START_Z, WATER_Y } from './state'
import { boardTexture, finishTexture } from './textures'

/** Lane buoys, distance boards and the finish gate. */
export function Course() {
  const intro = useStore((s) => s.mode === 'intro') // keep the title view clear
  const n = Math.floor(RACE_M / 10) + 1
  const place = (m: InstancedMesh | null) => {
    if (!m) return
    const o = new Object3D(), c = new Color()
    for (let i = 0; i < n * 2; i++) {
      const k = Math.floor(i / 2)
      o.position.set(LANE_X + (i % 2 ? 6 : -6), WATER_Y + 0.05, START_Z + k * 10)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, c.set(k % 5 === 0 ? club.yellow : '#fff3dc'))
    }
    m.computeBoundingSphere()
  }
  const signs = useMemo(() => [0, 50, 100, 150, 200].map((d) => ({ d, tex: boardTexture(d ? String(d) : 'START', club.black, '#fff3dc') })), [])
  const banner = useMemo(finishTexture, [])
  return (
    <group visible={!intro}>
      <instancedMesh ref={place} args={[undefined, undefined, n * 2]} castShadow><sphereGeometry args={[0.24, 14, 10]} /><meshStandardMaterial roughness={0.5} /></instancedMesh>
      {signs.map(({ d, tex }) => (
        <group key={d} position={[LANE_X - 7.6, WATER_Y, START_Z + d]}>
          <mesh position-y={0.05} castShadow><cylinderGeometry args={[0.75, 0.75, 0.3, 14]} /><meshStandardMaterial color={club.yellow} /></mesh>
          <mesh position-y={0.8}><cylinderGeometry args={[0.05, 0.05, 1.4, 8]} /><meshStandardMaterial color="#f6f1e6" /></mesh>
          {[0, Math.PI].map((ry) => <mesh key={ry} position-y={1.75} rotation-y={ry} castShadow><planeGeometry args={[1.2, 1.2]} /><meshStandardMaterial map={tex} /></mesh>)}
        </group>
      ))}
      <group position={[LANE_X, WATER_Y, START_Z + RACE_M]}>
        {[-7.4, 7.4].map((x) => <mesh key={x} position={[x, 2.4, 0]} castShadow><cylinderGeometry args={[0.16, 0.2, 5.6, 10]} /><meshStandardMaterial color="#f6f1e6" /></mesh>)}
        {[0, Math.PI].map((ry) => <mesh key={ry} position-y={4.6} rotation-y={ry}><planeGeometry args={[14.8, 1.5]} /><meshStandardMaterial map={banner} /></mesh>)}
      </group>
    </group>
  )
}
