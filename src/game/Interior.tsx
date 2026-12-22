import { useMemo } from 'react'
import { BufferAttribute, BufferGeometry, Shape, ExtrudeGeometry } from 'three'
import { club } from '../site'
import { Kit, V3, rnd } from './kit'
import { Merged } from './Merged'
import { DOOR, EAVE, HALF, RISE, TUBES, TUBE_Y, WINDOWS, indoor, roofAt } from './materials'
import { screenTexture } from './textures'

export const SCREEN = { x: 5.44, y: 1.17, z: -2.5, w: 0.8, h: 0.45 }

const PINE = ['#fff4e4', '#efe2cf', '#dccdb8', '#c9bba8', '#f3e8d8']
const pine = () => PINE[Math.floor(rnd(0, PINE.length))]
const ALU = '#c9cdd0', STEEL = '#8d9498', BLACK = '#1c1f21'
/** Inner face of the wall boards. */
const WALL = 5.96, BACK = -11.96
/** Ceiling joists, which are the bottom chords of the roof trusses. */
const TRUSSES = Array.from({ length: 13 }, (_, i) => -11.3 + i * 1.22)

function gable() {
  const s = new Shape()
  s.moveTo(-HALF, 0)
  s.lineTo(HALF, 0)
  s.lineTo(0, RISE)
  const g = new ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false }), uv = g.attributes.uv
  // Boards run up the wall, so the picture is turned.
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) / 1.15, uv.getX(i) / 1.15)
  return g
}

function frame(k: Kit) {
  k.box('floor', [0, -0.03, -3.9], [12, 0.1, 16.2], { tile: 3, r: 0.001 })
  // Raw boards nailed to the outside of the studs
  for (const s of [-1, 1]) {
    k.box('board', [s * (WALL + 0.03), EAVE / 2, -4], [0.06, EAVE, 16], { grain: 1 })
    k.box('board', [s * (DOOR.half + 1.72), EAVE / 2, 4], [3.44, EAVE, 0.06], { grain: 1 })
    k.box('ply', [s * 5.89, 0.06, -4], [0.12, 0.05, 15.9], { c: pine() })
    k.box('ply', [s * 5.89, EAVE - 0.1, -4], [0.12, 0.1, 15.9], { c: pine() })
  }
  k.box('board', [0, EAVE / 2, BACK - 0.03], [12, EAVE, 0.06], { grain: 1 })
  k.box('board', [0, (EAVE + DOOR.top) / 2 + 0.03, 4], [2 * DOOR.half, EAVE - DOOR.top - 0.02, 0.06], { grain: 1 })
  k.box('ply', [0, DOOR.top + 0.13, 3.9], [2 * DOOR.half + 0.5, 0.22, 0.12], { c: pine() })
  for (const z of [4 - 0.03, BACK - 0.03]) k.add('board', gable(), [0, EAVE, z])
  for (let i = 0; i < 27; i++) {
    const z = -11.9 + i * 0.6
    for (const s of [-1, 1]) if (!WINDOWS.some((w) => Math.abs(w - z) < 0.52)) k.box('ply', [s * 5.91, EAVE / 2, z], [0.1, EAVE - 0.2, 0.048], { c: pine() })
  }
  for (let i = 0; i < 20; i++) {
    const x = -5.7 + i * 0.6
    k.box('ply', [x, roofAt(x) / 2, BACK + 0.05], [0.048, roofAt(x) - 0.3, 0.1], { c: pine() })
    if (Math.abs(x) > DOOR.half + 0.1) k.box('ply', [x, EAVE / 2, 3.92], [0.048, EAVE - 0.1, 0.1], { c: pine() })
  }
  for (const s of [-1, 1]) k.box('ply', [s * (DOOR.half + 0.05), DOOR.top / 2, 3.9], [0.1, DOOR.top, 0.13], { c: pine() })
  // Plywood up to elbow height, and a full sheet behind the desk
  for (let i = 0; i < 6; i++) k.box('ply', [5.85, 0.68, -11.85 + 1.22 + i * 2.45], [0.012, 1.2, 2.44], { c: ['#e9d7bd', '#f6e8d2', '#ddc9ab'][i % 3], grain: 2, r: 0.002 })
  k.box('ply', [5.842, 1.32, -2.5], [0.012, 2.44, 2.44], { c: '#f3e2c8', grain: 1, r: 0.002 })
  for (let i = 0; i < 5; i++) k.box('ply', [-4.78 + i * 2.44, 0.68, BACK + 0.11], [2.43, 1.2, 0.012], { c: ['#e2cfb2', '#f2e3cb'][i % 2], grain: 0, r: 0.002 })
  // Windows
  for (const s of [-1, 1]) for (const z of WINDOWS) k.at([s * 5.93, 2.2, z], [0, (-s * Math.PI) / 2, 0], () => {
    k.card('pane', [0, 0, 0.005], 1.1, 1.3)
    for (const x of [-0.58, 0, 0.58]) k.box('matte', [x, 0, 0.03], [x ? 0.09 : 0.04, 1.42, 0.06], { c: '#cfcabb' })
    for (const y of [-0.69, 0.16, 0.69]) k.box('matte', [0, y, 0.03], [1.2, y === 0.16 ? 0.035 : 0.09, y < 0 ? 0.13 : 0.06], { c: '#cfcabb' })
  })
}

