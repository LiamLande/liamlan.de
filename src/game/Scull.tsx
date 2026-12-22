import { useMemo, type Ref } from 'react'
import {
  BoxGeometry, BufferGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { club } from '../site'
import { bone, carbonTexture, curve, dye, loft, melt, mix, paint, realUV, smooth } from './shapes'

type P = [number, number, number]

// ---- Measurements, in metres. y = 0 is the waterline, the bow points towards +z ----

const HALF = 4.1
/** The open cockpit, from the footwell to the splashboard. */
const COCKPIT = { stern: -0.92, bow: 0.92 }
/** Where the gate (oar pivot) sits. */
export const GATE = { x: 0.8, y: 0.345, z: -0.08 }
export const SEAT_Y = 0.19
/** Heel of the shoes, and how steep the footplate is. */
export const HEEL = { x: 0.074, y: 0.055, z: GATE.z - 0.28, tilt: 0.73 }
const FLOOR = 0.045
const BENCH = 0.128

const shape = (z: number) => {
  const t = Math.min(1, Math.abs(z) / HALF)
  const full = Math.pow(1 - t ** 2.1, 0.92)
  return { b: 0.009 + 0.143 * full, top: 0.17 - 0.055 * t ** 1.4, keel: 0.02 + 0.105 * Math.pow(1 - t ** 3.4, 0.8) - 0.045 * t ** 8 }
}
/** Point on the outer skin: v runs 0..1 from the keel to the gunwale. */
const skin = (z: number, v: number): [number, number] => {
  const { b, top, keel } = shape(z), a = v * Math.PI / 2
  return [b * Math.pow(Math.sin(a), 0.86), -keel + (top + keel) * Math.pow(1 - Math.cos(a), 0.92)]
}
/** Half the inside width at height y. */
const inside = (z: number, y: number) => {
  let lo = 0, hi = 1
  for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (skin(z, m)[1] < y) lo = m; else hi = m }
  return Math.max(0.004, skin(z, lo)[0] - 0.008)
}

/** The painted shell, split at texture v = 0.7 into hull below and deck above. */
function shell(open: boolean) {
  const N = open ? 72 : 44, H = open ? 14 : 9
  const stations = Array.from({ length: N + 1 }, (_, i) => { const t = (i / N) * 2 - 1; return Math.sign(t) * (1 - Math.pow(1 - Math.abs(t), 1.25)) * HALF })
  const uvs = (g: BufferGeometry, rows: number[], zs: number[]) => {
    const uv = g.attributes.uv
    zs.forEach((z, i) => rows.forEach((v, j) => uv.setXY(i * rows.length + j, z / 2, v)))
    return g
  }
  const v: number[] = [], line: ((z: number) => P)[] = []
  for (let j = 0; j <= H * 2; j++) {
    const k = Math.abs(j - H) / H, s = Math.sign(j - H)
    v.push(k * 0.7)
    line.push((z) => { const [x, y] = skin(z, k); return [s * x, y, z] })
  }
  const parts = [uvs(loft(stations.map((z) => line.map((f) => f(z))), { closed: false, flip: true }), v, stations)]
  // Deck: a rounded gunwale, a bevel, then a gently crowned panel.
  const across: [number, number, number][] = [[1, 0, 0.7], [0.985, 0.005, 0.715], [0.95, 0.008, 0.74], [0.8, 0.015, 0.84], [0.76, 0.0165, 0.86], [0.4, 0.02, 0.93], [0, 0.0215, 1]]
  const full = [...across, ...across.slice(0, -1).reverse().map(([x, y, w]) => [-x, y, w] as [number, number, number])]
  const deck = (zs: number[]) => {
    const rings = zs.map((z) => { const { b, top } = shape(z), k = Math.min(1, b / 0.06); return full.map(([x, y]) => [x * b, top + y * k, z] as P) })
    return uvs(loft(rings, { closed: false, flip: true }), full.map((q) => q[2]), zs)
  }
  if (!open) parts.push(deck(stations))
  else {
    parts.push(deck([...stations.filter((z) => z < COCKPIT.stern - 0.02), COCKPIT.stern]))
    parts.push(deck([COCKPIT.bow, ...stations.filter((z) => z > COCKPIT.bow + 0.02)]))
  }
  return mergeGeometries(parts)
}

