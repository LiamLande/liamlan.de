import { Group, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { club } from '../site'
import { ANKLE, handGeometry, onPlate, shoeGeometry } from './Scull'
import { Tube, cells, curve, mix, paint, smooth, tile } from './shapes'
import { hash } from './light'

/**
 * The rower's own body, seen from inside it. A pose says how far through the stroke the legs, back and
 * hands are; knees and elbows are solved from that and the skin is drawn as smooth tubes along the bones.
 * Local space: +z is forward (towards the stern), +x is the rower's left.
 */
export type Pose = {
  hip: Vector3; lean: number
  /** How far the heels have come off the footplate, in radians. */
  lift: number
  /** Middle of each palm, the way the handle points there (its yaw and rise), and how much the wrists are dropped. */
  grip: [Vector3, Vector3]; yaw: [number, number]; rise: [number, number]; drop: number
}

export const newPose = (): Pose => ({ hip: new Vector3(), lean: 0, lift: 0, grip: [new Vector3(), new Vector3()], yaw: [0, 0], rise: [0, 0], drop: 0 })

// Proportions of someone 2.06 m tall.
const THIGH = 0.515, SHIN = 0.505, UPPER = 0.375, FORE = 0.3
/** From the middle of the palm back to the wrist. */
const PALM = 0.1
/** Shoulder to palm with a straight arm, less a little so the elbow never locks. */
export const REACH = UPPER + FORE + PALM - 0.02
export const LEG = THIGH + SHIN - 0.02
const SHOULDER = 0.575, SHOULDER_X = 0.18

/** Where the spine is, h metres up from the hips. The lower back bends less than the chest leans. */
export function spine(h: number, lean: number, out: Vector3, dir?: Vector3) {
  const n = 6
  let y = 0, z = 0, a = 0
  for (let i = 0; i < n; i++) {
    a = lean * mix(0.62, 1.22, smooth(((i + 0.5) / n) * (h / 0.5)))
    y += (Math.cos(a) * h) / n
    z += (Math.sin(a) * h) / n
  }
  dir?.set(0, Math.cos(a), Math.sin(a))
  return out.set(0, y, z)
}
/** Shoulder joint in boat space. Leaning forward also brings the shoulder blades round. */
export function shoulder(side: number, hip: Vector3, lean: number, out: Vector3) {
  spine(SHOULDER, lean, out).add(hip)
  out.x = side * SHOULDER_X
  out.z += 0.03 * smooth(lean / 0.4)
  return out
}

const dir = new Vector3(), perp = new Vector3()
function bend(a: Vector3, c: Vector3, l1: number, l2: number, pole: Vector3, mid: Vector3) {
  dir.subVectors(c, a)
  const d = Math.min(dir.length(), l1 + l2 - 0.001)
  dir.normalize()
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
  perp.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize()
  mid.copy(a).addScaledVector(dir, x).addScaledVector(perp, Math.sqrt(Math.max(0, l1 * l1 - x * x)))
}

// Outlines along each limb: [t, to the side, front, back]. t counts joints from the top.
const LEG_SHAPE = [
  [0, 0.086, 0.082, 0.09], [0.25, 0.084, 0.086, 0.08], [0.5, 0.076, 0.082, 0.068], [0.72, 0.065, 0.069, 0.056], [0.88, 0.0565, 0.06, 0.05],
  [0.97, 0.056, 0.063, 0.043], [1.04, 0.054, 0.061, 0.041], [1.12, 0.0505, 0.052, 0.044], [1.22, 0.053, 0.047, 0.056], [1.36, 0.056, 0.045, 0.067], [1.52, 0.05, 0.042, 0.058],
  [1.7, 0.041, 0.038, 0.045], [1.85, 0.0345, 0.036, 0.037], [1.94, 0.036, 0.035, 0.038], [2, 0.034, 0.034, 0.038],
]
const ARM_SHAPE = [
  [-1, 0.05, 0.05, 0.05], [-0.3, 0.058, 0.058, 0.055], [0, 0.063, 0.064, 0.06], [0.15, 0.06, 0.062, 0.06], [0.35, 0.052, 0.054, 0.054], [0.6, 0.045, 0.049, 0.05], [0.85, 0.041, 0.041, 0.041], [0.98, 0.043, 0.039, 0.036],
  [1.12, 0.0455, 0.041, 0.042], [1.3, 0.0445, 0.039, 0.041], [1.55, 0.038, 0.033, 0.034], [1.8, 0.031, 0.0245, 0.0255], [2, 0.0295, 0.0215, 0.0225], [2.4, 0.0295, 0.021, 0.0225], [3, 0.026, 0.018, 0.019],
]
const TRUNK = [
  [-0.12, 0.1, 0.07, 0.09], [-0.05, 0.158, 0.09, 0.12], [0.05, 0.155, 0.094, 0.11], [0.17, 0.14, 0.09, 0.09], [0.3, 0.152, 0.105, 0.1], [0.4, 0.168, 0.116, 0.108],
  [0.48, 0.172, 0.108, 0.106], [0.54, 0.165, 0.09, 0.092], [0.58, 0.135, 0.07, 0.075], [0.605, 0.085, 0.058, 0.064], [0.64, 0.058, 0.054, 0.057],
]

const T = new Vector3(), side = new Vector3(), front = new Vector3(), c = new Vector3(), p0 = new Vector3(), p1 = new Vector3()

/** Follows a chain of joints, cutting each corner with a curve `r` metres long. Writes position to c, direction to T. */
function along(j: Vector3[], r: number[], t: number) {
  const last = j.length - 2, seg = Math.max(0, Math.min(last, Math.floor(t)))
  const near = Math.min(last, Math.max(1, Math.round(t)))
  const len = j[near].distanceTo(j[near - 1]), next = j[near].distanceTo(j[near + 1] ?? j[near])
  const d = t < near ? (t - near) * len : (t - near) * next, q = r[near]
  if (near >= 1 && near <= last && Math.abs(d) < q) {
    const u = (d + q) / (2 * q)
    p0.subVectors(j[near - 1], j[near]).multiplyScalar(q / len)
    p1.subVectors(j[near + 1], j[near]).multiplyScalar(q / next)
    c.copy(j[near]).addScaledVector(p0, (1 - u) * (1 - u)).addScaledVector(p1, u * u)
    T.copy(p1).multiplyScalar(u).addScaledVector(p0, u - 1).normalize()
  } else {
    T.subVectors(j[seg + 1], j[seg])
    c.copy(j[seg]).addScaledVector(T, t - seg)
    T.normalize()
  }
}

const range = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => mix(a, b, i / (n - 1)))
/** Which part of the leg each piece covers, with more rings where it bends. */
const LEG_T = [...range(0.4, 0.8, 7), ...range(0.84, 1.2, 14), ...range(1.25, 1.86, 11)]
const SHORTS_T = [...range(-0.02, 0.5, 11), 0.515, 0.516]
const SOCK_T = [1.735, 1.7355, 1.75, 1.78, ...range(1.82, 2.06, 8)]
const ARM_T = [...range(-0.9, -0.3, 3), ...range(-0.2, 0.75, 14), ...range(0.8, 1.2, 12), ...range(1.28, 1.8, 8), ...range(1.86, 2.9, 12)]
const TRUNK_T = range(-0.12, 0.64, 26)