function roof(k: Kit) {
  const slope = Math.atan2(RISE, HALF), len = Math.hypot(HALF, RISE)
  // Points on a rafter: x across, `down` is the distance under the roof boards.
  const y = (x: number, down: number) => roofAt(x) - 0.16 - down / Math.cos(slope)
  const beam = (a: [number, number], b: [number, number], z: number, h: number, t = 0.045) =>
    k.box('ply', [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z], [Math.hypot(b[0] - a[0], b[1] - a[1]), h, t], { rot: [0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])], c: pine(), grain: 0 })
  for (const s of [-1, 1]) k.box('board', [(s * HALF) / 2, y(HALF / 2, -0.03), -4], [len, 0.03, 16.1], { rot: [0, 0, -s * slope], grain: 2, c: '#d9cbb8' })
  for (const s of [-1, 1]) for (const x of [0.4, 2, 3.6, 5.2]) k.box('ply', [s * x, y(x, 0.025), -4], [0.098, 0.048, 16], { rot: [0, 0, -s * slope], c: '#e0cdb1', grain: 2 })
  for (const z of TRUSSES) {
    beam([-5.95, EAVE + 0.02], [5.95, EAVE + 0.02], z, 0.17)
    for (const s of [-1, 1]) {
      beam([s * 5.95, y(5.95, 0.12)], [0, y(0, 0.12)], z, 0.15)
      beam([s * 2, EAVE + 0.02], [s * 3.1, y(3.1, 0.15)], z + 0.045, 0.098)
      beam([s * 2, EAVE + 0.02], [s * 0.1, y(0, 0.3)], z + 0.045, 0.098)
      // Pressed steel plates over the joints
      for (const [x, py] of [[2, EAVE + 0.02], [3.1, y(3.1, 0.12)]]) k.box('metal', [s * x, py, z - 0.025], [0.2, 0.12, 0.003], { c: '#777d80', r: 0.001 })
    }
    k.box('metal', [0, y(0, 0.16), z - 0.025], [0.26, 0.16, 0.003], { c: '#777d80', r: 0.001 })
  }
  for (const [x, z] of TUBES) {
    k.box('plain', [x, TUBE_Y + 0.065, z], [0.12, 0.055, 1.58], { c: '#d5d5ce', r: 0.012 })
    for (const s of [-1, 1]) {
      k.rod('tube', [x + s * 0.035, TUBE_Y + 0.015, z - 0.73], [x + s * 0.035, TUBE_Y + 0.015, z + 0.73], 0.013)
      k.box('plain', [x, TUBE_Y + 0.02, z + s * 0.76], [0.11, 0.05, 0.04], { c: '#d5d5ce' })
      k.rod('metal', [x, TUBE_Y + 0.09, z + s * 0.6], [x, EAVE + 0.02, z + s * 0.6], 0.004, STEEL)
    }
  }
  k.pipe('matte', [[-1.7, 3.98, 3.9], [-1.66, 3.93, 1], [-1.74, 3.9, -2], [-1.7, 3.93, -6], [-1.72, 3.95, -11.9]], 0.007, '#ddddd4', 26, 5)
}

/** Bunches of red lane buoys hang from the joists, as they do in the real one. */
function buoys(k: Kit) {
  const spots: V3[] = [[-0.4, 3.45, 1.4], [1.7, 3.4, 0.8], [3.7, 3.5, 2.3], [-2.6, 3.5, -2.2], [0.5, 3.42, -3.3], [3.9, 3.46, -5.2], [0.9, 3.5, -7.6], [-2.4, 3.45, -7]]
  for (const [x, y, z] of spots) {
    const n = 8 + Math.floor(rnd(0, 5))
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, h = (i / n) * 0.36, r = 0.12 + 0.1 * Math.sin((i / n) * Math.PI)
      const red = ['#931f1a', '#a32a20', '#7d1a17', '#a53d2a'][i % 4]
      k.ball('plain', [x + Math.cos(a) * r, y - 0.2 + h, z + Math.sin(a) * r], rnd(0.088, 0.105), red, [1, 1.08, 1], 12, 9)
      k.rod('matte', [x + Math.cos(a) * r, y - 0.13 + h, z + Math.sin(a) * r], [x, y + 0.42, z], 0.004, '#c9c3a8', 0.004, 4)
    }
    k.rod('matte', [x, y + 0.36, z], [x, EAVE, z], 0.008, '#c9c3a8', 0.008, 5)
  }
}

// ---- Boats --------------------------------------------------------------

type Shell = { length: number; width: number; depth: number; seats: number; c: string; cover?: string }
const SINGLE = { length: 8.1, width: 0.29, depth: 0.23, seats: 1 }
const DOUBLE = { length: 10.1, width: 0.37, depth: 0.27, seats: 2 }
const QUAD = { length: 12.6, width: 0.46, depth: 0.31, seats: 4 }
const EIGHT = { length: 15.3, width: 0.58, depth: 0.36, seats: 8 }