/** A closed racing hull, 8.2 m long and 28 cm wide on the water. */
export const hullGeometry = () => shell(false)

/** White gelcoat with a stripe under the gunwale and one along the edge of the deck. */
const stripes = () => paint(16, 1024, (c) => {
  const band = (a: number, b: number, color: string) => { c.fillStyle = color; c.fillRect(0, (1 - b) * 1024, 16, (b - a) * 1024) }
  band(0, 1, '#ffffff')
  band(0, 0.41, '#eeece2') // lake film below the waterline
  band(0.613, 0.641, '#1d5fa3')
  band(0.835, 0.872, '#1d5fa3')
  band(0.698, 0.704, '#c3c4c0') // the seam where the deck is bonded to the hull
})

let kit: ReturnType<typeof makeKit> | null = null
/** Materials shared by every boat and oar. */
const makeKit = () => ({
  stripes: stripes(),
  carbon: new MeshStandardMaterial({ map: carbonTexture(), roughness: 0.38, color: '#ffffff', side: DoubleSide }),
  metal: new MeshStandardMaterial({ color: '#a7acae', metalness: 0.9, roughness: 0.42 }),
  parts: new MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }),
})
const getKit = () => (kit ??= makeKit())
const WEAVE = 0.032

const place = (g: BufferGeometry, p: P, rx = 0, ry = 0, rz = 0) => g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(...p)
const block = (w: number, h: number, d: number, r = 0.003) => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.1, h / 2.1, d / 2.1))

/** A bar with an oval section, swept through points. `flat` is its half width in the level plane, `thick` its half height. */
function bar(points: P[], flat: number[], thick: number[], sides = 14) {
  const at = points.map((p) => new Vector3(...p)), up = new Vector3(0, 1, 0), t = new Vector3(), s = new Vector3(), u = new Vector3()
  return loft(at.map((p, i) => {
    const a = at[Math.max(0, i - 1)], b = at[Math.min(at.length - 1, i + 1)]
    t.subVectors(b, a).normalize()
    s.crossVectors(up, t)
    if (s.lengthSq() < 0.01) s.set(1, 0, 0)
    s.normalize()
    u.crossVectors(t, s)
    return Array.from({ length: sides }, (_, j) => {
      const q = (j / sides) * Math.PI * 2, x = Math.cos(q) * flat[i], y = Math.sin(q) * thick[i]
      return [p.x + s.x * x + u.x * y, p.y + s.y * x + u.y * y, p.z + s.z * x + u.z * y] as P
    })
  }), { caps: true, flip: true })
}

const both = (f: (s: number) => BufferGeometry[]) => [1, -1].flatMap(f)
const flat = (gs: BufferGeometry[]) => gs.map((g) => { const f = g.index ? g.toNonIndexed() : g; f.deleteAttribute('uv'); return f })

