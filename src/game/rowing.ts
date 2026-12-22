import { Vector3 } from 'three'
import { LEG, REACH, shoulder, type Pose } from './rig'
import { GATE, HEEL, INBOARD, SEAT_Y, onPlate } from './Scull'
import { mix, smooth } from './shapes'
import { heightAt } from './assets'
import { LANE_X, MOORED, RACE_M, START_Z, WATER_Y, game } from './state'

const rad = Math.PI / 180

/** Length of the recovery. A clean rhythm lets you row at a higher rate. */
export const recoveryTime = () => mix(1.5, 1.0, Math.min(1, game.boat.streak / 8))
const DRIVE = 0.72

/** One press of the stroke key. Quality depends on how close it is to the catch. */
export function stroke() {
  const b = game.boat
  if (b.ready < 1 || b.stage === 'drive') return
  const late = b.held
  const early = (1 - b.t) * recoveryTime()
  let q: number, note: string
  if (early > 0.6) return // still far up the slide: ignore, so mashing the key does nothing
  if (early > 0.2) { q = 0.4; note = 'Early' }
  else if (late <= 0.22) { q = 1; note = 'Clean' }
  else if (late <= 0.55) { q = 0.8; note = 'Good' }
  else { q = 0.7; note = b.strokes ? 'Late' : 'Go' }
  b.streak = q === 1 ? b.streak + 1 : q === 0.8 ? b.streak : Math.max(0, b.streak - 3)
  if (note === 'Early') b.rollV += (Math.random() > 0.5 ? 1 : -1) * 1.5
  b.quality = q
  b.note = note
  b.noteAt = game.time
  if (b.strokes) b.rate = 60 / Math.max(0.5, game.time - b.lastStroke)
  b.lastStroke = game.time
  b.strokes++
  b.stage = 'drive'
  b.power = q
  b.t = 0
  b.held = 0
}

export function stepBoat(dt: number, steer: number) {
  const b = game.boat
  if (b.ready < 1) {
    // Push off from the dock while the oars swing out.
    b.ready = Math.min(1, b.ready + dt / 1.5)
    const k = smooth(b.ready)
    b.x = mix(MOORED.x, LANE_X, k)
    b.z = mix(MOORED.z, MOORED.z + 1.5, k)
    return
  }
  if (b.stage === 'drive') {
    b.t += dt / DRIVE
    b.v += 4.7 * b.power * Math.sin(Math.PI * Math.min(1, b.t)) * dt
    if (b.t >= 1) { b.stage = 'recovery'; b.t = 0; b.held = 0 }
  } else if (b.t < 1) {
    b.t = Math.min(1, b.t + dt / recoveryTime())
  } else {
    b.held += dt
    if (b.held > 3) { b.rate = 0; b.streak = 0 }
  }
  b.v = Math.max(0, b.v - (0.05 * b.v + 0.047 * b.v * b.v) * dt)
  b.heading -= steer * (0.1 + 0.055 * b.v) * dt
  // You row with your back to the lane, so hands-off the boat finds its own way down the middle.
  if (!steer && Math.abs(b.heading) < 0.5 && Math.abs(b.x - LANE_X) < 9) b.heading += (Math.max(-0.12, Math.min(0.12, (LANE_X - b.x) * 0.03)) - b.heading) * Math.min(1, dt * 0.35 * b.v)

  b.rollV += (-b.roll * 26 - b.rollV * 3.2 - steer * b.v * 0.35) * dt
  b.roll += b.rollV * dt

  const px = b.x, pz = b.z
  b.x += Math.sin(b.heading) * b.v * dt
  b.z += Math.cos(b.heading) * b.v * dt
  // Dock, quay and shoreline
  if (Math.abs(b.x) < 4.6 && b.z < 29) {
    if (Math.abs(px) >= 4.6) { b.x = px; b.v *= 1 - 1.5 * dt } else { b.z = pz; b.v *= 0.9 }
  }
  if (b.z < 16 || b.z > 395) { b.z = Math.min(395, Math.max(16, b.z)); b.v *= 0.95 }
  if (heightAt(b.x + Math.sin(b.heading) * 3, b.z + Math.cos(b.heading) * 3) > WATER_Y - 0.25) { b.x = px; b.z = pz; b.v *= 0.9 }
  if (Math.abs(b.x) > 50) { b.x = Math.sign(b.x) * 50; b.v *= 0.95 }

  // The 250 m piece starts by itself when you cross the start line.
  const inLane = Math.abs(b.x - LANE_X) < 7.4
  if (pz < START_Z && b.z >= START_Z && inLane) { b.race = 0; b.finished = null }
  if (b.race !== null) {
    b.race += dt
    if (b.z < START_Z) b.race = null
    else if (b.z >= START_Z + RACE_M) {
      b.finished = inLane ? b.race : null
      b.race = null
      if (b.finished && (!b.best || b.finished < b.best)) {
        b.best = b.finished
        try { localStorage.setItem('best250', String(b.best)) } catch { /* not remembered, still shown */ }
      }
    }
  }
}