/** Lofts a strip of cross-sections along z. */
function loft(rings: { z: number; pts: [number, number][] }[], v: (j: number, n: number) => number) {
  const n = rings[0].pts.length, pos: number[] = [], uv: number[] = [], idx: number[] = []
  rings.forEach((r, i) => r.pts.forEach(([x, y], j) => { pos.push(x, y, r.z); uv.push(i / (rings.length - 1), v(j, n)) }))
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n - 1; j++) {
    const a = i * n + j, b = a + n
    idx.push(a, b, a + 1, a + 1, b, b + 1)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** A racing shell without riggers. y = 0 is the gunwale, the bow points to +z. */
function shell(k: Kit, { length, width, depth, seats, c, cover }: Shell) {
  const N = 40, half = length / 2, pit = (seats * 1.32 + 0.5) / 2
  const at = (i: number) => {
    const t = (i / N) * 2 - 1, f = Math.pow(Math.max(0, 1 - Math.abs(t) ** 2.4), 0.8)
    return { z: t * half, w: 0.006 + (width / 2) * f, d: 0.03 + depth * (0.15 + 0.85 * f) - 0.03 * (1 - f), up: 0.035 * t * t }
  }
  const all = Array.from({ length: N + 1 }, (_, i) => at(i))
  const grow = cover ? 0.018 : 0
  const hull = all.map(({ z, w, d, up }) => ({
    z: z * (cover ? 1.004 : 1),
    pts: Array.from({ length: 15 }, (_, j): [number, number] => { const a = (j / 14) * Math.PI; return [Math.cos(a) * (w + grow), up - Math.sin(a) ** 0.85 * (d + grow)] }),
  }))
  k.add(cover ? 'matte' : 'gloss', loft(hull, (j, n) => j / (n - 1)), undefined, undefined, cover ?? c)
  if (cover) {
    k.add('matte', loft(all.map(({ z, w, up }) => ({ z: z * 1.004, pts: [-1, -0.5, 0, 0.5, 1].map((x): [number, number] => [x * (w + grow), up + 0.07 * (1 - x * x)]) })), () => 0.25), undefined, undefined, cover)
    for (let z = -half + 1; z < half; z += 1.5) {
      const { w, d } = at(((z / half + 1) / 2) * N)
      k.pipe('matte', Array.from({ length: 9 }, (_, j): V3 => { const a = (j / 8) * Math.PI; return [Math.cos(a) * (w + 0.022), -(Math.sin(a) ** 0.85) * (d + 0.022), z] }), 0.009, '#15181a', 14, 4)
    }
    return
  }
  // Fine canvas decks at the ends, and an open cockpit between them.
  const deck = (list: typeof all) => k.add('gloss', loft(list.map(({ z, w, up }) => ({ z, pts: [-1, -0.5, 0, 0.5, 1].map((x): [number, number] => [x * w, up + 0.03 * (1 - x * x)]) })), () => 0.27), undefined, undefined, c)
  deck(all.filter((s) => s.z <= -pit + length / N))
  deck(all.filter((s) => s.z >= pit - length / N))
  const inner = all.filter((s) => Math.abs(s.z) < pit + length / N)
  k.add('matte', loft(inner.map(({ z, w, d }) => ({ z, pts: [[-0.86 * w, 0.01], [-0.7 * w, -0.6 * d], [0.7 * w, -0.6 * d], [0.86 * w, 0.01]] as [number, number][] })), () => 0), undefined, undefined, '#2a2d2f')
  for (const s of [-1, 1]) k.box('plain', [s * width * 0.47, 0.012, 0], [0.03, 0.05, pit * 2], { c: '#2a2d2f' })
  for (let i = 0; i < seats; i++) {
    const z = (i - (seats - 1) / 2) * 1.32
    k.box('plain', [0, -0.03, z + 0.2], [width * 0.5, 0.02, 0.24], { c: '#24282a' })
    k.box('metal', [0, -0.05, z - 0.3], [width * 0.62, 0.05, 0.03], { c: ALU })
  }
  k.ball('plain', [0, 0, half], 0.024, '#f0f0ea')
  k.box('plain', [0, -depth * 0.95 - 0.06, -half * 0.62], [0.006, 0.12, 0.17], { c: '#23272a' })
}

function racks(k: Kit) {
  const LEVELS = [0.42, 1.14, 1.88, 2.62, 3.32]
  const white = '#eceae3', cream = '#dcd8c8'
  for (const z of [-10.7, -7.3, -3.9, -0.5, 2.7]) {
    for (const x of [-3.74, -5.8]) k.box('ply', [x, 1.94, z], [0.098, 3.9, 0.098], { c: pine() })
    k.box('metal', [-3.74, 0.03, z], [0.16, 0.012, 0.16], { c: STEEL })
    for (const y of LEVELS) {
      k.box('ply', [-4.76, y - 0.07, z + 0.075], [2.2, 0.098, 0.048], { c: pine() })
      // Old carpet keeps the boats from being scratched.
      k.box('matte', [-4.76, y - 0.065, z + 0.075], [1.9, 0.125, 0.06], { c: ['#5a625e', '#6b6358', '#4d5660'][Math.floor(rnd(0, 3))], r: 0.012 })
      for (const dx of [-0.03, 0.03]) k.ball('metal', [-3.74 + dx, y - 0.07 - dx, z - 0.05], 0.011, STEEL, [1, 1, 0.5], 6, 4)
    }
    k.shade(-3.74, z, 0.6, 0.6)
  }
  k.shade(-4.85, -4, 2.6, 16, 0.029)
  const put = (level: number, inner: boolean, z: number, s: Shell, turn = false) =>
    k.at([inner ? -5.3 : -4.32, LEVELS[level] + (s.cover ? 0.01 : 0.03), z], [0, turn ? Math.PI : 0, Math.PI], () => shell(k, s))
  put(0, false, -4.6, { ...QUAD, c: white })
  put(0, true, -5.2, { ...DOUBLE, c: '#c7b04a' })
  put(1, false, -4, { ...EIGHT, c: white })
  put(1, true, -4.8, { ...QUAD, c: cream }, true)
  put(2, false, -5.4, { ...DOUBLE, c: '#1f2325' })
  put(2, true, -4.4, { ...QUAD, c: white, cover: '#1e3d31' })
  put(3, false, -5.1, { ...DOUBLE, c: white, cover: '#27466b' }, true)
  put(3, true, -6.2, { ...SINGLE, c: '#c2261f' })
  put(4, false, -7, { ...SINGLE, c: white })
  put(4, true, -5, { ...SINGLE, c: cream })
  // Brackets high on the other wall carry the singles.
  for (const z of [-10.4, -7.2, -3.8, -0.4, 2.6]) for (const [y, reach] of [[3.02, 0.62], [3.55, 0.62]]) {
    k.box('metal', [5.84 - reach / 2, y - 0.025, z], [reach, 0.04, 0.04], { c: '#5b6468' })
    k.rod('metal', [5.84, y - 0.3, z], [5.84 - reach * 0.8, y - 0.03, z], 0.012, '#5b6468')
    k.box('matte', [5.8 - reach / 2, y, z], [reach - 0.12, 0.03, 0.07], { c: '#4d5660', r: 0.01 })
  }
  k.at([5.48, 3.05, -5.6], [0, 0, Math.PI], () => shell(k, { ...DOUBLE, c: white }))
  k.at([5.5, 3.58, -6.6], [0, 0, Math.PI], () => shell(k, { ...SINGLE, c: '#23272a' }))
}

/** One oar standing on its handle. Sculls are 2.9 m, sweep oars 3.75 m. */
function oar(k: Kit, x: number, z: number, length: number, lean: number, turn: number) {
  const blade = length > 3.2 ? 0.55 : 0.45, wide = length > 3.2 ? 0.125 : 0.105, neck = length - blade
  k.at([x, 0.06, z], [lean, turn, 0], () => {
    k.rod('matte', [0, 0, 0], [0, 0.13, 0], 0.017, ['#2d5fa8', '#d8752a', '#4b7f3a'][Math.floor(rnd(0, 3))])
    k.rod('plain', [0, 0.13, 0], [0, neck, 0], 0.021, '#1a1c1e', 0.014)
    // Yellow sleeve and its collar, as on the club's oars
    k.rod('plain', [0, length * 0.29, 0], [0, length * 0.36, 0], 0.026, '#d9cf2c')
    k.rod('plain', [0, length * 0.335, 0], [0, length * 0.342, 0], 0.045, '#26292b')
    // A hatchet blade: a thin curved plate, deeper on one side
    const N = 7, front: V3[] = []
    for (let i = 0; i <= N; i++) { const t = i / N; front.push([t, wide * Math.min(1, 0.16 + 1.15 * Math.sqrt(t)), 0]) }
    const pos: number[] = [], idx: number[] = [], col: number[] = []
    const ink = (t: number): V3 => (t > 0.8 ? [0.7, 0.6, 0.03] : [0.0, 0.17, 0.045])
    front.forEach(([t, w], i) => {
      const bow = 0.028 * Math.sin(t * Math.PI * 0.6)
      for (const f of [-0.75, 0, 1]) { pos.push(f * w, neck - 0.02 + t * blade, bow - 0.022 * f * f); col.push(...ink(t)) }
      if (i) for (const j of [0, 1]) { const a = (i - 1) * 3 + j, b = i * 3 + j; idx.push(a, a + 1, b, b, a + 1, b + 1) }
    })
    for (const side of [1, -1]) {
      const g = new BufferGeometry()
      g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
      g.setAttribute('uv', new BufferAttribute(new Float32Array((pos.length / 3) * 2), 2))
      g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3))
      g.setIndex(side > 0 ? [...idx] : idx.reduce<number[]>((o, _, i) => (i % 3 ? o : [...o, idx[i], idx[i + 2], idx[i + 1]]), []))
      g.computeVertexNormals()
      k.add('plain', g, [0, 0, side * 0.003])
    }
  })
}