/** Everything black: inner skin, seat deck, saxboards, splashboard and footplate. */
function carbonParts() {
  const zs = Array.from({ length: 25 }, (_, i) => mix(COCKPIT.stern, COCKPIT.bow, i / 24))
  const step = GATE.z - 0.1 // the seat deck stops here and the footwell begins
  const wall = (s: number, zs2: number[], low: number) => loft(zs2.map((z) => {
    const { top } = shape(z)
    return [1, 0.75, 0.5, 0.25, 0].map((k) => { const y = mix(low, top + 0.004, k); return [s * inside(z, y), y, z] as P })
  }), { closed: false })
  const floor = (zs2: number[], y: number, crown: number) => loft(zs2.map((z) => [-1, -0.5, 0, 0.5, 1].map((k) => [k * inside(z, y), y + crown * (1 - k * k), z] as P)), { closed: false })
  const well = [...zs.filter((z) => z < step - 0.02), step], bench = [step, ...zs.filter((z) => z > step + 0.02)]
  const across = (z: number, lo: number, hi: number) => loft([lo, hi].map((y) => [-1, 0, 1].map((k) => [k * inside(z, y), y, z] as P)), { closed: false })
  const rim = (s: number) => bar(zs.map((z, i) => {
    const e = Math.min(1, i / 3, (24 - i) / 2)
    return [s * (shape(z).b - 0.001), shape(z).top + 0.012 * e + 0.004, z] as P
  }), zs.map(() => 0.0065), zs.map((_, i) => 0.012 + 0.018 * Math.min(1, i / 3, (24 - i) / 2)), 10)
  const crest = shape(COCKPIT.bow)
  const splash = (s: number) => bar([0, 0.25, 0.5, 0.75, 1].map((k) => [s * mix(crest.b + 0.004, 0.002, k), crest.top + mix(0.012, 0.034, k), COCKPIT.bow - 0.03 + 0.2 * k ** 0.8] as P), [0.005, 0.005, 0.005, 0.005, 0.005], [0.014, 0.024, 0.03, 0.034, 0.036], 10)
  const plate = block(0.225, 0.007, 0.3).translate(0, -0.006, 0.155)
  place(plate, [0, HEEL.y, HEEL.z], -HEEL.tilt, Math.PI)
  const parts = [
    ...both((s) => [wall(s, well, FLOOR), wall(s, bench, BENCH), rim(s), splash(s)]),
    floor(well, FLOOR, 0), floor(bench, BENCH, 0.004),
    across(step, FLOOR, BENCH + 0.004), across(COCKPIT.stern, FLOOR, shape(COCKPIT.stern).top + 0.018), across(COCKPIT.bow, BENCH, crest.top + 0.018),
    bar([-1, 1].map((k) => [k * (shape(COCKPIT.stern).b), shape(COCKPIT.stern).top + 0.016, COCKPIT.stern + 0.004] as P), [0.006, 0.006], [0.012, 0.012], 10),
    plate,
  ]
  return mergeGeometries(parts.map((g) => realUV(g, WEAVE)))
}

const WING_Z = GATE.z - 0.585, PIN_Z = GATE.z + 0.034

/** Wing rigger with backstays and pins, tracks, stretcher bar and bolts. */
function metalParts() {
  const y = 0.246
  const wing = bar([
    [-GATE.x, 0.29, PIN_Z - 0.004], [-0.5, 0.272, mix(WING_Z, PIN_Z, 0.5)], [-0.2, y + 0.005, WING_Z + 0.065], [-0.165, y + 0.001, WING_Z + 0.02], [-0.12, y, WING_Z], [0, y, WING_Z],
    [0.12, y, WING_Z], [0.165, y + 0.001, WING_Z + 0.02], [0.2, y + 0.005, WING_Z + 0.065], [0.5, 0.272, mix(WING_Z, PIN_Z, 0.5)], [GATE.x, 0.29, PIN_Z - 0.004],
  ], [0.024, 0.036, 0.044, 0.047, 0.045, 0.045, 0.045, 0.047, 0.044, 0.036, 0.024], [0.007, 0.0085, 0.0095, 0.0095, 0.0095, 0.0095, 0.0095, 0.0095, 0.0095, 0.0085, 0.007], 18)
  const tube = (a: P, b: P, r: number) => bar([a, b], [r, r], [r, r], 10)
  return mergeGeometries(flat([
    wing,
    ...both((s) => {
      const end: P = [s * 0.156, 0.218, GATE.z + 0.72], top: P = [s * GATE.x, 0.425, PIN_Z]
      const at = (k: number, lift = 0): P => [mix(top[0], end[0], k), mix(top[1], end[1], k) + lift, mix(top[2], end[2], k)]
      const pinTop: P[] = [[s * GATE.x, 0.418, PIN_Z], at(0.012, 0.008), at(0.05, 0.008), at(0.12, 0.002), at(0.2)]
      return [
        place(new CylinderGeometry(0.0065, 0.0065, 0.16, 12), [s * GATE.x, 0.352, PIN_Z]),
        place(new CylinderGeometry(0.0125, 0.0125, 0.01, 6), [s * GATE.x, 0.432, PIN_Z]),
        place(new CylinderGeometry(0.016, 0.016, 0.006, 16), [s * GATE.x, 0.3, PIN_Z]),
        bar(pinTop, pinTop.map(() => 0.0065), pinTop.map(() => 0.0065), 10),
        tube(at(0.2), at(1), 0.0085),
        place(block(0.03, 0.008, 0.05), [s * 0.152, 0.206, GATE.z + 0.73]),
        // Bracket that bolts the wing to the gunwale
        place(block(0.036, 0.034, 0.1), [s * 0.142, 0.222, WING_Z + 0.005]),
        ...[-0.03, 0.03].map((d) => place(new CylinderGeometry(0.006, 0.006, 0.006, 6), [s * 0.142, y + 0.0105, WING_Z + d * 0.7 + 0.004])),
        // Track: a channel with two lips
        place(block(0.03, 0.003, 0.82), [s * 0.075, BENCH + 0.006, 0.36]),
        ...[-0.013, 0.013].map((d) => place(block(0.003, 0.014, 0.82, 0.001), [s * 0.075 + d, BENCH + 0.012, 0.36])),
        // Ratchet strip that the stretcher hooks into
        place(block(0.006, 0.014, 0.34, 0.001), [s * (inside(HEEL.z, 0.14) - 0.004), 0.142, HEEL.z - 0.1]),
      ]
    }),
    tube([-0.128, 0.142, HEEL.z - 0.115], [0.128, 0.142, HEEL.z - 0.115], 0.007),
  ]))
}

