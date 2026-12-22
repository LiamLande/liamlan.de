import { useMemo } from 'react'
import { Merged } from './Merged'
import { Kit, V3, rnd } from './kit'
import { outdoor } from './materials'
import { DOCK_Y, WATER_Y } from './state'

const GALV = '#8f9697'
/** The first part is planks. Further out the pontoon has an old bitumen surface with heavy timber edges. */
const SEAM = 17.9, END = 25, HALF = 1.6

/** Horn cleat, 25 cm long, bolted down along z. */
function cleat(k: Kit, x: number, y: number, z: number) {
  k.box('metal', [x, y + 0.006, z], [0.06, 0.012, 0.17], { c: GALV, r: 0.003 })
  for (const s of [-1, 1]) k.rod('metal', [x, y, z + s * 0.045], [x, y + 0.05, z + s * 0.045], 0.013, GALV)
  k.pipe('metal', [[x, y + 0.066, z - 0.125], [x, y + 0.056, z - 0.06], [x, y + 0.056, z + 0.06], [x, y + 0.066, z + 0.125]], 0.013, GALV, 12, 8)
}

function planks(k: Kit) {
  const TINT = ['#fff', '#e9e5dc', '#d4d0c7', '#f4efe6', '#c6c1b6', '#ded8cb']
  for (let z = 13.02; z < SEAM - 0.1; z += 0.153) {
    const x = rnd(-0.012, 0.012), y = DOCK_Y - 0.02 + rnd(-0.003, 0.002)
    k.box('deck', [x, y, z + 0.0725], [HALF * 2 + 0.06, 0.04, 0.145], { c: TINT[Math.floor(rnd(0, 6))], grain: 0, rot: [rnd(-0.008, 0.008), rnd(-0.002, 0.002), 0], r: 0.006 })
    for (const nx of [-1.42, 0, 1.42]) for (const dz of [0.035, 0.11]) k.ball('metal', [nx + rnd(-0.012, 0.012), y + 0.0195, z + dz], 0.0055, '#4a3f38', [1, 0.35, 1], 6, 4)
  }
  for (const x of [-1.42, 0, 1.42]) k.box('deck', [x, DOCK_Y - 0.14, (13 + SEAM) / 2], [0.1, 0.2, SEAM - 13], { c: '#8a8578', grain: 2 })
  for (const s of [-1, 1]) k.box('deck', [s * 1.6, DOCK_Y - 0.13, (13 + SEAM) / 2], [0.05, 0.2, SEAM - 13], { c: '#a39d90', grain: 2 })
}

function pontoon(k: Kit) {
  const len = END - SEAM, mid = (END + SEAM) / 2
  k.box('tar', [0, DOCK_Y - 0.07, mid], [HALF * 2 - 0.26, 0.13, len - 0.02], { r: 0.012, tile: 2.6 })
  // Timber edges in lengths, higher than the surface and worn round
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const l = len / 3
    k.box('deck', [s * (HALF - 0.03) + rnd(-0.004, 0.004), DOCK_Y - 0.045 + rnd(-0.004, 0.004), SEAM + l * (i + 0.5)], [0.2, 0.15, l - 0.014], { c: ['#cfc7b2', '#b9b19d', '#dcd5c3'][i], grain: 2, r: 0.016, rot: [0, 0, s * 0.02] })
    for (const e of [-0.42, 0, 0.42]) k.rod('metal', [s * (HALF - 0.03), DOCK_Y + 0.02, SEAM + l * (i + 0.5 + e)], [s * (HALF - 0.03), DOCK_Y + 0.034, SEAM + l * (i + 0.5 + e)], 0.016, '#6b5a4e')
  }
  k.box('deck', [0, DOCK_Y - 0.045, END - 0.1], [HALF * 2 - 0.26, 0.15, 0.2], { c: '#c3bba6', grain: 0, r: 0.016 })
  k.box('metal', [0, DOCK_Y + 0.002, SEAM], [HALF * 2 - 0.1, 0.008, 0.2], { c: '#6f7577', r: 0.002 })
  // Moss and needles collect along the timber.
  for (const s of [-1, 1]) for (let i = 0; i < 26; i++) k.ball('matte', [s * (HALF - 0.145 + rnd(-0.012, 0.012)), DOCK_Y - 0.004, SEAM + 0.3 + rnd(0, len - 0.6)], rnd(0.012, 0.03), ['#3c4a1f', '#4c5426', '#57482c'][i % 3], [0.6, 0.35, 2.4], 6, 4)
}

function edges(k: Kit) {
  for (const s of [-1, 1]) {
    // Black rubber along the side where the boats lie
    k.pipe('matte', Array.from({ length: 13 }, (_, i): V3 => [s * (HALF + 0.05), DOCK_Y - 0.1, 13.2 + i * 0.97]), 0.034, '#141617', 36, 8)
    for (const z of [14.6, 20.5, 24.2]) cleat(k, s * (z > SEAM ? HALF - 0.03 : HALF - 0.12), z > SEAM ? DOCK_Y + 0.03 : DOCK_Y, z)
    for (const z of [14.4, 16.7, 19, 21.4, 23.8]) {
      k.box('plain', [s * 1.1, WATER_Y + 0.03, z], [0.8, 0.44, 1.5], { c: '#17191a', r: 0.05 })
      k.box('metal', [s * 1.1, DOCK_Y - 0.17, z], [0.84, 0.03, 0.08], { c: GALV })
    }
  }
  k.box('matte', [0, WATER_Y + 0.12, 19], [3, 0.36, 11.8], { c: '#0d0f0e' })
  // A mooring rope left in a coil, and somebody's boots
  k.pipe('matte', Array.from({ length: 34 }, (_, i): V3 => { const a = i * 0.62, r = 0.13 - 0.0021 * i; return [-1.15 + Math.cos(a) * r, DOCK_Y + 0.012 + (i % 11) * 0.0012 + Math.floor(i / 11) * 0.012, 23.4 + Math.sin(a) * r] }), 0.008, '#c9bf9d', 130, 5)
  k.prop('rubber_boots', [-1.1, DOCK_Y, 19.7], [0, 2.4, 0])
  k.shade(-1.1, 19.7, 0.5, 0.5, DOCK_Y + 0.004)
}

/** Old concrete ramp from the yard, with mossy sides. */
function ramp(k: Kit) {
  const drop = Math.atan2(-DOCK_Y, 2)
  k.box('concrete', [0, DOCK_Y / 2 - 0.42, 12], [3.7, 0.9, 2.06], { rot: [drop, 0, 0], r: 0.03 })
  k.box('concrete', [0, -0.388, 10.35], [3.9, 0.86, 1.4], { r: 0.03 })
  k.box('metal', [0, DOCK_Y + 0.02, 13.02], [3, 0.008, 0.3], { c: '#6f7577', rot: [0.03, 0, 0], r: 0.002 })
}

export function Dock() {
  const kit = useMemo(() => {
    const k = new Kit()
    ;[ramp, planks, pontoon, edges].forEach((f) => f(k))
    return k
  }, [])
  return <Merged kit={kit} mats={outdoor()} shadows />
}