function backWall(k: Kit) {
  for (const [y, z] of [[0.28, -11.55], [1.95, -11.62]]) for (const dz of [0, 0.22]) k.box('ply', [-0.55, y, z + dz], [5.5, 0.098, 0.04], { c: pine() })
  for (const x of [-3.28, -0.55, 2.18]) for (const y of [0.28, 1.95]) k.box('ply', [x, y, -11.62], [0.045, 0.14, 0.42], { c: pine() })
  for (let i = 0; i < 26; i++) {
    const x = -3.12 + i * 0.2
    if (i === 9 || i === 20) continue // two are out on the water
    oar(k, x + rnd(-0.02, 0.02), -11.42 - (i % 2) * 0.1, i < 15 ? 2.88 : 3.72, -0.035 + rnd(-0.006, 0.006), rnd(-0.4, 0.4))
  }
  k.shade(-0.5, -11.5, 6, 0.9)
  // Wing riggers on pegs above the bench
  for (let i = 0; i < 8; i++) k.at([3.05 + (i % 4) * 0.72, 3.22 - Math.floor(i / 4) * 0.62, -11.72 + rnd(0, 0.03)], [0, 0, rnd(-0.06, 0.06)], () => {
    const p: [number, number][] = [[-0.34, -0.36], [-0.17, 0.06], [0.17, 0.06], [0.34, -0.36]]
    p.slice(1).forEach((b, j) => { const a = p[j]; k.box('metal', [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0], [Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.05, 0.07, 0.022], { rot: [0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])], c: i % 3 ? '#e2e4e4' : '#2b2f31', r: 0.01 }) })
    for (const s of [-1, 1]) { k.rod('metal', [s * 0.34, -0.36, 0], [s * 0.34, -0.36, 0.14], 0.007, ALU); k.box('plain', [s * 0.34, -0.36, 0.08], [0.05, 0.06, 0.05], { c: '#202325', r: 0.01 }) }
    k.rod('ply', [0, 0.02, -0.15], [0, 0.05, 0.08], 0.012, '#e6cfae')
  })
}

