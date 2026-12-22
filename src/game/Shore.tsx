import { useMemo } from 'react'
import {
  BufferAttribute, BufferGeometry, CatmullRomCurve3, CircleGeometry, Color, DoubleSide, IcosahedronGeometry, MeshStandardMaterial, Vector3,
} from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { heightAt } from './assets'
import { NOISE, hash } from './light'
import { scatter } from './scatter'
import { WATER_Y } from './state'
import { skipMirror } from './Water'

// Positions are traced from the map: +x is south, +z is west.

/** Boulders and slabs round Tronoya, and a few along the bank by the yard. */
function Rocks() {
  const shapes = useMemo(() => [1, 2, 3].map(boulder), [])
  const mat = useMemo(() => {
    const m = new MeshStandardMaterial({ roughness: 0.92 })
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying float vTop;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * instanceMatrix * vec4(position,1.)).xyz; vTop = normal.y;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying float vTop; ${NOISE}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 q = vW.xz * 1.3 + vW.y * vec2(1.7, -1.1);
          float n = fbm(q), f = fbm(q * 7.), speck = vn(q * 34.);
          float split = smoothstep(0., .035, abs(vn(q * 1.7 + f * .5) - .5));
          diffuseColor.rgb *= (.55 + .6 * n) * (.72 + .4 * f) * (.86 + .28 * speck) * (.45 + .55 * split);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05,.062,.022), smoothstep(.5, .7, n * .6 + f * .4 + vTop * .12) * .75); // moss
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33,.34,.3), smoothstep(.66, .74, fbm(q * 3.1 + 4.)) * .45); // lichen
          float wet = 1. - smoothstep(.06, .3, vW.y - ${WATER_Y.toFixed(2)} + (f - .5) * .2);
          diffuseColor.rgb *= mix(1., .32, wet);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .35, wet);')
    }
    return m
  }, [])
  const place = (seed: number) => scatter(240, seed, (a, b, c, o, col) => {
    const isle = a < 0.86
    // Walk round the island, or along the bank south of the dock.
    const t = (a / 0.86) * 6.2832, x = isle ? 59 + Math.cos(t) * 40 * (0.8 + b * 0.3) : (hash(b, 3) < 0.5 ? -1 : 1) * (5 + b * 32), z = isle ? 93 + Math.sin(t) * 17 * (0.78 + b * 0.34) : 12.6 + c * 3.5
    const y = heightAt(x, z)
    if (y < WATER_Y - (isle ? 0.75 : 0.3) || y > (isle ? 0.6 : -0.25)) return false
    const s = (isle ? 0.25 + c ** 3 * 1.35 : 0.12 + c * c * 0.3)
    o.position.set(x, y + s * 0.02, z)
    o.rotation.set((b - 0.5) * 0.5, c * 40, (a * 7 % 1 - 0.5) * 0.4)
    o.scale.set(s * (1 + b * 0.7), s * (0.42 + 0.4 * hash(c, a)), s)
    const v = 0.17 + 0.15 * hash(a, b)
    col.setRGB(v * 1.04, v, v * 0.94)
    return true
  })
  return <>{shapes.map((g, i) => <instancedMesh key={i} ref={place(300 + i * 7)} args={[g, mat, 240]} />)}</>
}

/** A lump cut by a few flat faces and roughened, so it breaks light like split granite. */
function boulder(seed: number) {
  let g: BufferGeometry = new IcosahedronGeometry(1, 4)
  g.deleteAttribute('uv')
  g.deleteAttribute('normal')
  g = mergeVertices(g, 1e-4)
  const p = g.attributes.position as BufferAttribute, v = new Vector3()
  const cuts = Array.from({ length: 11 }, (_, i) => new Vector3(hash(i, seed) - 0.5, (hash(i, seed + 1) - 0.4) * 0.9, hash(i, seed + 2) - 0.5).normalize())
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    cuts.forEach((n, k) => { const d = v.dot(n) - 0.44 - hash(k, seed + 4) * 0.3; if (d > 0) v.addScaledVector(n, -d * 0.97) })
    const r = 1 + 0.05 * Math.sin(v.x * 7 + seed) * Math.cos(v.z * 6) + 0.035 * Math.sin(v.y * 15 + v.x * 11) + 0.02 * (hash(i, seed) - 0.5)
    p.setXYZ(i, v.x * r, v.y * r, v.z * r)
  }
  g.computeVertexNormals()
  return g
}