export function mooring() {
  Object.assign(game.boat, {
    x: MOORED.x, z: MOORED.z, heading: 0, v: 0, roll: 0, rollV: 0, ready: 0, stage: 'recovery', t: 1, held: 0,
    rate: 0, streak: 0, strokes: 0, race: null, finished: null, note: '',
  })
}

export type OarState = { angle: number; tilt: number }
type Stroke = { oars: [OarState, OarState]; feather: number }
const out: Stroke = { oars: [{ angle: 0, tilt: 0 }, { angle: 0, tilt: 0 }], feather: 0 }

/** How far along each part of the stroke is: 0 at the catch, 1 at the finish. */
const now = { legs: 0, back: 0, arms: 0, tilt: 0, feather: 0 }
/** The same, at the moment this stage began, so an early stroke carries on from wherever the body was. */
const from = { ...now }
let stage = ''

/** With reduced motion the rower only takes a half slide and barely swings. */
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const CARRY = 0.115, BURIED = 0.25
const FINISH = -40 * rad
/** Middle of the palm, measured from the gate. */
const HOLD = INBOARD - 0.042
/** The left gate is set higher and the right one lower, so the hands can pass over each other. */
export const GATE_STEP = 0.011
const heel = new Vector3(), s0 = new Vector3(), hand = new Vector3()

const gripAt = (side: number, angle: number, tilt: number, to: Vector3) => {
  const d = HOLD / Math.hypot(1, tilt)
  return to.set(side * (GATE.x - d * Math.cos(angle)), GATE.y + side * GATE_STEP + d * tilt, -GATE.z + d * Math.sin(angle))
}

/** Body and oars for this moment of the stroke. The rower moves first and the hands take the oars along. */
export function rowPose(p: Pose): Stroke {
  const b = game.boat
  if (stage !== b.stage) { Object.assign(from, now); stage = b.stage }
  if (b.stage === 'drive') {
    // Legs, then back, then arms. The blades go in at once and come out as the hands reach the body.
    const s = Math.min(1, b.t)
    now.legs = mix(from.legs, 1, smooth(s / 0.78))
    now.back = mix(from.back, 1, smooth((s - 0.14) / 0.72))
    now.arms = mix(from.arms, 1, smooth((s - 0.42) / 0.58))
    now.tilt = mix(mix(from.tilt, BURIED, smooth(s / 0.12)), CARRY, smooth((s - 0.84) / 0.13))
    now.feather = Math.max(from.feather * (1 - smooth(s / 0.08)), smooth((s - 0.94) / 0.06))
  } else {
    // Hands away, body over, then up the slide. The blades turn square before the catch.
    const r = b.t
    now.arms = 1 - smooth(r / 0.3)
    now.back = 1 - smooth((r - 0.1) / 0.4)
    now.legs = 1 - smooth((r - 0.28) / 0.72)
    now.tilt = CARRY
    now.feather = 1 - smooth((r - 0.7) / 0.24)
  }
  const legs = calm ? mix(0.45, 1, now.legs) : now.legs, back = calm ? mix(0.3, 0.8, now.back) : now.back

  p.lift = 0.26 * (1 - smooth(legs / 0.5))
  onPlate(p.lift, heel)
  // Seat positions with the shins upright and with the legs down
  const y = SEAT_Y + 0.095, long = heel.z - Math.sqrt(LEG * LEG - (y - heel.y) ** 2), short = -HEEL.z - 0.42
  p.hip.set(0, y, mix(short, long, legs))
  p.lean = mix(18, -21, back) * rad
  p.drop = now.feather

  // The furthest the arms can reach from here
  shoulder(1, p.hip, p.lean, s0)
  let lo = -1.2, hi = 1.35
  for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (gripAt(1, m, now.tilt, hand).distanceTo(s0) < REACH) lo = m; else hi = m }
  const pulled = mix(lo, FINISH, now.arms)
  // Folded along the boat at the dock, with the blades lying on the boards. The hands meet them as they swing out.
  const k = smooth(b.ready), held = smooth((b.ready - 0.5) / 0.45)
  const angle = mix(82 * rad, pulled, k), tilt = mix(-0.06, now.tilt, k)
  // The handles overlap in the middle: left over right, and a little ahead of it.
  const cross = smooth(1 - Math.abs(angle) / 0.62) * k
  for (const i of [0, 1]) {
    const side = i ? -1 : 1, o = out.oars[i]
    o.angle = angle + side * 0.042 * cross
    o.tilt = tilt + side * 0.014 * cross
    gripAt(side, o.angle, o.tilt, p.grip[i])
    if (held < 1) p.grip[i].lerp(hand.set(side * 0.13, 0.6, p.hip.z + 0.4), 1 - held)
    p.yaw[i] = side * o.angle * held
    p.rise[i] = -side * o.tilt * held
  }
  out.feather = now.feather * k
  return out
}

const v = new Vector3()
/** Direction from the gate to the blade in boat space, for the oar on `side` (+1 is the rower's right). */
export const oarDirection = (side: number, o: OarState) => v.set(side * Math.cos(o.angle), -o.tilt, Math.sin(o.angle)).normalize()