function workbench(k: Kit) {
  k.at([4.55, 0, -11.45], [0, 0, 0], () => {
    for (const z of [-0.2, 0, 0.2]) k.box('ply', [0, 0.9, z], [2.5, 0.05, 0.198], { c: ['#c9ad86', '#bfa078', '#d3b892'][z > 0 ? 0 : z < 0 ? 1 : 2] })
    for (const x of [-1.15, 1.15]) for (const z of [-0.24, 0.24]) k.box('ply', [x, 0.44, z], [0.09, 0.88, 0.09], { c: '#d3b892' })
    k.box('ply', [0, 0.78, 0.26], [2.3, 0.12, 0.04], { c: '#cbb088' })
    k.box('ply', [0, 0.24, 0], [2.4, 0.03, 0.55], { c: '#cbb088' })
    k.prop('bench_vice_01', [-0.95, 0.925, 0.16], [0, 0, 0])
    k.prop('metal_toolbox', [0.72, 0.925, -0.05], [0, -0.3, 0])
    k.prop('Drill_01', [0.1, 0.925, 0.08], [0, 0.7, 0], 1.15)
    k.prop('combination_wrench', [-0.32, 0.927, 0.17], [0, 0.9, 0])
    k.prop('screwdrivers_02', [-0.5, 0.927, 0.05], [0, 0.4, 0])
    k.prop('plastic_jerrycan', [-0.8, 0.255, 0], [0, 0.5, 0])
    k.prop('plastic_crate_01', [-0.2, 0.255, 0], [0, 1.6, 0], 1.15)
    k.prop('plastic_crate_01', [0.35, 0.255, 0.02], [0, 1.5, 0], 1.15)
    // Tins of varnish and jars of bolts
    for (let i = 0; i < 7; i++) {
      const x = -0.62 + i * 0.13 + rnd(0, 0.03), h = rnd(0.08, 0.15), r = rnd(0.035, 0.055)
      k.rod(i % 3 ? 'metal' : 'plain', [x, 0.925, -0.2], [x, 0.925 + h, -0.2], r, ['#9aa0a2', '#7c3a2a', '#b7b7ae', '#2f4d66'][i % 4], r, 14)
    }
    // Board with tools
    k.box('ply', [0, 1.65, -0.375], [2.4, 0.9, 0.015], { c: '#d9c19c', grain: 0, r: 0.002 })
    k.prop('handsaw_wood', [-0.95, 1.36, -0.35], [Math.PI / 2, Math.PI, 0])
    k.at([0, 1.5, -0.35], [0, 0, 0], () => {
      k.prop('cross_pein_hammer', [-0.45, 0, 0]); k.prop('adjustable_wrench', [-0.25, 0, 0])
      for (let i = 0; i < 5; i++) k.prop('combination_wrench', [-0.05 + i * 0.09, 0.05 + 0.16 * (1 - i * 0.1), 0], [-Math.PI / 2, 0, 0], 1.05 - i * 0.12)
    })
    k.pipe('matte', [[0.85, 1.92, -0.34], [0.7, 1.7, -0.33], [0.85, 1.5, -0.33], [1, 1.7, -0.33], [0.85, 1.92, -0.33], [0.73, 1.68, -0.32], [0.86, 1.47, -0.32], [0.98, 1.68, -0.32], [0.86, 1.92, -0.32]], 0.012, '#c4622a', 40)
    k.shade(0, 0.05, 2.9, 1)
  })
}

// ---- Rowing machine -----------------------------------------------------

/** An air-braked rowing machine, 2.4 m long, with its fan towards -z. */
function erg(k: Kit, x: number, z: number, turn: number) {
  k.at([x, 0.02, z], [0, turn, 0], () => {
    const dark = '#34383b', grey = '#a9adaf'
    // Fan housing: a drum with ribbed, open sides
    k.at([0, 0.33, -0.86], [0, 0, 0], () => {
      k.lathe('plain', [0, 0, 0], [[0.1, -0.085], [0.25, -0.085], [0.272, -0.06], [0.272, 0.06], [0.25, 0.085], [0.1, 0.085]], dark, [0, 0, Math.PI / 2], 32)
      for (const s of [-1, 1]) {
        k.lathe('matte', [s * 0.078, 0, 0], [[0, 0], [0.235, 0]], '#08090a', [0, 0, (-s * Math.PI) / 2], 24)
        for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; k.rod('plain', [s * 0.088, Math.cos(a) * 0.07, Math.sin(a) * 0.07], [s * 0.088, Math.cos(a + 0.25) * 0.245, Math.sin(a + 0.25) * 0.245], 0.0035, dark, 0.0035, 4) }
        for (const r of [0.12, 0.18]) k.pipe('plain', Array.from({ length: 13 }, (_, i): V3 => [s * 0.088, Math.cos((i / 12) * Math.PI * 2) * r, Math.sin((i / 12) * Math.PI * 2) * r]), 0.0035, dark, 30, 4)
        k.lathe('plain', [s * 0.09, 0, 0], [[0, 0.012], [0.06, 0.008], [0.072, 0]], s > 0 ? '#3a3f43' : dark, [0, 0, (-s * Math.PI) / 2])
      }
    })
    // Frame: front feet, legs and the long rail
    k.box('plain', [0, 0.05, -1.0], [0.6, 0.045, 0.055], { c: grey, r: 0.012 })
    for (const s of [-1, 1]) {
      k.rod('plain', [s * 0.12, 0.06, -1.0], [s * 0.1, 0.36, -0.72], 0.018, grey)
      k.box('matte', [s * 0.28, 0.022, -1.0], [0.06, 0.03, 0.07], { c: '#131415', r: 0.01 })
    }
    k.box('plain', [0, 0.33, -0.5], [0.075, 0.13, 0.42], { c: dark, r: 0.02 })
    k.box('metal', [0, 0.335, 0.42], [0.05, 0.085, 1.5], { c: '#b9bdbf', rot: [0.012, 0, 0], r: 0.008 })
    k.box('metal', [0, 0.381, 0.42], [0.062, 0.006, 1.48], { c: '#e6e8e8', rot: [0.012, 0, 0], r: 0.002 })
    k.box('plain', [0, 0.33, 1.18], [0.07, 0.11, 0.05], { c: dark, r: 0.012 })
    k.box('plain', [0, 0.17, 1.08], [0.06, 0.32, 0.05], { c: grey, rot: [0.1, 0, 0], r: 0.012 })
    k.box('plain', [0, 0.035, 1.1], [0.36, 0.04, 0.05], { c: grey, r: 0.012 })
    // Seat on its rollers
    k.box('plain', [0, 0.42, 0.62], [0.11, 0.06, 0.2], { c: dark, r: 0.012 })
    k.box('matte', [0, 0.472, 0.62], [0.31, 0.042, 0.24], { c: '#17191b', r: 0.02 })
    for (const s of [-1, 1]) k.ball('matte', [s * 0.075, 0.482, 0.62], 0.1, '#191b1d', [0.8, 0.2, 1.05], 12, 6)
    // Footrests with straps
    for (const s of [-1, 1]) k.at([s * 0.135, 0.25, -0.2], [-0.85, 0, 0], () => {
      k.box('plain', [0, 0, 0], [0.125, 0.012, 0.32], { c: '#6d7275', r: 0.005 })
      k.box('plain', [0, 0.02, 0.15], [0.115, 0.05, 0.015], { c: '#6d7275' })
      k.pipe('matte', [[-0.062, 0, -0.03], [-0.045, 0.06, -0.03], [0, 0.075, -0.03], [0.045, 0.06, -0.03], [0.062, 0, -0.03]], 0.011, '#111314', 12, 5)
    })
    k.rod('metal', [-0.2, 0.2, -0.22], [0.2, 0.2, -0.22], 0.012, grey)
    // Handle, chain and the arm with the display
    k.pipe('matte', [[-0.25, 0.545, -0.36], [-0.12, 0.53, -0.38], [0.12, 0.53, -0.38], [0.25, 0.545, -0.36]], 0.016, '#141617', 14, 8)
    k.rod('metal', [0, 0.53, -0.38], [0, 0.5, -0.66], 0.005, '#b0a888', 0.005, 5)
    k.pipe('plain', [[0.03, 0.4, -0.64], [0.04, 0.7, -0.68], [0.03, 0.98, -0.6]], 0.016, grey, 12)
    k.at([0, 1.02, -0.56], [-0.3, 0, 0], () => {
      k.box('plain', [0, 0, 0], [0.2, 0.19, 0.045], { c: '#4b5053', r: 0.014 })
      k.card('papers', [0, 0.03, 0.0235], 0.13, 0.095, undefined, [0.005, 0.005, 0.245, 0.245])
      for (const i of [-1, 0, 1]) k.box('matte', [i * 0.045, -0.055, 0.024], [0.032, 0.016, 0.006], { c: '#c8c9c4' })
    })
    k.shade(0, -0.86, 0.9, 0.7, 0.012)
    k.shade(0, 0.3, 0.5, 1.9, 0.012)
  })
}

