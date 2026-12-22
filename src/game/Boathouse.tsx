import { useMemo } from 'react'
import { BufferAttribute, BufferGeometry, ExtrudeGeometry, Path, PlaneGeometry, Shape, Vector2 } from 'three'
import { site } from '../site'
import { Interior } from './Interior'
import { Merged } from './Merged'
import { Kit, V3, rnd } from './kit'
import outlines from './letters.json'
import { DOOR, EAVE, HALF, RISE, WINDOWS, outdoor, roofAt } from './materials'
import { Yard } from './Yard'

export { SCREEN } from './Interior'

// The outside, after the real boathouse by Jonsvatnet. The inside is in Interior.tsx.

const WHITE = '#fff', REDS = ['#fff', '#f1e9e7', '#e6dad8', '#fff', '#fbf3f0']
const red = () => REDS[Math.floor(rnd(0, REDS.length))]
const BLACK = '#17191b'

function gable(w: number, h: number, d: number) {
  const s = new Shape()
  s.moveTo(-w / 2, 0)
  s.lineTo(w / 2, 0)
  s.lineTo(0, h)
  const g = new ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.7, uv.getY(i) / 1.7)
  return g
}

/** Narrow strips over the joints between the boards. No two are nailed up quite the same. */
function battens(k: Kit, from: number, to: number, base: number, top: (x: number) => number, z: number, skip?: (x: number) => boolean) {
  const n = Math.floor((to - from) / 0.21)
  for (let i = 0; i < n; i++) {
    const x = from + (i + 0.5) * 0.21 + rnd(-0.012, 0.012), h = top(x) - base + rnd(-0.01, 0.01)
    if (skip?.(x)) continue
    k.box('red', [x, base + h / 2, z + rnd(-0.003, 0.003)], [0.072, h, 0.036], { c: red(), rot: [0, 0, rnd(-0.002, 0.002)], grain: 1, r: 0.006 })
  }
}

/** The glass sits well behind the casing. */
function windowAt(k: Kit, pos: V3, turn: number, w = 1.1, h = 1.3, bars: 'cross' | 'none' = 'cross') {
  k.at(pos, [0, turn, 0], () => {
    k.card('glass', [0, 0, 0.012], w, h)
    for (const s of [-1, 1]) {
      k.box('white', [s * (w / 2 + 0.055), 0, 0.055], [0.12, h + 0.24, 0.1], { c: WHITE, r: 0.008 })
      k.box('white', [s * (w / 2 - 0.025), 0, 0.03], [0.05, h, 0.045], { c: WHITE })
      k.box('white', [0, s * (h / 2 - 0.025), 0.03], [w, 0.05, 0.045], { c: WHITE })
    }
    k.box('white', [0, h / 2 + 0.06, 0.06], [w + 0.26, 0.12, 0.115], { c: WHITE, r: 0.008 })
    k.box('white', [0, -h / 2 - 0.045, 0.075], [w + 0.3, 0.05, 0.16], { c: WHITE, rot: [0.12, 0, 0], r: 0.008 })
    if (bars === 'cross') {
      k.box('white', [0, 0, 0.03], [0.055, h, 0.04], { c: WHITE })
      k.box('white', [0, h * 0.13, 0.028], [w, 0.04, 0.034], { c: WHITE })
    }
  })
}