/** Coloured odds and ends, in one mesh. */
function plasticParts() {
  const heel = (s: number) => {
    const cup = new CylinderGeometry(0.05, 0.05, 0.045, 14, 1, true, Math.PI * 0.6, Math.PI * 0.8).scale(0.92, 1, 1)
    return place(cup.translate(0, 0.02, 0.046), [s * HEEL.x, HEEL.y, HEEL.z], -HEEL.tilt, Math.PI)
  }
  return mergeGeometries([
    ...both((s) => [
      dye(heel(s), '#17191a'),
      dye(place(block(0.022, 0.012, 0.022), [s * GATE.x, 0.304, PIN_Z]), '#e8e8e4'),
      ...[0, 1, 2].map((i) => dye(place(new CylinderGeometry(0.0095, 0.0095, 0.005, 10), [s * mix(GATE.x, 0.156, 0.1 + i * 0.022), mix(0.425, 0.218, 0.1 + i * 0.022) + 0.003, mix(PIN_Z, GATE.z + 0.72, 0.1 + i * 0.022)], Math.PI / 2, s * 0.72), '#141516')),
    ]),
    // Stroke meter clipped to the middle of the wing
    dye(place(block(0.03, 0.03, 0.03), [0, 0.262, WING_Z]), '#17191a'),
    dye(place(block(0.106, 0.07, 0.024, 0.009), [0, 0.302, WING_Z + 0.002], -0.55), '#1c3f73'),
    dye(place(new SphereGeometry(0.024, 18, 14), [0, 0.118, HALF - 0.004]), '#f2f0ea'),
  ].map((g) => { g.deleteAttribute('uv'); return g }))
}

const finGeometry = () => {
  const row = (y: number, a: number, b: number): P[] => [[0, y, a], [0.003, y, mix(a, b, 0.35)], [0, y, b], [-0.003, y, mix(a, b, 0.35)]]
  return realUV(loft([row(-0.1, -2.42, -2.62), row(-0.17, -2.5, -2.66), row(-0.235, -2.57, -2.68)], { caps: true, flip: true }), WEAVE)
}