// ---- Desk ---------------------------------------------------------------

function desk(k: Kit) {
  // A sheet of varnished ply on a steel frame
  k.box('ply', [5.32, 0.752, -2.5], [1.0, 0.034, 2.1], { c: '#eed3a6', grain: 2, r: 0.004 })
  k.box('matte', [5.32, 0.752, -2.5], [1.002, 0.016, 2.102], { c: '#8a6a48', r: 0.001 })
  for (const z of [-3.42, -1.58]) {
    for (const x of [4.92, 5.74]) k.box('plain', [x, 0.37, z], [0.045, 0.74, 0.045], { c: BLACK })
    k.box('plain', [5.33, 0.71, z], [0.86, 0.045, 0.045], { c: BLACK })
    k.box('plain', [5.33, 0.05, z], [0.86, 0.04, 0.045], { c: BLACK })
  }
  k.box('plain', [5.74, 0.42, -2.5], [0.03, 0.05, 1.84], { c: BLACK })
  // Drawer unit
  k.box('plain', [5.38, 0.39, -3.12], [0.62, 0.56, 0.42], { c: '#8f9695', r: 0.008 })
  for (let i = 0; i < 3; i++) {
    k.box('plain', [5.064, 0.21 + i * 0.18, -3.12], [0.016, 0.168, 0.4], { c: '#a3aaa8', r: 0.005 })
    k.box('metal', [5.05, 0.25 + i * 0.18, -3.12], [0.014, 0.012, 0.13], { c: '#3c4144' })
  }
  // Monitor, facing into the room
  k.at([SCREEN.x, SCREEN.y, SCREEN.z], [0, -Math.PI / 2, 0], () => {
    const { w, h } = SCREEN
    k.box('plain', [0, 0, -0.022], [w + 0.022, h + 0.022, 0.03], { c: '#141618', r: 0.008 })
    for (const s of [-1, 1]) { k.box('plain', [s * (w / 2 + 0.006), 0, 0.001], [0.01, h + 0.02, 0.008], { c: '#0e1011', r: 0.003 }); k.box('plain', [0, s * (h / 2 + 0.006), 0.001], [w + 0.02, 0.01, 0.008], { c: '#0e1011', r: 0.003 }) }
    k.box('plain', [0, 0, -0.05], [w * 0.55, h * 0.6, 0.03], { c: '#1b1e20', r: 0.012 })
    k.box('metal', [0, -0.21, -0.075], [0.055, 0.4, 0.018], { c: '#b5b9bb', r: 0.006 })
    k.box('metal', [0, -0.396, -0.03], [0.27, 0.01, 0.2], { c: '#b5b9bb', r: 0.004 })
  })
  k.pipe('matte', [[5.5, 1.05, -2.5], [5.62, 0.86, -2.42], [5.8, 0.775, -2.25], [5.83, 0.5, -2.2], [5.8, 0.1, -1.9], [5.82, 0.35, -1.4]], 0.004, '#141617', 24, 5)
  // Keyboard: a slab with rows of keys. It is laid out along z, with its far edge towards the screen.
  k.at([4.99, 0.77, -2.5], [0, -Math.PI / 2, -0.02], () => {
    k.box('plain', [0, 0.008, 0], [0.44, 0.014, 0.135], { c: '#26292b', r: 0.004 })
    for (let r = 0; r < 5; r++) for (let i = 0; i < 15; i++) {
      if (r === 4 && i > 3 && i < 9) continue
      k.box('matte', [-0.203 + i * 0.029, 0.018, -0.05 + r * 0.025], [0.0255, 0.008, 0.0215], { c: i === 14 && !r ? '#8f3a2c' : '#3a3e41', r: 0.0025 })
    }
    k.box('matte', [-0.015, 0.018, 0.05], [0.142, 0.008, 0.0215], { c: '#3a3e41', r: 0.0025 })
  })
  k.box('matte', [5.02, 0.771, -2.07], [0.2, 0.003, 0.24], { c: '#1d3b30', r: 0.001 })
  k.ball('plain', [5.02, 0.777, -2.08], 0.055, '#1d2022', [1, 0.5, 0.6], 16, 10)
  // Mug, notebook and pencil, papers, books
  k.lathe('plain', [5.22, 0.769, -1.86], [[0, 0.002], [0.036, 0.002], [0.04, 0.012], [0.041, 0.095], [0.038, 0.096], [0.036, 0.012], [0, 0.01]], club.green)
  k.lathe('gloss', [5.22, 0.845, -1.86], [[0, 0], [0.037, 0]], '#1d0f08')
  k.pipe('plain', [[5.19, 0.845, -1.835], [5.172, 0.85, -1.817], [5.166, 0.82, -1.811], [5.172, 0.79, -1.817], [5.19, 0.787, -1.835]], 0.0055, club.green, 14)
  k.box('matte', [5.08, 0.778, -2.98], [0.15, 0.016, 0.21], { c: '#20282c', rot: [0, 0.2, 0], r: 0.003 })
  k.rod('plain', [5.05, 0.79, -3.06], [5.1, 0.79, -2.9], 0.0035, '#d29a2a', 0.0035, 6)
  for (let i = 0; i < 3; i++) k.box('matte', [5.3 + i * 0.012, 0.7712 + i * 0.001, -2.98], [0.297, 0.0008, 0.21], { c: '#e9e7de', rot: [0, 0.12 * i - 0.1, 0], r: 0.0002 })
  ;[['#8c2f28', 0.03, 0.24], ['#22506b', 0.022, 0.26], ['#d5c79a', 0.035, 0.22], ['#2f5d41', 0.026, 0.25], ['#30333a', 0.03, 0.235]].reduce((z, [c, t, h], i) => {
    k.box('matte', [5.72, 0.769 + (h as number) / 2, z], [0.17, h as number, (t as number) - 0.002], { c: c as string, rot: i === 4 ? [0.16, 0, 0] : undefined, r: 0.003 })
    return z + (t as number)
  }, -3.3)
  k.prop('desk_lamp_arm_01', [5.55, 0.769, -1.72], [0, Math.PI * 0.85, 0], 0.72)
  // A shelf above with the cup from the club regatta
  k.box('ply', [5.72, 1.92, -2.5], [0.24, 0.028, 1.9], { c: '#e2c89f', grain: 2 })
  for (const z of [-3.2, -1.8]) k.box('metal', [5.74, 1.84, z], [0.2, 0.14, 0.004], { c: '#4d5558' })
  k.lathe('metal', [5.7, 1.934, -3.1], [[0, 0], [0.05, 0], [0.05, 0.03], [0.018, 0.045], [0.014, 0.08], [0.045, 0.11], [0.062, 0.16], [0.066, 0.21], [0.06, 0.21], [0.05, 0.14], [0, 0.1]], '#c79b45')
  for (const s of [-1, 1]) k.pipe('metal', [[5.7, 2.12, -3.1 + s * 0.062], [5.7, 2.12, -3.1 + s * 0.1], [5.7, 2.06, -3.1 + s * 0.09], [5.7, 2.05, -3.1 + s * 0.05]], 0.005, '#c79b45', 12)
  k.box('matte', [5.72, 2.03, -2.05], [0.18, 0.19, 0.3], { c: '#a88a62', r: 0.004 })
  for (let i = 0; i < 5; i++) k.box('matte', [5.7, 2.05, -2.8 + i * 0.062], [0.2, 0.23, 0.055], { c: ['#1f5236', '#27343c', '#27343c', '#7a2a24', '#27343c'][i], r: 0.004 })
  k.prop('wall_clock', [5.835, 2.2, -1.25], [0, -Math.PI / 2, 0])
  k.shade(5.35, -2.5, 1.5, 2.6)
}