/** Skin tone with faint blotches, pores and a few freckles. */
const skinMap = () => tile(256, (x, y) => {
  const u = x / 256, v = y / 256, m = cells(u, v, 5) * 0.5 + cells(u, v, 13) * 0.3 + cells(u, v, 40) * 0.2 - 0.5
  const spot = hash(x >> 1, (y >> 1) + 9) > 0.9988 ? 20 : 0, grain = (hash(x, y) - 0.5) * 5
  return [194 + m * 20 + grain - spot, 137 + m * 30 + grain - spot * 1.3, 105 + m * 30 + grain - spot * 1.3]
})
const poreMap = () => tile(256, (x, y) => 120 + cells(x / 256, y / 256, 64) * 60 + cells(x / 256, y / 256, 24) * 40 + hash(x, y) * 30, false)
const knitMap = () => tile(64, (x, y) => 110 + 70 * Math.abs(Math.sin((x / 64) * Math.PI * 8)) + 50 * Math.abs(Math.sin(((y + (x >> 3) % 2 * 4) / 64) * Math.PI * 8)) + hash(x, y) * 20, false)

/** The club top: green with a black band between two yellow ones, black below the waist. */
const topMap = () => paint(8, 512, (g) => {
  const from = TRUNK_T[0], span = TRUNK_T[TRUNK_T.length - 1] - from
  const row = (a: number, b: number, color: string) => { g.fillStyle = color; g.fillRect(0, (1 - (b - from) / span) * 512, 8, ((b - a) / span) * 512) }
  row(from, 0.2, '#14181a')
  row(0.2, 0.58, club.green)
  for (const y of [0.318, 0.366]) row(y, y + 0.02, '#e8cf12')
  row(0.338, 0.366, '#14181a')
  row(0.578, 0.587, '#14181a')
  row(0.587, 0.7, '#c28969')
})

type Pair = [Tube, Tube]