/** Water lilies: the patch north of the yard, the big bed by the old boathouse, and a few strays by the dock. */
function Lilies() {
  const pad = useMemo(() => new CircleGeometry(1, 11, 0.16, 5.96).rotateX(-Math.PI / 2), [])
  const pads = scatter(5200, 510, (a, b, c, o, col) => {
    const r = Math.sqrt(b), t = c * 6.2832, part = a < 0.5 ? 0 : a < 0.93 ? 1 : 2
    let x: number, z: number
    if (part === 0) { const u = r * Math.cos(t) * 40, w = r * Math.sin(t) * 12; x = -93 - u * 0.8 - w * 0.6; z = 40 + u * 0.55 - w * 0.8 }
    else if (part === 1) { x = -168 + r * Math.cos(t) * 19; z = 104 + r * Math.sin(t) * 37 }
    else { x = -22 + r * Math.cos(t) * 14; z = 20.5 + r * Math.sin(t) * 5 }
    // They grow in loose rafts, thinning out towards deep water.
    const raft = Math.sin(x * 0.43 + Math.sin(z * 0.31) * 2) * Math.cos(z * 0.52 + Math.sin(x * 0.23))
    if (heightAt(x, z) > WATER_Y - 0.12 || (part === 1 ? r > 0.96 + 0.1 * raft : raft < r * 1.3 - 0.75) || (part === 2 && raft < 0.35)) return false
    o.position.set(x, WATER_Y + 0.012, z)
    o.rotation.set((hash(b, 1) - 0.5) * 0.05, c * 50, (hash(b, 2) - 0.5) * 0.05)
    const s = (part === 1 ? 0.3 : 0.1) + hash(a, c) * (part === 1 ? 0.25 : 0.09)
    o.scale.set(s, 1, s * 0.88)
    const old = hash(c, b)
    col.setRGB(0.1, 0.16, 0.045).multiplyScalar(0.7 + 0.6 * hash(a, b))
    if (old > 0.8) col.lerp(new Color(0.3, 0.2, 0.05), (old - 0.8) * 4)
    return true
  })
  return <instancedMesh ref={(m) => { pads(m); return skipMirror(m) }} args={[pad, undefined, 5200]}><meshStandardMaterial roughness={0.38} side={DoubleSide} /></instancedMesh>
}

// ---- Road, power poles and houses, all in one mesh -----------------------

class Builder {
  pos: number[] = []
  col: number[] = []
  /** Four corners, anticlockwise seen from the front. */
  quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, color: Color) {
    for (const v of [a, b, c, a, c, d]) { this.pos.push(v.x, v.y, v.z); this.col.push(color.r, color.g, color.b) }
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: Color) {
    const p = (i: number, j: number, k: number) => new Vector3(x + (i - 0.5) * w, y + j * h, z + (k - 0.5) * d)
    this.quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), color)
    this.quad(p(1, 0, 0), p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), color)
    this.quad(p(1, 0, 1), p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), color)
    this.quad(p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0), color)
    this.quad(p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), p(0, 1, 0), color)
  }
  /** A gabled house with windows and eaves, w along the ridge. */
  house(x: number, z: number, w: number, d: number, h: number, turn: number, wall: Color, roof: Color, y = heightAt(x, z)) {
    const cos = Math.cos(turn), sin = Math.sin(turn), top = h + d * 0.36
    const at = (a: number, b: number, c: number) => new Vector3(x + a * cos + c * sin, y + b, z - a * sin + c * cos)
    const W = w / 2, D = d / 2, base = STONE, foot = 0.4
    for (const s of [1, -1]) {
      const side = (a: number, b: number, c: number) => at(a * s, b, c * s)
      this.quad(side(-W, -2, D), side(W, -2, D), side(W, foot, D), side(-W, foot, D), base)
      this.quad(side(-W, foot, D), side(W, foot, D), side(W, h, D), side(-W, h, D), wall)
      this.quad(side(W, -2, D), side(W, -2, -D), side(W, foot, -D), side(W, foot, D), base)
      this.quad(side(W, foot, D), side(W, foot, -D), side(W, h, -D), side(W, h, D), wall)
      this.quad(side(W, h, D), side(W, h, -D), side(W, top, 0), side(W, top, 0), wall)
      this.quad(side(-W - 0.4, h - 0.2, D + 0.5), side(W + 0.4, h - 0.2, D + 0.5), side(W + 0.4, top + 0.12, 0), side(-W - 0.4, top + 0.12, 0), roof)
      this.quad(side(W + 0.42, h - 0.42, D + 0.5), side(W + 0.42, h - 0.18, D + 0.5), side(W + 0.42, top + 0.14, 0), side(W + 0.42, top - 0.12, 0), WHITE)
      this.quad(side(W + 0.42, top - 0.12, 0), side(W + 0.42, top + 0.14, 0), side(W + 0.42, h - 0.18, -D - 0.5), side(W + 0.42, h - 0.42, -D - 0.5), WHITE)
      const n = Math.max(1, Math.floor(w / 3))
      for (let i = 0; i < n; i++) for (let up = 1.2; up + 1.3 < h; up += 2.6) {
        const a = -W + (i + 0.5) * (w / n)
        this.quad(side(a - 0.65, up - 0.1, D + 0.03), side(a + 0.65, up - 0.1, D + 0.03), side(a + 0.65, up + 1.25, D + 0.03), side(a - 0.65, up + 1.25, D + 0.03), WHITE)
        this.quad(side(a - 0.52, up, D + 0.06), side(a + 0.52, up, D + 0.06), side(a + 0.52, up + 1.14, D + 0.06), side(a - 0.52, up + 1.14, D + 0.06), GLASS)
      }
    }
  }
  mesh() {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3))
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3))
    g.computeVertexNormals()
    return g
  }
}
const WHITE = new Color(0.52, 0.52, 0.49), GLASS = new Color(0.03, 0.035, 0.04), STONE = new Color(0.16, 0.155, 0.15)
const RED = new Color(0.2, 0.035, 0.025), OCHRE = new Color(0.42, 0.28, 0.1), SLATE = new Color(0.05, 0.052, 0.056), RUST = new Color(0.22, 0.08, 0.045), WOOD = new Color(0.13, 0.1, 0.075)
const TAR = new Color(0.115, 0.113, 0.11), LINE = new Color(0.45, 0.45, 0.42)

