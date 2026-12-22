import { Vector3 } from 'three'

export const WATER_Y = -0.6
export const DOCK_Y = -0.22
export const LANE_X = 5.2
export const START_Z = 30
export const RACE_M = 250
export const MOORED = { x: 2.35, z: 18.5 }

/** Mutable per-frame state. Kept out of React on purpose: it changes 60 times a second. */
export const game = {
  player: { pos: new Vector3(0, 0, -7), heading: 0, speed: 0, phase: 0 },
  boat: {
    x: MOORED.x, z: MOORED.z, heading: 0, v: 0, roll: 0, rollV: 0,
    /** 0 = tied up with oars folded, 1 = ready to row */
    ready: 0,
    stage: 'recovery' as 'drive' | 'recovery',
    /** Progress through the current stage, 0..1. Recovery holds at 1 until the next stroke. */
    t: 1, held: 0, power: 0,
    rate: 0, lastStroke: 0, streak: 0, strokes: 0,
    race: null as null | number, best: null as null | number, finished: null as null | number,
    note: '', noteAt: -9, quality: 0,
  },
  cam: { yaw: 0, pitch: 0.24, lastDrag: -9 },
  time: 0,
}

try {
  const b = Number(localStorage.getItem('best250'))
  if (b > 0) game.boat.best = b
} catch { /* storage can be unavailable; the best time is just not remembered */ }

// ---- Where you can walk -------------------------------------------------

type Box = { x0: number; x1: number; z0: number; z1: number; y1: number }
const b = (x0: number, x1: number, z0: number, z1: number, y1 = 4): Box => ({ x0, x1, z0, z1, y1 })

/** Boathouse interior is x -6..6, z -12..4, with the doors at z = 4. */
export const solids: Box[] = [
  b(-6.2, -6, -12.2, 4.2), b(6, 6.2, -12.2, 4.2), b(-6.2, 6.2, -12.2, -12),
  b(-6.2, -2.6, 4, 4.2), b(2.6, 6.2, 4, 4.2),
  b(-6, -3.7, -10.6, 1.9, 0.1),   // scull racks (low y1: the camera may look over them)
  b(4.85, 6, -3.6, -1.4, 0.8),    // desk
  b(3.7, 4.7, -9.6, -6.9, 0.5),   // erg
  b(4.9, 6, -11.6, -10.4, 0.9),   // cabinet
  b(-13, -5.4, 6.7, 7.9, 0.8),    // scull on trestles
  b(9.2, 9.6, 8.2, 8.6, 0.5),     // flagpoles
  b(13, 13.4, 8.2, 8.6, 0.5),
  b(-18.6, -10.2, -7.7, 3.7, 4),  // clubhouse and porch
  b(-8.6, -7.3, 5.2, 6, 0.5),     // club flag
]
const walkable: Box[] = [b(-14, 14, -16, 10.9), b(-1.5, 1.5, 10, 24.7)]

const R = 0.32
export function canStand(x: number, z: number) {
  if (!walkable.some((w) => x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1)) return false
  return !solids.some((s) => x > s.x0 - R && x < s.x1 + R && z > s.z0 - R && z < s.z1 + R)
}

export function groundY(z: number) {
  if (z < 11) return 0
  return z > 13 ? DOCK_Y : DOCK_Y * ((z - 11) / 2)
}

/** Longest distance the camera can sit from `from` along `dir` before it hits a wall. */
export function cameraReach(from: Vector3, dir: Vector3, max: number) {
  let best = max
  for (const s of solids) {
    let t0 = 0
    let t1 = best
    const slab = (o: number, d: number, lo: number, hi: number) => {
      if (Math.abs(d) < 1e-6) return o > lo && o < hi
      const a = (lo - o) / d
      const c = (hi - o) / d
      t0 = Math.max(t0, Math.min(a, c))
      t1 = Math.min(t1, Math.max(a, c))
      return t0 < t1
    }
    if (slab(from.x, dir.x, s.x0 - 0.2, s.x1 + 0.2) && slab(from.z, dir.z, s.z0 - 0.2, s.z1 + 0.2) && slab(from.y, dir.y, 0, s.y1)) best = Math.min(best, t0)
  }
  return Math.max(0.5, best)
}
