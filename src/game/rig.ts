import { club } from '../site'
import {
  BoxGeometry, CapsuleGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3,
} from 'three'

/**
 * A small procedural character. A pose only says where the hips, hands and feet are;
 * knees and elbows are solved from that. The same body can then walk, sit and row,
 * and its hands always stay on the oar handles.
 * Local space: +z is forward, +x is the character's left.
 */
export type Pose = { hip: Vector3; lean: number; hands: [Vector3, Vector3]; feet: [Vector3, Vector3]; toes: number; look: number; elbowOut: number }

// Proportions of someone 2.06 m (6 ft 9) tall.
const THIGH = 0.525
const SHIN = 0.525
const TORSO = 0.6
const ARM = 0.355

export const newPose = (): Pose => ({
  hip: new Vector3(0, 1.1, 0), lean: 0, toes: 0, look: 0, elbowOut: 0.3,
  hands: [new Vector3(0.29, 1.03, 0), new Vector3(-0.29, 1.03, 0)],
  feet: [new Vector3(0.1, 0.08, 0), new Vector3(-0.1, 0.08, 0)],
})

export function mixPose(out: Pose, to: Pose, k: number) {
  out.hip.lerp(to.hip, k)
  out.lean += (to.lean - out.lean) * k
  out.toes += (to.toes - out.toes) * k
  out.look += (to.look - out.look) * k
  out.elbowOut += (to.elbowOut - out.elbowOut) * k
  for (const i of [0, 1]) {
    out.hands[i].lerp(to.hands[i], k)
    out.feet[i].lerp(to.feet[i], k)
  }
}

export function walkPose(p: Pose, phase: number, speed: number, time: number) {
  const s = Math.min(1, speed / 2.2)
  const run = Math.max(0, Math.min(1, (speed - 2.6) / 2))
  p.hip.set(0, 1.09 - 0.03 * s - 0.03 * run + Math.abs(Math.cos(phase)) * 0.035 * s + Math.sin(time * 1.8) * 0.004, 0)
  p.lean = 0.05 * s + 0.16 * run
  p.look = 0
  p.toes = 0
  p.elbowOut = 0.25
  for (const i of [0, 1]) {
    const q = phase + i * Math.PI
    const side = i ? -1 : 1
    p.feet[i].set(side * 0.1, 0.08 + Math.max(0, Math.cos(q)) * (0.13 + 0.12 * run) * s, Math.sin(q) * (0.4 + 0.14 * run) * s)
    p.hands[i].set(side * (0.29 - 0.05 * run), 1.04 + 0.24 * run + Math.abs(Math.sin(q)) * 0.05 * s, 0.03 - Math.sin(q) * (0.26 + 0.08 * run) * s)
  }
}

export function sitPose(p: Pose, time: number) {
  p.hip.set(0, 0.56, 0)
  p.lean = 0.1
  p.look = 0.05
  p.toes = 0
  p.elbowOut = 0.35
  for (const i of [0, 1]) {
    const side = i ? -1 : 1
    p.feet[i].set(side * 0.14, 0.08, 0.5)
    p.hands[i].set(side * 0.13, 0.8 + Math.max(0, Math.sin(time * 13 + i * 2.4)) * 0.012, 0.46)
  }
}

const mat = (color: string, rough = 0.85) => new MeshStandardMaterial({ color, roughness: rough })
const UP = new Vector3(0, 1, 0)
const dir = new Vector3()
const perp = new Vector3()

function bend(a: Vector3, c: Vector3, l1: number, l2: number, pole: Vector3, mid: Vector3, end: Vector3) {
  dir.subVectors(c, a)
  const d = Math.min(dir.length(), l1 + l2 - 0.002)
  dir.normalize()
  end.copy(a).addScaledVector(dir, d)
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x))
  perp.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize()
  mid.copy(a).addScaledVector(dir, x).addScaledVector(perp, h)
}

function span(m: Mesh, a: Vector3, b2: Vector3) {
  m.position.addVectors(a, b2).multiplyScalar(0.5)
  dir.subVectors(b2, a).normalize()
  m.quaternion.setFromUnitVectors(UP, dir)
}

export class Rig {
  group = new Group()
  private limb: Record<string, Mesh[]> = {}
  private torso = new Group()
  private head = new Group()
  private pelvis: Mesh
  private mid = new Vector3()
  private end = new Vector3()
  private pole = new Vector3()
  private sh = new Vector3()
  private hp = new Vector3()
  private q = new Quaternion()

