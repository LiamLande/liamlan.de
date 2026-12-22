import { useMemo } from 'react'
import { PlaneGeometry } from 'three'
import { club } from '../site'
import { Merged } from './Merged'
import { Kit, V3 } from './kit'
import { outdoor } from './materials'
import { Hull } from './Scull'

const ALU = '#cfd2d2', GALV = '#9ba1a2', BLACK = '#1b1d1e'
/** Where the club's single stands on trestles for washing and rigging. */
export const TRESTLES = { x: -9.2, z: 7.3, turn: 0.06 }

/** A welded steel trestle, painted light grey: two uprights, wide feet and a padded cradle. */
function trestle(k: Kit, pos: V3, turn: number) {
  k.at(pos, [0, turn, 0], () => {
    for (const s of [-1, 1]) {
      k.box('plain', [s * 0.3, 0.42, 0], [0.04, 0.8, 0.04], { c: ALU, r: 0.006 })
      k.box('plain', [s * 0.3, 0.035, 0], [0.04, 0.04, 0.62], { c: ALU, r: 0.006 })
      for (const e of [-1, 1]) k.box('matte', [s * 0.3, 0.022, e * 0.31], [0.048, 0.046, 0.03], { c: BLACK })
      k.box('plain', [s * 0.19, 0.79, 0], [0.26, 0.035, 0.04], { c: ALU, r: 0.006, rot: [0, 0, s * 0.42] })
      k.box('matte', [s * 0.18, 0.814, 0], [0.24, 0.03, 0.07], { c: '#33383a', r: 0.012, rot: [0, 0, s * 0.42] })
      k.shade(s * 0.3, 0, 0.3, 0.9, 0.025)
    }
    k.box('plain', [0, 0.3, 0], [0.58, 0.035, 0.035], { c: ALU, r: 0.006 })
  })
}

/** Municipal wheeled bin. */
function bin(k: Kit, pos: V3, turn: number, lid: string) {
  k.at(pos, [0, turn, 0], () => {
    const body = '#3a3e3f'
    k.box('plain', [0, 0.52, 0], [0.47, 0.86, 0.5], { c: body, r: 0.035 })
    k.box('plain', [0, 0.92, 0.01], [0.55, 0.07, 0.6], { c: body, r: 0.025 })
    k.box('plain', [0, 0.985, 0.02], [0.57, 0.06, 0.62], { c: lid, r: 0.028, rot: [0.05, 0, 0] })
    k.rod('plain', [-0.22, 0.96, -0.35], [0.22, 0.96, -0.35], 0.016, body)
    for (const s of [-1, 1]) {
      k.box('plain', [s * 0.2, 0.95, -0.31], [0.03, 0.05, 0.1], { c: body })
      k.lathe('matte', [s * 0.25, 0.1, -0.2], [[0, -0.025], [0.08, -0.025], [0.1, -0.015], [0.1, 0.015], [0.08, 0.025], [0, 0.025]], BLACK, [0, 0, Math.PI / 2], 18)
      k.box('plain', [s * 0.12, 0.4, 0.252], [0.012, 0.6, 0.012], { c: '#44494a' })
    }
    k.shade(0, 0, 0.95, 1, 0.025)
  })
}

function flagpole(k: Kit, x: number, z: number) {
  k.lathe('concrete', [x, 0, z], [[0.26, -0.1], [0.26, 0.06], [0.22, 0.09], [0, 0.09]])
  k.box('metal', [x, 0.16, z], [0.2, 0.18, 0.012], { c: GALV })
  k.rod('plain', [x, 0.08, z], [x, 8.6, z], 0.062, '#e4e4df', 0.032, 14)
  k.ball('metal', [x, 8.68, z], 0.07, '#c49a3f')
  k.pipe('matte', [[x + 0.05, 8.5, z], [x + 0.09, 5, z + 0.015], [x + 0.075, 1.25, z]], 0.004, '#e8e6dc', 14, 5)
  k.pipe('matte', [[x + 0.05, 8.5, z + 0.03], [x + 0.12, 5, z + 0.05], [x + 0.075, 1.25, z + 0.01]], 0.004, '#e8e6dc', 14, 5)
  k.rod('metal', [x + 0.07, 1.14, z], [x + 0.07, 1.36, z], 0.009, GALV)
  k.shade(x, z, 0.8, 0.8, 0.025)
}

