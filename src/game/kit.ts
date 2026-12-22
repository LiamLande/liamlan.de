import {
  BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, Euler, LatheGeometry, Matrix4, Quaternion, SphereGeometry, TubeGeometry, Vector2, Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { props } from './props'

export type V3 = [number, number, number]
type Axis = 0 | 1 | 2
type BoxOptions = { c?: string; rot?: V3; /** Axis the wood grain follows. Default: the longest side. */ grain?: Axis; /** Metres per texture repeat. */ tile?: number; /** Rounding of the edges in metres. */ r?: number }

/** Textures whose boards run up the picture instead of along it. */
const UPRIGHT = new Set(['red', 'white', 'deck'])
const TILE: Record<string, number> = { red: 1.7, white: 1.7, siding: 1.15, deck: 0.9, board: 1.15, ply: 1.3, concrete: 2.4 }

const color = new Color()
const m4 = new Matrix4(), q = new Quaternion(), e = new Euler(), p3 = new Vector3(), s3 = new Vector3()
const UP = new Vector3(0, 1, 0)
let seed = 11
/** Repeatable random numbers, so the place looks the same on every visit. */
export const rnd = (lo = 0, hi = 1) => { seed = (seed * 16807) % 2147483647; return lo + (seed / 2147483647) * (hi - lo) }

function paint(g: BufferGeometry, c: string) {
  color.set(c)
  const n = g.attributes.position.count, a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) color.toArray(a, i * 3)
  g.setAttribute('color', new BufferAttribute(a, 3))
}

/** A box with rounded edges: 24 corners, where each edge is a bevel lit smoothly from side to side. */
function softBox(size: V3, r: number, grain: Axis, tile: number, upright: boolean) {
  const h = size.map((v) => v / 2), b = Math.min(r, ...h.map((v) => v * 0.45))
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = []
  const at = (a: number, s: number, i: number, j: number) => (a * 2 + (s > 0 ? 1 : 0)) * 4 + (i > 0 ? 1 : 0) + (j > 0 ? 2 : 0)
  const u0 = rnd(), v0 = rnd()
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) for (const j of [-1, 1]) for (const i of [-1, 1]) {
    const p = [0, 0, 0], n = [0, 0, 0], a1 = (a + 1) % 3, a2 = (a + 2) % 3
    p[a] = s * h[a]; p[a1] = i * (h[a1] - b); p[a2] = j * (h[a2] - b)
    n[a] = s
    pos.push(...p)
    nor.push(...n)
    const along = a === grain ? (size[a1] > size[a2] ? a1 : a2) : grain, across = 3 - a - along
    const u = (p[along] + a * 0.37) / tile + u0, v = p[across] / tile + v0
    if (upright) uv.push(v, u)
    else uv.push(u, v)
  }
  const tri = (x: number, y: number, z: number) => {
    // Turn every triangle outwards.
    const P = (k: number) => [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]]
    const [A, B, C] = [P(x), P(y), P(z)]
    const U = B.map((v, k) => v - A[k]), W = C.map((v, k) => v - A[k])
    const d = (U[1] * W[2] - U[2] * W[1]) * (A[0] + B[0] + C[0]) + (U[2] * W[0] - U[0] * W[2]) * (A[1] + B[1] + C[1]) + (U[0] * W[1] - U[1] * W[0]) * (A[2] + B[2] + C[2])
    if (d > 0) idx.push(x, y, z)
    else idx.push(x, z, y)
  }
  const quad = (w: number, x: number, y: number, z: number) => { tri(w, x, y); tri(y, x, z) }
  for (let a = 0; a < 3; a++) {
    for (const s of [-1, 1]) quad(at(a, s, -1, -1), at(a, s, 1, -1), at(a, s, -1, 1), at(a, s, 1, 1))
    // Bevels between the sides facing a and the next axis.
    const a1 = (a + 1) % 3
    for (const s of [-1, 1]) for (const t of [-1, 1]) quad(at(a, s, t, -1), at(a, s, t, 1), at(a1, t, -1, s), at(a1, t, 1, s))
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(at(0, x, y, z), at(1, y, z, x), at(2, z, x, y))
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(idx)
  return g
}