/** Sliding seat: a carbon top with two hollows, on four wheels. Its origin is on the seat deck under the hips. */
function seatParts() {
  const W = 0.148, D = 0.112, n = 28, m = 20, h = SEAT_Y - BENCH
  const top = (x: number, z: number): P => {
    const bowl = (s: number) => Math.exp(-(((x - s * 0.066) / 0.05) ** 2) - ((z + 0.005) / 0.066) ** 2)
    const hole = (s: number) => smooth((0.017 - Math.hypot(x - s * 0.062, z)) / 0.004)
    return [x, h - 0.018 * (bowl(1) + bowl(-1)) - 0.012 * (hole(1) + hole(-1)) - 0.012 * (Math.abs(x) / W) ** 6, z]
  }
  const rows: P[][] = Array.from({ length: m + 1 }, (_, i) => {
    const v = (i / m) * 2 - 1
    return Array.from({ length: n + 1 }, (_, j) => {
      const u = (j / n) * 2 - 1, r = Math.sqrt(1 - 0.32 * v * v), notch = v > 0 ? 0.03 * Math.exp(-((u / 0.16) ** 2)) * v : 0
      return top(u * W * r, v * D * Math.sqrt(1 - 0.3 * u * u) - notch)
    })
  })
  const sheet = loft(rows, { closed: false })
  const edge = [...rows[0], ...rows.slice(1).map((r) => r[n]), ...[...rows[m]].reverse().slice(1), ...rows.slice(1, -1).map((r) => r[0]).reverse()]
  const skirt = loft([edge, edge.map(([x, y, z]) => [x * 0.97, y - 0.013, z * 0.97] as P)], { flip: true })
  const carbon = mergeGeometries([sheet, skirt].map((g) => realUV(g, WEAVE)))
  const parts = mergeGeometries([
    ...both((s) => [
      dye(place(block(0.012, 0.012, 0.2), [s * 0.075, 0.03, 0]), '#9ea3a4'),
      ...[-0.08, 0.08].map((z) => dye(place(new CylinderGeometry(0.0145, 0.0145, 0.009, 16), [s * 0.075, 0.0235, z], 0, 0, Math.PI / 2), '#e4e2da')),
    ]),
    ...[-0.08, 0.08].map((z) => dye(place(new CylinderGeometry(0.004, 0.004, 0.16, 8), [0, 0.0235, z], 0, 0, Math.PI / 2), '#9ea3a4')),
  ].map((g) => { g.deleteAttribute('uv'); return g }))
  return { carbon, parts }
}

// ---- Shoes ---------------------------------------------------------------

/** z from the heel, half width, height of the upper. */
const LAST = [[0, 0.026, 0.05], [0.012, 0.034, 0.074], [0.045, 0.037, 0.088], [0.085, 0.037, 0.092], [0.115, 0.039, 0.086], [0.15, 0.043, 0.072], [0.2, 0.05, 0.056], [0.245, 0.051, 0.046], [0.285, 0.042, 0.038], [0.305, 0.028, 0.03], [0.314, 0.012, 0.02]]

/** One rowing shoe: heel at the origin, toe along +z, standing on y = 0. The ankle is at ANKLE. */
export const ANKLE = { y: 0.09, z: 0.068 }
export function shoeGeometry(s: number) {
  const skew = (z: number) => -s * 0.02 * smooth((z - 0.12) / 0.2) // the toe box leans towards the big toe
  const band = (z0: number, z1: number, grow: number, from = 0, to = Math.PI * 2, n = 9) => loft(Array.from({ length: n }, (_, i) => {
    const z = mix(z0, z1, i / (n - 1)), rx = curve(LAST, z, 1) + grow, h = curve(LAST, z, 2) + grow
    return Array.from({ length: 25 }, (_, j) => {
      const a = mix(from, to, j / 24), c = Math.cos(a), q = Math.sin(a)
      return [skew(z) + Math.sign(c) * Math.pow(Math.abs(c), 0.8) * rx, q > 0 ? 0.018 + q * (h - 0.018) : 0.018 + q * 0.012, z] as P
    })
  }), { closed: false, flip: true })
  const sole = loft([-0.0, 0.004, 0.018, 0.021].map((y, k) => Array.from({ length: 40 }, (_, j) => {
    const a = (j / 40) * Math.PI * 2, z = 0.157 - Math.cos(a) * (0.159 + (k === 1 || k === 2 ? 0.003 : 0)), w = Math.sin(a) >= 0 ? 1 : -1
    const zz = Math.min(0.314, Math.max(0, z))
    return [skew(zz) + w * Math.pow(Math.abs(Math.sin(a)), 0.55) * (curve(LAST, zz, 1) + (k === 1 || k === 2 ? 0.004 : 0)), y, z] as P
  })), { caps: true })
  const collar = new TorusGeometry(0.036, 0.0085, 8, 24).rotateX(Math.PI / 2).scale(0.98, 0.9, 1.22).rotateX(-0.22).translate(0, 0.093, 0.058)
  const strap = (z0: number, z1: number) => band(z0, z1, 0.004, 0.12, Math.PI - 0.12, 4)
  return mergeGeometries([
    dye(band(0, 0.314, 0, 0, Math.PI * 2, 22), '#2c3236'),
    dye(sole, '#d9d8d0'),
    dye(collar, '#26292b'),
    dye(strap(0.118, 0.145), '#c9ccc9'),
    dye(strap(0.168, 0.193), '#c9ccc9'),
  ].map((g) => { g.deleteAttribute('uv'); return g }))
}

