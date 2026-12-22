import { Vector3 } from 'three'
import type { Pose } from './rig'
import { INBOARD } from './Scull'
import { heightAt } from './assets'
import { LANE_X, MOORED, RACE_M, START_Z, WATER_Y, game } from './state'

export const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const rad = Math.PI / 180

/** Where the gate (oar pivot) sits, in boat space. */
export const GATE = { x: 0.8, y: 0.36, z: -0.15 }
export const SEAT_Y = 0.24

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

export type OarState = { angle: number; tilt: number; feather: number }
const oar: OarState = { angle: 0, tilt: 0, feather: 0 }

/** Oar position for this moment of the stroke, and the body that goes with it. */
export function rowPose(p: Pose): OarState {
  const b = game.boat
  const CATCH = 55 * rad, FINISH = -35 * rad
  let legs: number, back: number // 0 = compressed / leaning forward, 1 = finish position
  if (b.stage === 'drive') {
    const s = Math.min(1, b.t)
    oar.angle = mix(CATCH, FINISH, smooth(s))
    legs = smooth(s / 0.75)
    back = smooth((s - 0.3) / 0.6)
    const inWater = smooth(s / 0.1) * (1 - smooth((s - 0.9) / 0.1))
    oar.tilt = mix(0.09, 0.225, inWater)
    oar.feather = 1 - smooth((1 - s) / 0.08)
  } else {
    const r = b.t
    oar.angle = mix(FINISH, CATCH, smooth(r))
    legs = 1 - smooth((r - 0.3) / 0.7)
    back = 1 - smooth(r / 0.5)
    oar.tilt = 0.09
    oar.feather = 1 - smooth((r - 0.72) / 0.24)
  }
  if (b.ready < 1) {
    // Oars are folded along the boat at the dock; hands meet them as they swing out.
    const k = smooth(b.ready)
    oar.angle = mix(84 * rad, oar.angle, k)
    oar.tilt = mix(0.02, oar.tilt, k)
  }
  p.hip.set(0, SEAT_Y, mix(0.02, -0.57, legs))
  p.lean = mix(28, -20, back) * rad
  p.look = -0.04
  p.toes = -0.75
  p.elbowOut = 0.75
  for (const i of [0, 1]) {
    const side = i ? -1 : 1
    p.feet[i].set(side * 0.07, 0.2, 0.45)
    const c = Math.cos(oar.angle), s = Math.sin(oar.angle)
    // The rower faces the stern, so boat space is turned half way round.
    p.hands[i].set(side * (GATE.x - INBOARD * c), GATE.y + INBOARD * oar.tilt, -GATE.z + INBOARD * s)
  }
  return oar
}

const v = new Vector3()
export function oarDirection(side: number, o: OarState) {
  return v.set(side * Math.cos(o.angle), -o.tilt, Math.sin(o.angle)).normalize()
}
