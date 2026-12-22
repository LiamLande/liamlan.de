import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, Mesh, MeshStandardMaterial, NoColorSpace, RepeatWrapping, SRGBColorSpace, Vector3,
} from 'three'
import { hash } from './light'

// Tools for the scull and the body: lofted tubes, blended solids and a few painted textures.

export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t) }

/** Smooth curve through rows of [t, ...values]. */
export function curve(rows: number[][], t: number, col: number) {
  let i = 0
  while (i < rows.length - 2 && t > rows[i + 1][0]) i++
  const a = rows[i], b = rows[i + 1], p = rows[Math.max(0, i - 1)], n = rows[Math.min(rows.length - 1, i + 2)]
  const w = b[0] - a[0], u = Math.min(1, Math.max(0, (t - a[0]) / w))
  const m0 = ((b[col] - p[col]) / (b[0] - p[0] || 1)) * w, m1 = ((n[col] - a[col]) / (n[0] - a[0] || 1)) * w
  const u2 = u * u, u3 = u2 * u
  return (2 * u3 - 3 * u2 + 1) * a[col] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b[col] + (u3 - u2) * m1
}

type Tint = (along: number, angle: number) => [number, number, number]

/** A tube made of rings that can be moved every frame, with normals that follow. */
export class Tube {
  geometry = new BufferGeometry()
  mesh: Mesh
  private p: Float32Array
  private n: Float32Array
  constructor(private rings: number, private sides: number, material: MeshStandardMaterial, uv: [number, number], tint?: Tint) {
    const w = sides + 1, count = rings * w
    this.p = new Float32Array(count * 3)
    this.n = new Float32Array(count * 3)
    const uvs = new Float32Array(count * 2), col = new Float32Array(count * 3), idx: number[] = []
    for (let i = 0; i < rings; i++) for (let j = 0; j < w; j++) {
      const k = i * w + j
      uvs.set([(j / sides) * uv[0], (i / (rings - 1)) * uv[1]], k * 2)
      col.set(tint ? tint(i / (rings - 1), (j / sides) * Math.PI * 2) : [1, 1, 1], k * 3)
      if (i < rings - 1 && j < sides) idx.push(k, k + w, k + 1, k + 1, k + w, k + w + 1)
    }
    this.geometry.setAttribute('position', new BufferAttribute(this.p, 3))
    this.geometry.setAttribute('normal', new BufferAttribute(this.n, 3))
    this.geometry.setAttribute('uv', new BufferAttribute(uvs, 2))
    this.geometry.setAttribute('color', new BufferAttribute(col, 3))
    this.geometry.setIndex(idx)
    this.mesh = new Mesh(this.geometry, material)
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
  }

  /** Radii: to the sides, towards `front`, and away from it. */
  ring(i: number, c: Vector3, side: Vector3, front: Vector3, rs: number, rf: number, rb: number) {
    const w = this.sides + 1
    for (let j = 0; j < w; j++) {
      const a = (j / this.sides) * Math.PI * 2, x = Math.cos(a) * rs, s = Math.sin(a), y = s * (s > 0 ? rf : rb), k = (i * w + j) * 3
      this.p[k] = c.x + side.x * x + front.x * y
      this.p[k + 1] = c.y + side.y * x + front.y * y
      this.p[k + 2] = c.z + side.z * x + front.z * y
    }
  }

  finish() {
    const { p, n, rings, sides } = this, w = sides + 1
    for (let i = 0; i < rings; i++) for (let j = 0; j < w; j++) {
      const a = Math.min(rings - 1, i + 1) * w + j, b = Math.max(0, i - 1) * w + j
      const c = i * w + ((j + 1) % sides), d = i * w + ((j - 1 + sides) % sides)
      const ax = p[a * 3] - p[b * 3], ay = p[a * 3 + 1] - p[b * 3 + 1], az = p[a * 3 + 2] - p[b * 3 + 2]
      const bx = p[c * 3] - p[d * 3], by = p[c * 3 + 1] - p[d * 3 + 1], bz = p[c * 3 + 2] - p[d * 3 + 2]
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1, k = (i * w + j) * 3
      n[k] = x / l; n[k + 1] = y / l; n[k + 2] = z / l
    }
    this.geometry.attributes.position.needsUpdate = true
    this.geometry.attributes.normal.needsUpdate = true
  }
}