/** Puts something made in shoe space onto the footplate. `lift` raises the heel, hinged at the ball of the foot. */
export function onPlate(lift: number, ankle: Vector3) {
  const a = HEEL.tilt - lift, ball = 0.22
  const y = HEEL.y + ball * (Math.sin(HEEL.tilt) - Math.sin(a)), z = HEEL.z - ball * (Math.cos(HEEL.tilt) - Math.cos(a))
  ankle.set(0, y + ANKLE.z * Math.sin(a) + ANKLE.y * Math.cos(a), -(z - ANKLE.z * Math.cos(a) + ANKLE.y * Math.sin(a)))
  return { y, z, angle: a }
}

let full: { shell: BufferGeometry; carbon: BufferGeometry; metal: BufferGeometry; parts: BufferGeometry; seat: ReturnType<typeof seatParts>; shoes: BufferGeometry[]; fin: BufferGeometry } | null = null
let plain: BufferGeometry | null = null

/**
 * The boat. Without a rig it is a closed shell for the racks. `seat` is moved by whoever sits in it;
 * a boat without a rower gets its own empty shoes.
 */
export function Hull({ color, rigged = true, seat, screen }: { color: string; rigged?: boolean; seat?: Ref<Group>; screen?: MeshStandardMaterial }) {
  const k = getKit()
  const paintwork = useMemo(() => new MeshStandardMaterial({ color, map: k.stripes, roughness: 0.2, envMapIntensity: 0.9 }), [color, k])
  const g = useMemo(() => {
    if (!rigged) return null
    return (full ??= { shell: shell(true), carbon: carbonParts(), metal: metalParts(), parts: plasticParts(), seat: seatParts(), shoes: [shoeGeometry(1), shoeGeometry(-1)], fin: finGeometry() })
  }, [rigged])
  if (!g) return <mesh geometry={plain ??= hullGeometry()} material={paintwork} castShadow receiveShadow />
  return (
    <group>
      <mesh geometry={g.shell} material={paintwork} castShadow receiveShadow />
      <mesh geometry={g.carbon} material={k.carbon} castShadow receiveShadow />
      <mesh geometry={g.fin} material={k.carbon} />
      <mesh geometry={g.metal} material={k.metal} castShadow receiveShadow />
      <mesh geometry={g.parts} material={k.parts} castShadow receiveShadow />
      <group ref={seat} position={[0, BENCH + 0.006, 0.4]}>
        <mesh geometry={g.seat.carbon} material={k.carbon} castShadow receiveShadow />
        <mesh geometry={g.seat.parts} material={k.parts} castShadow />
      </group>
      {screen && <mesh material={screen} position={[0, 0.3085, WING_Z + 0.013]} rotation-x={-0.55}><planeGeometry args={[0.088, 0.052]} /></mesh>}
      {!seat && [1, -1].map((s, i) => <mesh key={s} geometry={g.shoes[i]} material={k.parts} position={[-s * HEEL.x, HEEL.y, HEEL.z]} rotation={[HEEL.tilt, Math.PI, 0]} castShadow receiveShadow />)}
    </group>
  )
}

// ---- Sculls ----------------------------------------------------------------

export const INBOARD = 0.88
export const OUTBOARD = 2
const BLADE = 0.46

/** The spoon: a hatchet outline, curved along its length and across, a few millimetres thick. */
function bladeGeometry(color: string) {
  const edge = [[0, 0.017, -0.017], [0.1, 0.034, -0.05], [0.24, 0.062, -0.102], [0.42, 0.079, -0.134], [0.7, 0.083, -0.14], [0.92, 0.08, -0.134], [1, 0.066, -0.112]]
  const ring = (u: number): P[] => {
    const hi = curve(edge, u, 1), lo = curve(edge, u, 2), n = 11, x = OUTBOARD - BLADE + u * BLADE
    const face = (k: number, side: number): P => {
      const v = mix(lo, hi, k), w = k * 2 - 1
      const rib = 0.013 * (1 - smooth(u * 1.15)) * Math.exp(-((v / 0.016) ** 2))
      const thick = (0.0022 + rib) * Math.sqrt(1 - w ** 8 * 0.9)
      return [x + (u > 0.9 ? -0.012 * w * (u - 0.9) * 10 : 0), v, -0.052 * u * u - 0.012 * (w * w) * smooth(u * 3) + side * thick]
    }
    return [...Array.from({ length: n }, (_, i) => face(i / (n - 1), 1)), ...Array.from({ length: n }, (_, i) => face(1 - i / (n - 1), -1))]
  }
  const part = (a: number, b: number, n: number) => loft(Array.from({ length: n }, (_, i) => ring(mix(a, b, i / (n - 1)))), { caps: true, flip: true })
  return [dye(part(0, 0.8, 16), color), dye(part(0.8, 1, 6), club.white)]
}