export class Rig {
  group = new Group()
  /** Between the eyes, in the same space as the group. */
  eye = new Vector3()
  private legs: Pair; private shorts: Pair; private socks: Pair; private arms: Pair
  private trunk: Tube
  private hands: Mesh[]
  private shoes: Mesh[]
  private watch: Tube
  private j = Array.from({ length: 5 }, () => new Vector3())
  private pole = new Vector3()
  private x = new Vector3()
  private y = new Vector3()
  private z = new Vector3()

  constructor() {
    const pores = poreMap(), knit = knitMap()
    pores.repeat.set(2, 2)
    const skin = new MeshStandardMaterial({ map: skinMap(), bumpMap: pores, bumpScale: 0.35, roughness: 0.56, vertexColors: true, envMapIntensity: 0.9 })
    const cloth = (color: string, more = {}) => new MeshStandardMaterial({ color, bumpMap: knit, bumpScale: 0.5, roughness: 0.82, ...more })
    const lycra = cloth('#15181a', { roughness: 0.62 }), cotton = cloth('#dcdbd4', { roughness: 0.95 })
    const own = (t: Tube) => { this.group.add(t.mesh); return t }
    const pair = (make: () => Tube): Pair => [own(make()), own(make())]
    this.legs = pair(() => new Tube(LEG_T.length, 26, skin, [2, 5], (v, a) => {
      // Redder and paler over the kneecap, a touch darker at the back
      const t = LEG_T[Math.round(v * (LEG_T.length - 1))], up = Math.sin(a)
      const knee = Math.exp(-(((t - 0.99) / 0.075) ** 2)) * Math.max(0, up), back = 0.94 + 0.06 * up, shin = Math.exp(-(((t - 1.45) / 0.3) ** 2)) * Math.max(0, up) ** 6
      return [back * (1 + 0.03 * shin), back * (1 - 0.085 * knee + 0.03 * shin), back * (1 - 0.09 * knee + 0.04 * shin)]
    }))
    this.arms = pair(() => new Tube(ARM_T.length, 22, skin, [2, 5], (v, a) => {
      const t = ARM_T[Math.round(v * (ARM_T.length - 1))], elbow = Math.exp(-(((t - 1) / 0.07) ** 2)) * Math.max(0, Math.sin(a))
      return [1, 1 - 0.09 * elbow, 1 - 0.1 * elbow]
    }))
    this.shorts = pair(() => new Tube(SHORTS_T.length, 26, lycra, [40, 24]))
    this.socks = pair(() => new Tube(SOCK_T.length, 22, cotton, [26, 14]))
    this.trunk = own(new Tube(TRUNK_T.length, 32, new MeshStandardMaterial({ map: topMap(), roughness: 0.72 }), [1, 1]))
    this.watch = own(new Tube(8, 22, new MeshStandardMaterial({ color: '#16191b', roughness: 0.5 }), [1, 1]))

    const left = handGeometry(), right = left.clone()
    for (const at of [right.attributes.position, right.attributes.normal]) for (let i = 0; i < at.count; i++) at.setX(i, -at.getX(i))
    const ix = right.index!
    for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a) }
    const solid = (m: Mesh) => { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); return m }
    this.hands = [left, right].map((g) => solid(new Mesh(g, skin)))
    const leather = new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })
    this.shoes = [1, -1].map((s) => solid(new Mesh(shoeGeometry(s), leather)))
  }

  apply(p: Pose) {
    // Trunk
    for (let i = 0; i < TRUNK_T.length; i++) {
      const h = TRUNK_T[i], up = Math.max(0, h)
      spine(up, p.lean, c, T).add(p.hip)
      if (h < 0) c.y += h
      front.set(0, -T.z, T.y)
      this.trunk.ring(i, c, side.set(1, 0, 0), front, curve(TRUNK, h, 1), curve(TRUNK, h, 2), curve(TRUNK, h, 3))
    }
    this.trunk.finish()

    const [a, b, d, e, f] = this.j
    const plate = onPlate(p.lift, a)
    const ankleY = a.y, ankleZ = a.z
    for (const i of [0, 1]) {
      const s = i ? -1 : 1
      // ---- Leg ----
      a.copy(p.hip).setX(s * 0.088)
      d.set(s * 0.074, ankleY, ankleZ)
      // Knees fall slightly apart as they come up
      this.pole.set(s * 0.13, 1, 0.1)
      bend(a, d, THIGH, SHIN, this.pole, b)
      side.crossVectors(dir.subVectors(d, a), this.pole).normalize()
      const x = this.x.copy(side)
      // The shin goes on into the shoe
      e.set(d.x, d.y - 0.05 * Math.cos(plate.angle), d.z + 0.05 * Math.sin(plate.angle) + 0.03)
      const joints = this.j, bends = [0, 0.085, 0.05]
      const flex = smooth((LEG - a.distanceTo(d)) / 0.5)
      const draw = (tube: Tube, ts: number[], grow: (k: number) => number) => {
        ts.forEach((t, k) => {
          along(joints, bends, t)
          front.crossVectors(x, T)
          const g = grow(k), cap = Math.exp(-(((t - 0.985) / 0.1) ** 2)) * flex
          tube.ring(k, c, x, front, curve(LEG_SHAPE, Math.min(2, t), 1) * (1 + 0.03 * cap) + g, curve(LEG_SHAPE, Math.min(2, t), 2) + 0.018 * cap + g, curve(LEG_SHAPE, Math.min(2, t), 3) * (1 - 0.25 * cap) + g)
        })
        tube.finish()
      }
      draw(this.legs[i], LEG_T, () => 0)
      draw(this.shorts[i], SHORTS_T, (k) => (k === SHORTS_T.length - 1 ? -0.004 : 0.0025 - (k > 9 ? 0.001 : 0)))
      draw(this.socks[i], SOCK_T, (k) => (k === 0 ? -0.004 : k < 3 ? 0.0035 : 0.0025))
      this.shoes[i].position.set(s * 0.074, plate.y, -plate.z)
      this.shoes[i].rotation.x = -plate.angle

      // ---- Arm ----
      const w = b
      shoulder(s, p.hip, p.lean, a)
      // Elbows hang when the arm is long and go out to the side as the hands come in
      const bent = smooth((REACH - a.distanceTo(p.grip[i])) / 0.3)
      this.pole.set(s * mix(0.85, 0.8, bent), -0.62, -0.25)
      // The wrist meets the handle half way: part of its turn comes from the hand, part from the fingers.
      let turn = p.yaw[i] * 0.6
      for (let n = 0; n < 3; n++) {
        const pitch = 0.1 + p.drop * 0.3
        this.z.set(Math.sin(turn) * Math.cos(pitch), Math.sin(pitch), Math.cos(turn) * Math.cos(pitch))
        this.x.set(Math.cos(p.yaw[i]), p.rise[i], -Math.sin(p.yaw[i])).multiplyScalar(0.55).add(dir.set(Math.cos(turn), p.rise[i], -Math.sin(turn)).multiplyScalar(0.45))
        this.x.addScaledVector(this.z, -this.x.dot(this.z)).normalize()
        this.y.crossVectors(this.z, this.x)
        w.copy(p.grip[i]).addScaledVector(this.z, -PALM).addScaledVector(this.y, 0.007)
        bend(a, w, UPPER, FORE, this.pole, d)
        dir.subVectors(w, d)
        turn = mix(p.yaw[i], Math.atan2(dir.x, dir.z), 0.55)
      }
      const hand = this.hands[i]
      hand.position.copy(p.grip[i])
      hand.matrix.makeBasis(this.x, this.y, this.z)
      hand.quaternion.setFromRotationMatrix(hand.matrix)
      // Joints in order: collarbone, shoulder, elbow, wrist, middle of the palm
      const elbow = p1.copy(d), wrist = p0.copy(w)
      side.crossVectors(dir.subVectors(wrist, a), this.pole).normalize()
      f.copy(wrist).addScaledVector(this.z, 0.04)
      e.copy(wrist)
      d.copy(elbow)
      b.copy(a)
      a.x -= s * 0.09
      a.z -= 0.03
      const roll = this.pole.copy(side), arm = this.arms[i]
      const frame = (t: number) => {
        along(joints, [0, 0.045, 0.07, 0.035], t + 1)
        side.copy(roll).lerp(this.x, smooth((t - 1.15) / 0.75))
        side.addScaledVector(T, -side.dot(T)).normalize()
        front.crossVectors(side, T)
      }
      ARM_T.forEach((t, k) => {
        frame(t)
        arm.ring(k, c, side, front, curve(ARM_SHAPE, t, 1), curve(ARM_SHAPE, t, 2), curve(ARM_SHAPE, t, 3))
      })
      arm.finish()
      if (!i) {
        range(1.79, 1.87, 8).forEach((t, k) => {
          frame(t)
          const g = k === 0 || k === 7 ? -0.002 : 0.0035
          this.watch.ring(k, c, side, front, curve(ARM_SHAPE, t, 1) + g, curve(ARM_SHAPE, t, 2) + g, curve(ARM_SHAPE, t, 3) + g + (g > 0 && k > 1 && k < 6 ? 0.004 : 0))
        })
        this.watch.finish()
      }
    }
    // The head stays level, tipped back just enough to see over the knees.
    spine(SHOULDER, p.lean * 0.9, this.eye).add(p.hip)
    this.eye.y += 0.24
    this.eye.z += 0.005
  }
}