/** Skin stretched over rings of points. `closed` joins each ring to itself; `flip` turns it inside out. */
export function loft(rings: [number, number, number][][], { closed = true, caps = false, flip = false } = {}) {
  const w = rings[0].length, pos: number[] = [], uv: number[] = [], idx: number[] = []
  const all = caps ? [rings[0].map(() => mean(rings[0])), ...rings, rings[0].map(() => mean(rings[rings.length - 1]))] : rings
  all.forEach((r, i) => r.forEach((q, j) => { pos.push(...q); uv.push(j / (w - 1), i / (all.length - 1)) }))
  const n = closed ? w : w - 1
  for (let i = 0; i < all.length - 1; i++) for (let j = 0; j < n; j++) {
    const a = i * w + j, b = i * w + ((j + 1) % w), c = a + w, d = b + w
    if (flip) idx.push(a, b, c, b, d, c)
    else idx.push(a, c, b, b, c, d)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
const mean = (r: [number, number, number][]) => r.reduce((s, q) => [s[0] + q[0] / r.length, s[1] + q[1] / r.length, s[2] + q[2] / r.length], [0, 0, 0]) as [number, number, number]

/** Texture coordinates from position, so a weave keeps its real size on any shape. */
export function realUV(g: BufferGeometry, metres: number) {
  const f = g.index ? g.toNonIndexed() : g
  const p = f.attributes.position, n = f.attributes.normal, uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i += 3) {
    const x = Math.abs(n.getX(i) + n.getX(i + 1) + n.getX(i + 2)), y = Math.abs(n.getY(i) + n.getY(i + 1) + n.getY(i + 2)), z = Math.abs(n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2))
    for (let k = i; k < i + 3; k++) {
      const q = y >= x && y >= z ? [p.getX(k), p.getZ(k)] : x >= z ? [p.getZ(k), p.getY(k)] : [p.getX(k), p.getY(k)]
      uv.set([q[0] / metres, q[1] / metres], k * 2)
    }
  }
  f.setAttribute('uv', new BufferAttribute(uv, 2))
  return f
}

/** Gives every vertex one colour, so parts of different colours can share a mesh. */
export function dye(g: BufferGeometry, color: string) {
  const f = g.index ? g.toNonIndexed() : g
  const c = new Color(color), n = f.attributes.position.count, a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3)
  f.setAttribute('color', new BufferAttribute(a, 3))
  return f
}

type Bone = { a: [number, number, number]; b: [number, number, number]; ra: number; rb: number; k: number }
export const bone = (a: Bone['a'], b: Bone['b'], ra: number, rb = ra, k = 0.006): Bone => ({ a, b, ra, rb, k })