/** A turned part: x and radius pairs along the shaft. */
const turned = (rows: [number, number][], sides = 18) => loft(rows.map(([x, r]) => Array.from({ length: sides }, (_, j) => { const a = (j / sides) * Math.PI * 2; return [x, Math.cos(a) * r, Math.sin(a) * r] as P })), { caps: true, flip: true })

/**
 * Oar along +x (times side): handle at -INBOARD, blade tip at OUTBOARD, turning in the gate at 0.
 * `blade` holds everything that rolls when the rower feathers; the gate stays level.
 */
export function makeOar(side: number, bladeColor = club.green, gate = false) {
  const k = getKit()
  // Made for the +x side. For the other side the shaft is turned about, and the spoon still faces the stern.
  const about = (g: BufferGeometry) => {
    if (side > 0) return g
    const p = g.attributes.position, n = g.attributes.normal, f = g
    for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)) }
    const ix = f.index
    if (ix) for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a) }
    else for (const at of Object.values(f.attributes)) for (let i = 0; i < at.count; i += 3) for (let c = 0; c < at.itemSize; c++) { const a = at.getComponent(i + 1, c); at.setComponent(i + 1, c, at.getComponent(i + 2, c)); at.setComponent(i + 2, c, a) }
    return f
  }
  const carbon = about(realUV(turned([[-INBOARD + 0.1, 0.0165], [-0.3, 0.0195], [0.5, 0.0195], [1.1, 0.018], [OUTBOARD - BLADE + 0.02, 0.0155], [OUTBOARD - BLADE + 0.1, 0.009]]), WEAVE))
  const lime = '#afbd27'
  const ribs = Array.from({ length: 7 }, (_, i) => dye(block(0.13, 0.004, 0.005, 0.0015).translate(0.085, 0.0242, 0).rotateX((i / 7) * Math.PI * 2 + 0.3), lime))
  const grip: [number, number][] = [[-INBOARD, 0.012], [-INBOARD + 0.003, 0.0165], ...Array.from({ length: 13 }, (_, i) => [-INBOARD + 0.008 + i * 0.0095, i % 2 ? 0.0172 : 0.0179] as [number, number]), [-INBOARD + 0.128, 0.0165]]
  const parts = mergeGeometries([
    ...bladeGeometry(bladeColor),
    dye(turned(grip), '#c2571f'),
    dye(turned([[-0.72, 0.0185], [-0.715, 0.0212], [-0.5, 0.0215], [-0.495, 0.0198]]), lime),
    dye(turned([[-0.105, 0.0205], [-0.1, 0.0238], [0.16, 0.0242], [0.17, 0.0205]]), lime),
    dye(turned([[0.168, 0.0222], [0.17, 0.0238], [0.182, 0.0238], [0.184, 0.0205]]), '#1f6c93'),
    dye(turned([[-0.037, 0.024], [-0.036, 0.036], [-0.045, 0.037], [-0.046, 0.024]]), '#d6611f'),
    dye(turned([[-0.047, 0.024], [-0.048, 0.034], [-0.062, 0.031], [-0.063, 0.024]]), '#1f6c93'),
    ...ribs,
  ].map((g) => { g.deleteAttribute('uv'); return about(g) }))
  const g = new Group(), blade = new Group()
  const add = (geo: BufferGeometry, m: MeshStandardMaterial, to: Group) => {
    const o = new Mesh(geo, m)
    o.castShadow = o.receiveShadow = true
    to.add(o)
  }
  add(carbon, k.carbon, blade)
  add(parts, k.parts, blade)
  g.add(blade)
  if (gate) add(gateGeometry(), k.parts, g)
  return { group: g, blade }
}