/** Office chair, turned a little as if someone just got up. */
function chair(k: Kit) {
  k.at([4.3, 0.02, -2.5], [0, Math.PI / 2 - 0.35, 0], () => {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3, x = Math.sin(a) * 0.29, z = Math.cos(a) * 0.29
      k.rod('plain', [0, 0.12, 0], [x, 0.075, z], 0.026, '#202325', 0.016)
      for (const s of [-1, 1]) k.lathe('plain', [x + Math.cos(a) * s * 0.016, 0.028, z - Math.sin(a) * s * 0.016], [[0, -0.011], [0.024, -0.011], [0.028, -0.005], [0.028, 0.005], [0.024, 0.011], [0, 0.011]], '#141617', [Math.PI / 2, 0, a + Math.PI / 2], 12)
    }
    k.rod('plain', [0, 0.1, 0], [0, 0.26, 0], 0.03, '#202325')
    k.rod('metal', [0, 0.24, 0], [0, 0.42, 0], 0.015, ALU)
    k.box('plain', [0, 0.425, 0], [0.2, 0.03, 0.24], { c: '#202325', r: 0.01 })
    const cloth = '#2c3438'
    k.box('matte', [0, 0.475, 0.01], [0.47, 0.075, 0.45], { c: cloth, r: 0.034 })
    k.box('matte', [0, 0.505, 0.02], [0.4, 0.04, 0.38], { c: '#303a3e', r: 0.018 })
    k.pipe('plain', [[0, 0.42, -0.1], [0, 0.42, -0.24], [0, 0.5, -0.27], [0, 0.72, -0.255]], 0.017, '#202325', 16)
    for (const [x, turn] of [[-0.135, 0.22], [0, 0], [0.135, -0.22]]) k.box('matte', [x, 0.75, -0.215 + Math.abs(x) * 0.13], [0.16, 0.38, 0.055], { c: cloth, rot: [0.1, turn, 0], r: 0.026 })
    k.shade(0, 0, 0.95, 0.95, 0.013)
  })
}