/** Melts tapered capsules together into one smooth surface (surface nets over a distance field). */
export function melt(bones: Bone[], lo: [number, number, number], hi: [number, number, number], step: number, tint: (p: Vector3, open: number) => [number, number, number]) {
  const field = (x: number, y: number, z: number) => {
    let d = 1
    for (const { a, b, ra, rb, k } of bones) {
      const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2]
      const t = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)))
      const e = Math.hypot(px - bx * t, py - by * t, pz - bz * t) - ra - (rb - ra) * t
      const h = Math.max(0, k - Math.abs(d - e)) / k
      d = Math.min(d, e) - h * h * k * 0.25
    }
    return d
  }
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / step) + 1), [nx, ny, nz] = n
  const f = new Float32Array(nx * ny * nz), cell = new Int32Array(nx * ny * nz).fill(-1)
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k)
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) f[at(i, j, k)] = field(lo[0] + i * step, lo[1] + j * step, lo[2] + k * step)
  const pos: number[] = [], idx: number[] = []
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, m = 0
    for (let e = 0; e < 12; e++) {
      const axis = e >> 2, u = e & 1, v = (e >> 1) & 1
      const o = axis === 0 ? [0, u, v] : axis === 1 ? [u, 0, v] : [u, v, 0], q = [...o]
      q[axis] = 1
      const fa = f[at(i + o[0], j + o[1], k + o[2])], fb = f[at(i + q[0], j + q[1], k + q[2])]
      if (fa < 0 === fb < 0) continue
      const t = fa / (fa - fb)
      sx += mix(o[0], q[0], t); sy += mix(o[1], q[1], t); sz += mix(o[2], q[2], t); m++
    }
    if (!m) continue
    cell[at(i, j, k)] = pos.length / 3
    pos.push(lo[0] + (i + sx / m) * step, lo[1] + (j + sy / m) * step, lo[2] + (k + sz / m) * step)
  }
  const stride = [1, nx, nx * ny]
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) for (let axis = 0; axis < 3; axis++) {
    const o = at(i, j, k), inside = f[o] < 0
    if (inside === f[o + stride[axis]] < 0) continue
    const u = stride[(axis + 1) % 3], v = stride[(axis + 2) % 3]
    const a = cell[o - u - v], b = cell[o - v], c = cell[o], d = cell[o - u]
    if (inside) idx.push(a, b, c, a, c, d)
    else idx.push(a, c, b, a, d, c)
  }
  const nor: number[] = [], col: number[] = [], uv: number[] = [], p = new Vector3(), e = step * 0.5
  for (let i = 0; i < pos.length; i += 3) {
    p.fromArray(pos, i)
    const g = new Vector3(field(p.x + e, p.y, p.z) - field(p.x - e, p.y, p.z), field(p.x, p.y + e, p.z) - field(p.x, p.y - e, p.z), field(p.x, p.y, p.z + e) - field(p.x, p.y, p.z - e)).normalize()
    p.addScaledVector(g, -field(p.x, p.y, p.z)).toArray(pos, i)
    nor.push(g.x, g.y, g.z)
    // How open the surface is just here: low in the creases between fingers.
    const open = Math.min(1, Math.max(0, field(p.x + g.x * 0.008, p.y + g.y * 0.008, p.z + g.z * 0.008) / 0.008))
    col.push(...tint(p, open))
    uv.push(p.x * 8 + p.y * 5, p.z * 8)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3))
  g.setIndex(idx)
  return g
}

// ---- Painted textures ----------------------------------------------------

export function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, color = true) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  draw(el.getContext('2d')!)
  const t = new CanvasTexture(el)
  t.colorSpace = color ? SRGBColorSpace : NoColorSpace
  t.wrapS = t.wrapT = RepeatWrapping
  t.anisotropy = 8
  return t
}

/** Fills a tile with grey values from f(x, y), 0..255. */
export const tile = (size: number, f: (x: number, y: number) => number | [number, number, number], color = true) => paint(size, size, (c) => {
  const img = c.createImageData(size, size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const v = f(x, y), k = (y * size + x) * 4
    const [r, g, b] = typeof v === 'number' ? [v, v, v] : v
    img.data.set([r, g, b, 255], k)
  }
  c.putImageData(img, 0, 0)
}, color)

/** Repeating value noise with `n` cells across the tile. */
export const cells = (u: number, v: number, n: number) => {
  const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), a = smooth(x - i), b = smooth(y - j)
  const h = (p: number, q: number) => hash(((p % n) + n) % n + n * 3.7, ((q % n) + n) % n + n)
  return mix(mix(h(i, j), h(i + 1, j), a), mix(h(i, j + 1), h(i + 1, j + 1), a), b)
}

/** 2x2 twill carbon weave. */
export const carbonTexture = () => tile(64, (x, y) => {
  const i = x >> 3, j = y >> 3, warp = ((i + j) >> 1) % 2 === 0
  const along = (warp ? y : x) % 16 / 16, across = (warp ? x : y) % 8 / 8
  const v = (warp ? 34 : 24) + 12 * Math.sin(across * Math.PI) + 5 * Math.sin(along * Math.PI) + hash(x, y) * 5
  return [v, v * 1.02, v * 1.05]
})