/** Collects many small parts and joins them into one mesh per material. */
export class Kit {
  private parts: Record<string, BufferGeometry[]> = {}
  private frame = new Matrix4()

  /** Everything added inside `fn` is placed relative to this spot. */
  at(pos: V3, rot: V3, fn: () => void) {
    const before = this.frame.clone()
    this.frame.multiply(m4.compose(p3.set(...pos), q.setFromEuler(e.set(...rot)), s3.set(1, 1, 1)))
    fn()
    this.frame.copy(before)
  }

  add(mat: string, g: BufferGeometry, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], c = '#fff', scale: number | V3 = 1) {
    if (!g.attributes.color) paint(g, c)
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))
    const s = typeof scale === 'number' ? s3.set(scale, scale, scale) : s3.set(...scale)
    g.applyMatrix4(m4.compose(p3.set(...pos), q.setFromEuler(e.set(...rot)), s).premultiply(this.frame))
    ;(this.parts[mat] ??= []).push(g)
  }

  box(mat: string, pos: V3, size: V3, o: BoxOptions = {}) {
    const grain = o.grain ?? (size.indexOf(Math.max(...size)) as Axis)
    this.add(mat, softBox(size, o.r ?? 0.005, grain, o.tile ?? TILE[mat] ?? 1, UPRIGHT.has(mat)), pos, o.rot, o.c)
  }

  /** A straight rod between two points. r1 is the radius at b. */
  rod(mat: string, a: V3, b: V3, r: number, c?: string, r1 = r, sides = 10) {
    const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length()
    const g = new CylinderGeometry(r1, r, len, sides)
    g.applyQuaternion(new Quaternion().setFromUnitVectors(UP, d.normalize()))
    this.add(mat, g, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], undefined, c)
  }

  /** A bent pipe, rope or cable through the given points. */
  pipe(mat: string, pts: V3[], r: number, c?: string, steps = pts.length * 5, sides = 7, bend = 0.5) {
    this.add(mat, new TubeGeometry(new CatmullRomCurve3(pts.map((p) => new Vector3(...p)), false, 'catmullrom', bend), steps, r, sides), undefined, undefined, c)
  }

  ball(mat: string, pos: V3, r: number, c?: string, scale: V3 = [1, 1, 1], w = 12, h = 9) {
    this.add(mat, new SphereGeometry(r, w, h), pos, undefined, c, scale)
  }

  /** A turned shape: pairs of radius and height. */
  lathe(mat: string, pos: V3, profile: [number, number][], c?: string, rot?: V3, sides = 20) {
    this.add(mat, new LatheGeometry(profile.map((p) => new Vector2(...p)), sides), pos, rot, c)
  }

  /** One of the scanned models from props.bin, standing on y = 0. */
  prop(name: string, pos: V3, rot: V3 = [0, 0, 0], scale: number | V3 = 1, c = '#fff') {
    this.add('props', props(name), pos, rot, c, scale)
  }

  /** A soft dark patch where something meets the ground. */
  shade(x: number, z: number, w: number, d: number, y = 0.03, turn = 0) {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array([-w / 2, 0, -d / 2, w / 2, 0, -d / 2, -w / 2, 0, d / 2, w / 2, 0, d / 2]), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3))
    g.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2))
    g.setIndex([0, 2, 1, 1, 2, 3])
    this.add('shade', g, [x, y, z], [0, turn, 0])
  }

  /** A flat picture. `area` is its part of the material's texture: left, bottom, right, top. */
  card(mat: string, pos: V3, w: number, h: number, rot?: V3, area: [number, number, number, number] = [0, 0, 1, 1], c?: string) {
    const g = new BufferGeometry(), [l, b, r, t] = area
    g.setAttribute('position', new BufferAttribute(new Float32Array([-w / 2, -h / 2, 0, w / 2, -h / 2, 0, -w / 2, h / 2, 0, w / 2, h / 2, 0]), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3))
    g.setAttribute('uv', new BufferAttribute(new Float32Array([l, b, r, b, l, t, r, t]), 2))
    g.setIndex([0, 1, 2, 2, 1, 3])
    this.add(mat, g, pos, rot, c)
  }

  build() {
    return Object.entries(this.parts).map(([name, list]) => ({ name, geometry: mergeGeometries(list)! }))
  }
}