// ---- Along the walls by the door ----------------------------------------

function wallThings(k: Kit) {
  // Notice board
  k.at([5.835, 1.72, -0.55], [0, -Math.PI / 2, 0], () => {
    k.card('papers', [0, 0, 0.012], 1.0, 0.75, undefined, [0, 0.25, 1, 1])
    for (const s of [-1, 1]) { k.box('ply', [s * 0.515, 0, 0.012], [0.032, 0.812, 0.026], { c: '#d8b98c' }); k.box('ply', [0, s * 0.39, 0.012], [1.03, 0.032, 0.026], { c: '#d8b98c' }) }
  })
  // Life jackets on a rail
  k.box('ply', [5.82, 1.98, 2.35], [0.028, 0.12, 1.9], { c: '#e6cfae' })
  for (let i = 0; i < 5; i++) {
    const z = 1.6 + i * 0.37
    k.rod('metal', [5.83, 1.98, z], [5.7, 2.01, z], 0.006, STEEL)
    k.prop('life_jacket', [5.69 - (i % 2) * 0.03, 1.08 + rnd(-0.02, 0.02), z], [rnd(-0.03, 0.03), -Math.PI / 2 + rnd(-0.2, 0.2), 0], [0.62, 0.9, 1])
  }
  // Foot pumps, boots, boat slings and a pile of straps on the floor below
  k.prop('tire_pump', [5.6, 0.02, 1.62], [0, -1.3, 0])
  k.prop('tire_pump', [5.62, 0.02, 1.98], [0, -1.8, 0])
  k.prop('rubber_boots', [5.6, 0.02, 2.45], [0, -1.5, 0])
  k.prop('plastic_crate_01', [5.6, 0.02, 2.95], [0, 0.08, 0], 1.25)
  k.prop('plastic_crate_01', [5.6, 0.345, 2.94], [0, -0.06, 0], 1.25)
  k.shade(5.55, 2.2, 0.9, 2.2)
  slings(k, [4.05, 0.02, 3.45], 0.15)
  slings(k, [4.5, 0.02, 3.5], -0.1)
  // Fire extinguisher and light switch by the doorway
  k.at([3.0, 0.75, 3.78], [0, Math.PI, 0], () => {
    k.lathe('plain', [0, 0, 0], [[0, 0], [0.075, 0], [0.08, 0.015], [0.08, 0.4], [0.06, 0.46], [0.025, 0.49], [0.025, 0.52], [0, 0.52]], '#a81713')
    k.box('metal', [0, 0.55, 0.02], [0.03, 0.03, 0.12], { c: '#25282a' })
    k.pipe('matte', [[0.02, 0.52, 0.03], [0.1, 0.5, 0.05], [0.11, 0.3, 0.05], [0.09, 0.12, 0.05]], 0.011, '#111314', 14)
    k.card('papers', [0, 0.25, 0.082], 0.1, 0.13, undefined, [0.252, 0.002, 0.498, 0.248])
  })
  k.box('plain', [2.86, 1.35, 3.83], [0.08, 0.08, 0.035], { c: '#dedcd2', r: 0.008 })
  k.rod('matte', [2.86, 1.39, 3.84], [2.86, 3.9, 3.84], 0.009, '#dedcd2')
  // Ladder and broom lean by the racks, and spare timber stands in the corner
  k.prop('plastic_broom', [3.42, 0.02, 3.62], [-0.16, 0.2, 0], 1.1)
  for (let i = 0; i < 4; i++) k.rod('ply', [-3.35 + i * 0.06, 0.02, 3.35 + i * 0.05], [-3.1 + i * 0.05, 3.1 - i * 0.3, 3.8], 0.028, PINE[i])
  // Mats: under the machines, by the desk and along the racks
  for (const [x, z, w, d] of [[4.15, -8.35, 2.3, 2.7], [-2.95, -8, 0.9, 3], [-2.93, -4.6, 0.9, 3], [-2.97, -1.2, 0.9, 3]]) {
    k.box('matte', [x, 0.028, z], [w, 0.012, d], { c: '#17191a', r: 0.004, rot: [0, rnd(-0.015, 0.015), 0] })
    for (let i = 0; i < w / 0.075 - 1; i++) k.box('matte', [x - w / 2 + 0.07 + i * 0.075, 0.035, z], [0.03, 0.006, d - 0.06], { c: '#202223', r: 0.002 })
  }
}

/** Folding slings that hold a boat at waist height, folded and leaning. */
function slings(k: Kit, pos: V3, turn: number) {
  k.at(pos, [0.12, turn, 0], () => {
    for (const s of [-1, 1]) {
      k.rod('metal', [-0.2 * s, 0, 0.02 * s], [0.16 * s, 0.98, 0.02 * s], 0.014, ALU)
      k.rod('metal', [-0.2 * s, 0.01, -0.12], [-0.2 * s, 0.01, 0.12], 0.014, ALU)
    }
    k.pipe('matte', [[-0.16, 0.97, 0], [-0.08, 0.72, 0.03], [0.08, 0.72, 0.03], [0.16, 0.97, 0]], 0.018, '#1d4f8c', 14, 5)
  })
}

export function Interior() {
  const screen = useMemo(screenTexture, [])
  const kit = useMemo(() => {
    const k = new Kit()
    ;[frame, roof, buoys, racks, backWall, workbench, desk, chair, wallThings].forEach((f) => f(k))
    erg(k, 4.72, -8.3, Math.PI - 0.03)
    erg(k, 3.6, -8.4, Math.PI + 0.04)
    return k
  }, [])
  return (
    <group>
      <Merged kit={kit} mats={indoor()} />
      <mesh position={[SCREEN.x, SCREEN.y, SCREEN.z]} rotation-y={-Math.PI / 2}><planeGeometry args={[SCREEN.w, SCREEN.h]} /><meshBasicMaterial map={screen} toneMapped={false} /></mesh>
    </group>
  )
}