  constructor() {
    const suit = mat(club.green)
    const shorts = mat(club.black)
    const white = mat(club.white)
    const accent = mat(club.yellow)
    const skin = mat('#e3a981')
    const hair = mat('#5b3a24')
    const add = (geo: ConstructorParameters<typeof Mesh>[0], m: MeshStandardMaterial, parent: Group = this.group) => {
      const o = new Mesh(geo, m)
      o.castShadow = true
      parent.add(o)
      return o
    }
    const pair = (name: string, geo: ConstructorParameters<typeof Mesh>[0], m: MeshStandardMaterial) => { this.limb[name] = [add(geo, m), add(geo, m)] }
    pair('thigh', new CapsuleGeometry(0.078, THIGH - 0.06, 4, 12), shorts)
    pair('shin', new CapsuleGeometry(0.055, SHIN - 0.05, 4, 12), skin)
    pair('sock', new CylinderGeometry(0.06, 0.055, 0.13, 12), white)
    pair('upper', new CapsuleGeometry(0.056, ARM - 0.05, 4, 12), suit)
    pair('fore', new CapsuleGeometry(0.042, ARM - 0.04, 4, 12), skin)
    pair('hand', new SphereGeometry(0.05, 12, 10), skin)
    const shoe = new BoxGeometry(0.1, 0.09, 0.27)
    shoe.translate(0, -0.03, 0.06)
    pair('shoe', shoe, accent)
    this.pelvis = add(new SphereGeometry(0.155, 16, 12), shorts)
    this.pelvis.scale.set(1.12, 0.85, 0.85)

    const chest = add(new CylinderGeometry(0.2, 0.145, TORSO - 0.06, 18), suit, this.torso)
    chest.position.y = TORSO / 2 - 0.01
    chest.scale.z = 0.62
    const band = add(new CylinderGeometry(0.196, 0.185, 0.1, 18), shorts, this.torso)
    band.position.y = 0.41
    band.scale.set(1.02, 1, 0.65)
    const stripe = add(new CylinderGeometry(0.19, 0.186, 0.03, 18), accent, this.torso)
    stripe.position.y = 0.41
    stripe.scale.set(1.04, 1, 0.67)
    const yoke = add(new SphereGeometry(0.2, 18, 10), suit, this.torso)
    yoke.position.y = TORSO - 0.04
    yoke.scale.set(1.02, 0.36, 0.62)
    for (const s of [1, -1]) {
      const cap = add(new SphereGeometry(0.068, 12, 10), suit, this.torso)
      cap.position.set(s * 0.2, TORSO - 0.03, 0)
    }
    const neck = add(new CylinderGeometry(0.052, 0.06, 0.12, 12), skin, this.torso)
    neck.position.y = TORSO + 0.06
    this.torso.add(this.head)
    this.head.position.y = TORSO + 0.2
    this.group.add(this.torso)
    const skull = add(new SphereGeometry(0.122, 20, 16), skin, this.head)
    skull.scale.set(0.92, 1.12, 1)
    const mop = add(new SphereGeometry(0.128, 20, 12, 0, 7, 0, 1.75), hair, this.head)
    mop.position.set(0, 0.012, -0.014)
    mop.rotation.x = -0.42
    const cap = add(new SphereGeometry(0.143, 24, 12, 0, 7, 0, 1.42), white, this.head)
    cap.position.y = 0.03
    cap.rotation.x = -0.1
    const visor = add(new CylinderGeometry(0.1, 0.1, 0.014, 18, 1, false, -Math.PI / 2, Math.PI), accent, this.head)
    visor.position.set(0, 0.062, 0.1)
    visor.rotation.x = 0.16
    for (const s of [1, -1]) {
      const eye = add(new SphereGeometry(0.014, 8, 8), mat('#22303a', 0.3), this.head)
      eye.position.set(s * 0.042, 0.012, 0.115)
      const ear = add(new SphereGeometry(0.026, 8, 8), skin, this.head)
      ear.position.set(s * 0.112, -0.005, 0)
    }
    const nose = add(new SphereGeometry(0.018, 8, 8), skin, this.head)
    nose.position.set(0, -0.018, 0.124)
  }

  apply(p: Pose) {
    this.torso.visible = false // you look out from inside it
    this.pelvis.position.copy(p.hip)
    this.torso.position.copy(p.hip)
    this.torso.rotation.x = p.lean
    this.head.rotation.x = -p.lean * 0.8 + p.look
    this.q.setFromAxisAngle(this.pole.set(1, 0, 0), p.lean)
    for (const i of [0, 1]) {
      const side = i ? -1 : 1
      this.sh.set(side * 0.21, TORSO - 0.04, 0).applyQuaternion(this.q).add(p.hip)
      this.pole.set(side * p.elbowOut, -0.8, -0.55)
      bend(this.sh, p.hands[i], ARM, ARM, this.pole, this.mid, this.end)
      span(this.limb.upper[i], this.sh, this.mid)
      span(this.limb.fore[i], this.mid, this.end)
      this.limb.hand[i].position.copy(this.end)
      this.hp.copy(p.hip)
      this.hp.x += side * 0.09
      this.pole.set(side * 0.12, 0.5, 1)
      bend(this.hp, p.feet[i], THIGH, SHIN, this.pole, this.mid, this.end)
      span(this.limb.thigh[i], this.hp, this.mid)
      span(this.limb.shin[i], this.mid, this.end)
      const sock = this.limb.sock[i]
      sock.quaternion.copy(this.limb.shin[i].quaternion)
      sock.position.copy(this.end).addScaledVector(this.pole.subVectors(this.mid, this.end).normalize(), 0.08)
      this.limb.shoe[i].position.copy(this.end)
      this.limb.shoe[i].rotation.x = p.toes
    }
  }
}