const ROAD = [[308, -226], [211, -118], [148, -90], [108, -70], [80, -54], [52, -45], [20, -37], [-20, -28], [-60, -17], [-100, -6], [-140, 4], [-172, 11], [-192, 22], [-206, 44], [-211, 68], [-211, 100], [-206, 132], [-196, 172], [-180, 216], [-164, 248], [-144, 284], [-113, 367], [-24, 485]]
/** Farms across the lake and along the road: spot, size (long side, short side, wall height), turn, wall and roof. */
const HOUSES: [number, number, number, number, number, number, Color, Color][] = [
  [78, -34, 16, 9, 5.2, 0.35, WHITE, SLATE], [66, -29, 9, 8, 4.8, 1.9, WHITE, SLATE], // Jonsborg
  [-193, 97, 13, 7.5, 3, 1.65, RED, RUST], [-168, 224, 7, 6, 3.2, 1.2, WHITE, SLATE], // the boathouses across the bay
  [-62, -62, 13, 8, 5, 0.3, WHITE, SLATE], [-92, -55, 15, 8, 3.6, 0.2, OCHRE, SLATE], [-76, -56, 5, 4, 3, 0.4, RED, SLATE],
]
/** Farmyards, on open fields that can be seen from the lake. Each gets a dwelling, a barn and sometimes a shed. */
const FARMS = [[326, 465], [-57, 502], [439, 460], [688, 425], [-378, 92], [248, 988], [326, 1132], [821, 314]]

function Settlement() {
  const geo = useMemo(() => {
    const b = new Builder()
    const curve = new CatmullRomCurve3(ROAD.map(([x, z]) => new Vector3(x, 0, z))), n = 260
    const edge = [[-2.9, TAR], [-2.6, TAR], [-2.6, LINE], [-2.5, LINE], [-2.5, TAR], [2.5, TAR], [2.5, LINE], [2.6, LINE], [2.6, TAR], [2.9, TAR]] as const
    const rows = Array.from({ length: n + 1 }, (_, i) => {
      const p = curve.getPointAt(i / n), t = curve.getTangentAt(i / n), y = heightAt(p.x, p.z) + 0.14
      return edge.map(([o]) => new Vector3(p.x + t.z * o, y - Math.abs(o) * 0.02, p.z - t.x * o))
    })
    for (let i = 0; i < n; i++) for (let k = 0; k < edge.length - 1; k++) if (edge[k][0] !== edge[k + 1][0]) b.quad(rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k], edge[k][1])
    // Power line on the hill side of the road
    for (let i = 0; i < 17; i++) {
      const p = curve.getPointAt(0.1 + i * 0.045), t = curve.getTangentAt(0.1 + i * 0.045), x = p.x - t.z * -6.5, z = p.z + t.x * -6.5, y = heightAt(x, z)
      b.box(x, y - 1, z, 0.24, 9.5, 0.24, WOOD)
      b.box(x, y + 7.8, z, Math.abs(t.z) * 1.7 + 0.12, 0.14, Math.abs(t.x) * 1.7 + 0.12, WOOD)
    }
    for (const h of HOUSES) b.house(...h)
    FARMS.forEach(([x, z], i) => {
      const y = heightAt(x, z), turn = hash(i, 3) * 3
      if (y < 0.5) return
      b.house(x, z, 12, 8, 5.4, turn, i % 4 === 3 ? OCHRE : WHITE, i % 3 ? SLATE : RUST)
      b.house(x + 24, z + 10, 22, 11, 5.8, turn + 1.4, i % 5 === 1 ? WHITE : RED, SLATE)
      if (i % 2) b.house(x - 16, z + 14, 7, 5, 3, turn + 0.3, RED, SLATE)
    })
    return b.mesh()
  }, [])
  return <mesh geometry={geo}><meshStandardMaterial vertexColors side={DoubleSide} roughness={0.85} /></mesh>
}

export function Shore() {
  return <><Rocks /><Lilies /><Settlement /></>
}