function beachFlag(k: Kit) {
  k.at([-7.9, 0, 5.6], [0, 0.18, 0], () => {
    k.pipe('plain', [[-0.36, 0.05, 0], [-0.36, 2, 0], [-0.35, 3.2, 0], [-0.22, 3.85, 0], [0.1, 4.1, 0]], 0.012, BLACK, 24)
    // The cloth hangs in soft folds from the pole.
    const g = new PlaneGeometry(0.86, 3.44, 10, 24), p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / 0.86 + 0.5, v = p.getY(i)
      p.setZ(i, u * (0.05 * Math.sin(v * 3.1 + u * 4) + 0.025 * Math.sin(v * 8 - u * 3)) + 0.05 * u * u)
    }
    g.computeVertexNormals()
    k.add('flag', g, [0, 2.35, 0])
    for (const r of [0.4, 0.4 + Math.PI / 2]) k.box('metal', [-0.36, 0.03, 0], [0.9, 0.012, 0.05], { c: BLACK, rot: [0, r, 0] })
    k.lathe('matte', [-0.36, 0.035, 0], [[0.08, 0.03], [0.24, 0.035], [0.28, 0], [0.24, -0.02], [0.08, -0.02]], '#26292a')
    k.shade(-0.36, 0, 1, 1, 0.025)
  })
}

function wallThings(k: Kit) {
  // Water post with a hose on the front corner, and a puddle's worth of hose on the ground
  k.prop('garden_hose_wall_mounted_01', [5.72, 0.75, 4.38], [0, 0, 0], 1.15)
  k.rod('metal', [5.95, 0, 4.3], [5.95, 1.02, 4.3], 0.012, GALV)
  k.pipe('metal', [[5.95, 1, 4.3], [5.95, 1.04, 4.33], [5.95, 1.02, 4.4], [5.95, 0.97, 4.41]], 0.011, '#a98a4a', 10)
  k.pipe('matte', [[5.9, 0.8, 4.42], [5.85, 0.2, 4.5], [5.6, 0.035, 4.75], [5.1, 0.035, 5.2], [5.5, 0.035, 5.7], [6.1, 0.035, 5.3], [5.9, 0.04, 4.9], [5.3, 0.035, 5.05], [5.2, 0.035, 5.75], [6.2, 0.035, 5.95], [6.7, 0.035, 5.4]], 0.011, '#1d5a41', 70, 6)
  k.prop('lifebuoy', [-5.68, 1.25, 4.3], [0, 0, 0], 0.86)
  bin(k, [6.95, 0, 2.9], Math.PI / 2 + 0.05, '#35633f')
  bin(k, [6.93, 0, 2.2], Math.PI / 2 - 0.08, '#2f5f8a')
  k.prop('metal_trash_can', [6.8, 0, 1.4], [0, 0.6, 0], 0.8)
  k.shade(6.8, 1.4, 0.8, 0.8, 0.025)
  k.prop('hand_truck', [-6.95, 0, 2.4], [0, Math.PI / 2 + 0.1, 0], 0.95)
  k.shade(-6.8, 2.4, 0.9, 0.8, 0.025)
  k.prop('wooden_ladder', [-6.75, 0, 0.9], [0, 0.1, 0], [0.9, 1.35, 0.9])
  // Bucket and sponge by the boat that is being washed
  k.lathe('plain', [-7.05, 0.02, 7.85], [[0, 0], [0.1, 0], [0.135, 0.24], [0.142, 0.245], [0.13, 0.24], [0.1, 0.03], [0, 0.03]], '#2b2e30')
  k.lathe('glass', [-7.05, 0.18, 7.85], [[0, 0], [0.122, 0]], '#fff')
  k.pipe('metal', [[-7.185, 0.25, 7.85], [-7.14, 0.19, 7.99], [-7.05, 0.17, 8.02], [-6.96, 0.19, 7.99], [-6.915, 0.25, 7.85]], 0.003, GALV, 14, 4)
  k.box('matte', [-6.8, 0.045, 7.7], [0.13, 0.05, 0.08], { c: '#c9a93a', r: 0.012, rot: [0, 0.6, 0] })
  k.shade(-7.05, 7.85, 0.45, 0.45, 0.025)
}

export function Yard() {
  const kit = useMemo(() => {
    const k = new Kit()
    for (const s of [-1, 1]) trestle(k, [TRESTLES.x + s * 1.7, 0, TRESTLES.z - s * 1.7 * Math.sin(TRESTLES.turn)], Math.PI / 2 + TRESTLES.turn)
    // A spare pair, pushed together against the clubhouse side
    trestle(k, [-7.3, 0, -1.2], 0.2); trestle(k, [-7.35, 0, -1.65], 0.12)
    beachFlag(k)
    flagpole(k, 9.4, 8.4); flagpole(k, 13.2, 8.4)
    wallThings(k)
    return k
  }, [])
  return (
    <group>
      <Merged kit={kit} mats={outdoor()} shadows />
      <group position={[TRESTLES.x, 0.915, TRESTLES.z]} rotation-y={Math.PI / 2 + TRESTLES.turn}><Hull color={club.white} /></group>
    </group>
  )
}