/** The swivel that holds the sleeve: open towards the stern until its bar is screwed down. */
const gateGeometry = () => mergeGeometries([
  dye(block(0.046, 0.075, 0.014, 0.004).translate(0, 0.002, 0.034), '#17191a'),
  dye(block(0.05, 0.01, 0.07, 0.004).translate(0, -0.031, 0.004), '#17191a'),
  dye(block(0.02, 0.022, 0.012, 0.004).translate(0, -0.02, -0.03), '#17191a'),
  dye(block(0.012, 0.007, 0.075, 0.003).translate(0, 0.034, 0.002), '#a9adae'),
  dye(new CylinderGeometry(0.0085, 0.0085, 0.02, 10).translate(0, 0.035, -0.031), '#17191a'),
].map((g) => { g.deleteAttribute('uv'); return g }))

// ---- Hands ------------------------------------------------------------------

/**
 * A left hand closed round a grip that runs along x through the origin: fingers over the top, thumb on the
 * end of the handle at -x. +z points away from the wrist. Mirror it in x for the right.
 */
export function handGeometry() {
  const xs = [-0.0325, -0.0105, 0.0115, 0.0315], r = [0.0106, 0.0109, 0.0103, 0.0091]
  const knuckle: P[] = xs.map((x, i) => [x, [0.037, 0.0395, 0.037, 0.032][i], [-0.018, -0.016, -0.021, -0.029][i]])
  const pip: P[] = xs.map((x, i) => [x * 0.98, [0.019, 0.02, 0.018, 0.014][i], [0.033, 0.037, 0.033, 0.026][i]])
  const bones = [
    // Wrist and heel of the hand
    bone([-0.011, 0.007, -0.125], [-0.011, 0.008, -0.085], 0.0195, 0.0195, 0.02), bone([0.011, 0.007, -0.125], [0.012, 0.007, -0.085], 0.019, 0.0185, 0.02),
    bone([-0.016, -0.001, -0.082], [-0.036, 0.002, -0.042], 0.016, 0.0135, 0.018), bone([0.02, 0.0, -0.08], [0.031, 0.008, -0.045], 0.015, 0.012, 0.018),
    ...knuckle.map((q, i) => bone([xs[i] * 0.55, 0.013, -0.086], q, 0.0145, r[i] + 0.0016, 0.016)),
    ...xs.flatMap((x, i) => {
      const dip: P = [x * 0.96, -0.0165, 0.0275 - (i === 3 ? 0.003 : 0)], tip: P = [x * 0.95, -0.029, 0.007]
      return [bone(knuckle[i], pip[i], r[i] * 1.02, r[i] * 0.97, 0.0045), bone(pip[i], dip, r[i] * 0.97, r[i] * 0.88, 0.0045), bone(dip, tip, r[i] * 0.88, r[i] * 0.78, 0.0045)]
    }),
    // Thumb, and the web between it and the first finger
    bone([-0.028, 0.004, -0.07], [-0.049, 0.004, -0.036], 0.0145, 0.0118, 0.014), bone([-0.049, 0.004, -0.036], [-0.057, 0.001, -0.006], 0.0118, 0.0108, 0.006),
    bone([-0.057, 0.001, -0.006], [-0.054, -0.002, 0.018], 0.0112, 0.0092, 0.005), bone([-0.034, 0.018, -0.04], [-0.044, 0.008, -0.038], 0.009, 0.009, 0.016),
  ]
  const joints = [...knuckle, ...pip].map((q) => new Vector3(...q)), nail = new Vector3(-0.0625, 0.0035, 0.015)
  return melt(bones, [-0.078, -0.047, -0.153], [0.05, 0.06, 0.056], 0.0031, (p, open) => {
    const red = Math.max(...joints.map((q) => Math.exp(-((p.distanceTo(q) / 0.014) ** 2)))), dark = mix(0.42, 1, Math.pow(open, 0.7))
    const n = smooth((0.0085 - p.distanceTo(nail)) / 0.003) * 0.18
    return [dark * (1.0 + n), dark * dark ** 0.25 * (1 - 0.1 * red + n), dark * dark ** 0.35 * (1 - 0.13 * red + n)]
  })
}