/** Half-round gutter along z with brackets, and its pipe down to the ground. */
function gutter(k: Kit, x: number, y: number, z0: number, z1: number, wall: number, c = BLACK) {
  const N = 8, pos: number[] = [], idx: number[] = []
  for (const r of [0.062, 0.057]) for (const z of [z0, z1]) for (let i = 0; i <= N; i++) { const a = Math.PI + (i / N) * Math.PI; pos.push(x + Math.cos(a) * r, y + Math.sin(a) * r, z) }
  for (const [o, flip] of [[0, false], [2 * (N + 1), true]] as const) for (let i = 0; i < N; i++) {
    const a = o + i, b = a + N + 1
    if (flip) idx.push(a, a + 1, b, b, a + 1, b + 1)
    else idx.push(a, b, a + 1, a + 1, b, b + 1)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array((pos.length / 3) * 2), 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  k.add('roof', g, undefined, undefined, c)
  const s = Math.sign(x - wall) || 1
  for (const e of [-1, 1]) k.rod('roof', [x + e * 0.062, y, z0], [x + e * 0.062, y, z1], 0.007, c, 0.007, 6)
  k.box('roof', [x, y - 0.03, z1], [0.12, 0.06, 0.006], { c })
  k.pipe('roof', [[x, y - 0.05, z1 - 0.35], [x, y - 0.14, z1 - 0.35], [wall + s * 0.07, y - 0.5, z1 - 0.35], [wall + s * 0.07, y - 0.6, z1 - 0.35], [wall + s * 0.07, 0.3, z1 - 0.35], [wall + s * 0.09, 0.17, z1 - 0.32], [wall + s * 0.16, 0.12, z1 - 0.24]], 0.038, c, 40, 10, 0.2)
  for (const h of [0.7, y - 0.8]) k.box('roof', [wall + s * 0.055, h, z1 - 0.35], [0.1, 0.03, 0.095], { c })
}

/** Cut-out letters nailed to the gable: outlines from letters.json, with a small bevel. */
function sign(k: Kit, text: string) {
  const all = outlines as unknown as Record<string, [number, ...number[][]]>, H = 0.54, WIDE = 1.08, GAP = 0.07
  const wide = (ch: string) => (ch === ' ' ? 0.34 : all[ch][0] * WIDE + GAP)
  let x = -([...text].reduce((w, ch) => w + wide(ch), 0) * H) / 2
  for (const ch of text) {
    if (ch !== ' ') {
      const [outer, ...holes] = (all[ch].slice(1) as number[][]).map((c) => Array.from({ length: c.length / 2 }, (_, i) => new Vector2(c[i * 2] * WIDE * H, c[i * 2 + 1] * H)))
      const s = new Shape(outer)
      s.holes.push(...holes.map((h) => new Path(h)))
      k.add('white', new ExtrudeGeometry(s, { depth: 0.022, bevelThickness: 0.005, bevelSize: 0.018, bevelSegments: 1, curveSegments: 1 }), [x + rnd(-0.004, 0.004), 4.12 + rnd(-0.006, 0.006), 4.29], [0, 0, rnd(-0.007, 0.007)], ['#fff', '#f3f1ea', '#faf8f2'][Math.floor(rnd(0, 3))])
    }
    x += wide(ch) * H
  }
}

/** Both sides have two leaves, folded back flat against the wall so their worn white insides show. */
function doors(k: Kit) {
  const h = DOOR.top - 0.06, w = 1.26
  for (const s of [-1, 1]) for (const i of [0, 1]) {
    k.at([s * (DOOR.half + 0.07 + i * (w + 0.03)), 0.05 + i * 0.012, 4.25 + i * 0.012], [0, -s * (i ? 0.045 : 0.022), s * (i ? 0.004 : -0.002)], () => {
      const x = (s * w) / 2
      k.box('red', [x, h / 2, 0.025], [w, h, 0.045], { c: '#e8dcd9', grain: 1 })
      const g = new PlaneGeometry(w - 0.012, h - 0.012)
      if (i) g.attributes.uv.array.forEach((v, j, a) => { a[j] = 1 - v })
      k.add('door', g, [x, h / 2, 0.0505])
      // Hinges, a bolt and the hole where a handle used to be
      for (const y of [0.42, 1.75, h - 0.42]) {
        k.rod('metal', [i ? 0 : s * -0.012, y - 0.07, 0.055], [i ? 0 : s * -0.012, y + 0.07, 0.055], 0.013, '#4a3a34')
        k.box('metal', [s * 0.07, y, 0.053], [0.13, 0.05, 0.005], { c: '#5a3d36', r: 0.002 })
      }
      if (i) return
      k.box('metal', [s * (w - 0.08), 1.32, 0.06], [0.05, 0.2, 0.016], { c: '#3b3e40' })
      k.rod('metal', [s * (w - 0.08), 1.1, 0.066], [s * (w - 0.08), 1.42, 0.066], 0.008, '#6a6e70')
      k.ball('matte', [s * (w * 0.5), 1.3, 0.052], 0.022, '#15130f', [1, 1, 0.15], 10, 6)
    })
    k.shade(s * (DOOR.half + 0.7 + i * 1.3), 4.36, 1.5, 0.5)
  }
}

function mainBuilding(k: Kit) {
  const slope = Math.atan2(RISE, HALF), long = Math.hypot(HALF, RISE) + 0.62
  k.box('concrete', [0, -0.19, -4], [12.75, 0.36, 16.7], { r: 0.02 })
  // Worn concrete sill where the boats are carried out
  k.box('concrete', [0, -0.105, 4.42], [5.5, 0.27, 0.62], { r: 0.03, rot: [0.04, 0, 0] })
  for (const s of [-1, 1]) {
    k.box('red', [s * 6.13, 2, -4], [0.12, 4, 16.4], { grain: 1 })
    k.box('red', [s * (DOOR.half + 1.8), 1.86, 4.13], [3.6, 3.72, 0.14], { grain: 1 })
    k.box('white', [s * 6.2, 1.98, 4.2], [0.2, 3.96, 0.2], { c: WHITE, r: 0.008 })
    k.box('white', [s * 6.2, 1.98, -12.2], [0.2, 3.96, 0.2], { c: WHITE, r: 0.008 })
    k.at([s * 6.19, 0, -4], [0, (s * Math.PI) / 2, 0], () => battens(k, -8.05, 8.05, 0.06, () => 3.86, 0.014, (x) => WINDOWS.some((z) => Math.abs(-s * (z + 4) - x) < 0.72)))
    for (const z of WINDOWS) {
      // Short strips above and below each window
      for (const dz of [-0.5, -0.25, 0, 0.25, 0.5]) for (const [y, h] of [[0.72, 1.32], [3.42, 0.88]]) k.box('red', [s * 6.204, y, z + dz], [0.03, h, 0.072], { c: red(), grain: 1 })
      windowAt(k, [s * 6.2, 2.2, z], (s * Math.PI) / 2)
    }
    // Door frame, once red and now mostly bare wood at the edges
    k.box('red', [s * (DOOR.half + 0.04), DOOR.top / 2, 4.16], [0.1, DOOR.top, 0.24], { c: '#9c8078', grain: 1 })
    k.at([(s * (HALF + 0.52)) / 2, EAVE + RISE / 2 - 0.02, -3.9], [0, 0, -s * slope], () => {
      k.box('roof', [0, 0, 0], [long, 0.07, 17.5], { c: '#fff', r: 0.01 })
      for (let i = 0; i < 44; i++) k.box('roof', [0, 0.052, -8.6 + i * 0.4], [long, 0.034, 0.03], { c: '#fff' })
      // Two white bargeboards, one in front of the other, under a black edge
      k.box('white', [0, -0.155, 8.69], [long, 0.19, 0.03], { c: WHITE, grain: 0 })
      k.box('white', [0, -0.075, 8.722], [long, 0.105, 0.03], { c: WHITE, grain: 0 })
      k.box('roof', [0, 0.02, 8.755], [long + 0.02, 0.085, 0.02], { c: '#fff' })
      k.box('roof', [0, 0.062, 8.7], [long + 0.02, 0.012, 0.14], { c: '#fff' })
      k.box('white', [0, -0.155, -8.69], [long, 0.19, 0.03], { c: WHITE, grain: 0 })
      // Underside of the overhang, on rafters
      k.box('red', [0, -0.05, 0], [long - 0.06, 0.03, 17.3], { c: '#c9b9b6', grain: 2 })
      k.box('white', [(s * long) / 2 - s * 0.015, -0.06, 0], [0.028, 0.16, 17.3], { c: WHITE, grain: 2 })
      for (let i = 0; i < 15; i++) k.box('red', [s * (long / 2 - 0.33), -0.115, -8.3 + i * 1.19], [0.62, 0.1, 0.048], { c: '#c9b9b6', grain: 0 })
    })
    gutter(k, s * (HALF + 0.63), roofAt(HALF + 0.56) - 0.04, -12.6, 4.8, s * 6.22)
  }
  k.box('roof', [0, EAVE + RISE + 0.05, -3.9], [0.24, 0.05, 17.5], { c: '#fff', r: 0.02 })
  // Over the doorway: header, dark drip edge
  k.box('red', [0, 3.62, 4.13], [2 * DOOR.half, 0.34, 0.14], { grain: 0, c: '#d8c8c4' })
  k.box('roof', [0, DOOR.top + 0.03, 4.24], [2 * DOOR.half + 5.2, 0.05, 0.12], { c: '#fff' })
  k.box('red', [0, 2, -12.13], [12.4, 4, 0.14], { grain: 1 })
  // The gable boards hang a little in front of the wall below.
  for (const z of [4.1, -12.24]) k.add('red', gable(2 * HALF, RISE, 0.14), [0, EAVE - 0.12, z])
  k.box('red', [0, EAVE - 0.34, 4.17], [12.4, 0.24, 0.14], { c: '#e6dad8', grain: 0 })
  battens(k, -6.1, 6.1, EAVE - 0.42, (x) => roofAt(x) - 0.09, 4.255)
  for (const s of [-1, 1]) battens(k, s < 0 ? -6.1 : 5.3, s < 0 ? -5.3 : 6.1, 0.06, () => 3.6, 4.214)
  doors(k)
  sign(k, site.sign)
  // Soft dark line where the walls meet the ground
  for (const s of [-1, 1]) k.shade(s * 6.4, -4, 0.9, 17.4, 0.02)
}

/** Black profiled roof tiles: a wave across, a step at every course. */
function tiles(length: number, depth: number) {
  const COURSES = 13, ACROSS = Math.round(depth / 0.05), pos: number[] = [], idx: number[] = []
  for (let c = 0; c < COURSES; c++) for (const e of [0, 1]) for (let j = 0; j <= ACROSS; j++) {
    const wave = Math.abs(Math.sin((j / 6) * Math.PI))
    pos.push(((c + e) / COURSES - 0.5) * length, 0.018 + 0.026 * (e ? 1 : 0) + 0.034 * wave ** 0.7, (j / ACROSS - 0.5) * depth)
  }
  const row = ACROSS + 1
  for (let r = 0; r < COURSES * 2 - 1; r++) for (let j = 0; j < ACROSS; j++) { const a = r * row + j, b = a + row; idx.push(a, a + 1, b, b, a + 1, b + 1) }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array((pos.length / 3) * 2), 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** The little clubhouse beside the boathouse, with its porch. */
function clubhouse(k: Kit) {
  const W = 8, D = 9, H = 2.9, R = 1.75, B = 0.45, F = D / 2
  const slope = Math.atan2(R, W / 2), long = Math.hypot(W / 2, R) + 0.6
  k.at([-14.4, 0, -3], [0, 0, 0], () => {
    k.box('concrete', [0, 0.2, 0], [W - 0.06, 0.5, D - 0.06], { r: 0.02 })
    k.box('siding', [0, B + H / 2, 0], [W, H, D], { grain: 0 })
    const face = gable(W, R, 0.14), uv = face.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.48, uv.getY(i) * 1.48)
    k.add('siding', face, [0, B + H, F - 0.14])
    for (const s of [-1, 1]) {
      for (const e of [-1, 1]) k.box('white', [s * (W / 2 - 0.05), B + H / 2, e * F], [0.15, H, 0.06], { c: WHITE, grain: 1 })
      k.box('white', [s * (W / 2), B + H / 2, F - 0.05], [0.06, H, 0.15], { c: WHITE, grain: 1 })
      k.at([(s * (W / 2 + 0.5)) / 2, B + H + R / 2 - 0.06, 0.45], [0, s < 0 ? Math.PI : 0, -slope], () => {
        k.box('roof', [0, 0, 0], [long, 0.04, D + 2], { c: '#fff' })
        k.add('roof', tiles(long, D + 2), undefined, undefined, '#e4e6e8')
        for (const e of [-1, 1]) {
          k.box('white', [0, -0.09, e * (D / 2 + 1.01)], [long, 0.2, 0.03], { c: WHITE, grain: 0 })
          k.box('white', [0, -0.02, e * (D / 2 + 1.04)], [long, 0.09, 0.03], { c: WHITE, grain: 0 })
          k.box('roof', [0, 0.05, e * (D / 2 + 1.03)], [long, 0.05, 0.1], { c: '#fff' })
        }
        k.box('siding', [0, -0.045, 0], [long - 0.04, 0.03, D + 1.95], { c: '#cbbab7', grain: 2 })
        k.box('white', [long / 2 - 0.015, -0.06, 0], [0.028, 0.14, D + 1.95], { c: WHITE, grain: 2 })
      })
      gutter(k, s * (W / 2 + 0.6), B + H - 0.27, -F - 0.5, F + 1.4, s * (W / 2 + 0.01))
    }
    k.box('roof', [0, B + H + R + 0.06, 0.45], [0.26, 0.07, D + 2], { c: '#fff', r: 0.03 })
    for (const x of [-2.6, -0.2]) windowAt(k, [x, 2, F + 0.005], 0, 1.35, 1.15)
    windowAt(k, [W / 2 + 0.005, 2, -1], Math.PI / 2, 1.1, 1.05)
    // Door with a glass pane, a handle and a lamp beside it
    k.box('white', [2.3, 1.56, F + 0.03], [1.12, 2.2, 0.08], { c: WHITE, r: 0.008 })
    k.box('white', [2.3, 1.53, F + 0.06], [0.92, 2.06, 0.05], { c: '#eceae2', r: 0.006 })
    k.card('glass', [2.3, 1.95, F + 0.088], 0.58, 0.85)
    for (const s of [-1, 1]) { k.box('white', [2.3 + s * 0.31, 1.95, F + 0.09], [0.04, 0.93, 0.02], { c: WHITE }); k.box('white', [2.3, 1.95 + s * 0.445, F + 0.09], [0.66, 0.04, 0.02], { c: WHITE }) }
    k.rod('metal', [2.66, 1.45, F + 0.12], [2.54, 1.45, F + 0.12], 0.009, '#b9bdbf')
    k.box('plain', [1.5, 2.3, F + 0.06], [0.11, 0.17, 0.1], { c: '#2a2c2e', r: 0.02 })
    k.ball('plain', [1.5, 2.2, F + 0.075], 0.045, '#e8e4d4')
    // Porch: boards on posts, a red picket railing with a white cap, and grey steps
    for (let i = 0; i < 14; i++) k.box('deck', [0, B - 0.02, F + 0.1 + i * 0.142], [W, 0.03, 0.134], { c: ['#fff', '#d9d5cd', '#eeeae2'][i % 3], grain: 0 })
    k.box('red', [0, B - 0.13, F + 2.03], [W, 0.19, 0.04], { grain: 0 })
    for (const x of [-3.8, -1.3, 1.6, 3.8]) k.box('concrete', [x, 0.13, F + 1.9], [0.24, 0.4, 0.24], { r: 0.015 })
    const post = (x: number, h: number) => k.box('red', [x, B + h / 2, F + 1.94], [0.115, h, 0.115], { grain: 1 })
    post(-W / 2 + 0.08, 2.75); post(W / 2 - 0.08, 2.75); post(2.02, 0.95); post(-1, 0.95)
    for (const [y, h, d] of [[1.4, 0.045, 0.17], [1.3, 0.09, 0.035], [0.62, 0.09, 0.035]]) k.box(y === 0.62 ? 'red' : 'white', [-0.97, y, F + 1.94], [5.95, h, d], { c: WHITE, grain: 0 })
    for (let i = 0; i < 40; i++) k.box('red', [-3.82 + i * 0.1475, 0.96, F + 1.975], [0.108, 0.8, 0.022], { c: red(), grain: 1 })
    for (let i = 0; i < 9; i++) k.box('red', [W / 2 - 0.05, 0.96, F + 0.15 + i * 0.2], [0.022, 0.8, 0.108], { c: red(), grain: 1 })
    k.box('white', [W / 2 - 0.05, 1.4, F + 1], [0.17, 0.045, 2], { c: WHITE, grain: 2 })
    for (let i = 0; i < 3; i++) for (const z of [0, 0.15]) k.box('deck', [2.98, 0.33 - i * 0.12, F + 2.14 + i * 0.28 + z], [1.6, 0.036, 0.14], { c: i % 2 ? '#c9c4ba' : '#e4dfd5', grain: 0 })
    for (const x of [2.25, 3.7]) k.box('deck', [x, 0.12, F + 2.42], [0.045, 0.2, 0.98], { c: '#a9a498', grain: 2, rot: [0.4, 0, 0] })
    k.shade(0, F + 1.4, W + 1, 3.4, 0.02)
    k.shade(W / 2 + 0.15, 0, 1, D + 0.6, 0.02)
  })
}

export function Boathouse() {
  const kit = useMemo(() => {
    const k = new Kit()
    mainBuilding(k)
    clubhouse(k)
    return k
  }, [])
  return (
    <group>
      <Merged kit={kit} mats={outdoor()} shadows />
      <Interior />
      <Yard />
    </group>
  )
}
