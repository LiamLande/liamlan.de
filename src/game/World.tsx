import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { DirectionalLight, Group, InstancedMesh, MeshStandardMaterial, Object3D, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { useStore } from '../store'
import { Boathouse, SCREEN } from './Boathouse'
import { Landscape } from './Landscape'
import { HAZE, HAZE_DENSITY, SUN } from './light'
import { GATE, Hull, OUTBOARD, makeOar } from './Scull'
import { attachInput, input, isRunning } from './input'
import { Rig, newPose } from './rig'
import { GATE_STEP, mooring, oarDirection, rowPose, stepBoat, stroke } from './rowing'
import { mix, paint, smooth } from './shapes'
import { DOCK_Y, WATER_Y, canStand, game, groundY } from './state'

const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const X = new Vector3(1, 0, 0), UP = new Vector3(0, 1, 0)
/** Eye height of someone 2.06 m tall. */
const EYE = 1.92
/** In the boat the view is wide and tipped down, so hands, knees, stern and lake all fit. */
const ROW_PITCH = 0.5
const ROW_FOV = 74, ROW_FOV_TALL = 84

/** The little stroke meter on the rigger: split on top, rate and time below. */
function makeMeter() {
  const face = paint(176, 104, () => {})
  const c = (face.image as HTMLCanvasElement).getContext('2d')!
  const material = new MeshStandardMaterial({ map: face, roughness: 0.25 })
  let shown = ''
  const show = (split: string, rate: string, time: string) => {
    if (shown === split + rate + time) return
    shown = split + rate + time
    c.fillStyle = '#a9b3a0'
    c.fillRect(0, 0, 176, 104)
    c.fillStyle = '#171d18'
    c.font = '700 58px "Familjen Grotesk Variable", sans-serif'
    c.textAlign = 'center'
    c.fillText(split, 88, 52)
    c.font = '600 34px "Familjen Grotesk Variable", sans-serif'
    c.textAlign = 'left'
    c.fillText(rate, 12, 94)
    c.textAlign = 'right'
    c.fillText(time, 164, 94)
    face.needsUpdate = true
  }
  show('-:--', '--', '0:00')
  return { material, show }
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function World() {
  const { camera, gl, setDpr } = useThree()
  const sun = useRef<DirectionalLight>(null)
  const boat = useRef<Group>(null)
  const rings = useRef<InstancedMesh>(null)
  const rig = useMemo(() => new Rig(), [])
  const oars = useMemo(() => [makeOar(1, undefined, true), makeOar(-1, undefined, true)], [])
  const seat = useRef<Group>(null)
  const meter = useMemo(makeMeter, [])
  const r = useMemo(() => ({
    pose: newPose(), fov: (camera as PerspectiveCamera).fov, near: false, look: new Vector3(0, 2.4, 6), eye: new Vector3(), want: new Vector3(), dir: new Vector3(),
    tmp: new Vector3(), q: new Quaternion(), mode: 'intro', since: 0, slow: 0, level: 0, seen: { strokes: 0, use: 0, reset: 0 }, o: new Object3D(),
    puddles: Array.from({ length: 24 }, () => ({ x: 0, z: 0, age: 99 })), ahead: 0, next: 0, wasDrive: false,
    from: new Vector3(), fromLook: new Vector3(),
  }), [])

  useEffect(() => attachInput(gl.domElement), [gl])
  useEffect(() => {
    camera.position.set(-5.5, 2.7, 33)
    camera.lookAt(0, 2.4, 6)
    game.cam.yaw = 0
  }, [camera])
  useEffect(() => { if (import.meta.env.DEV) Object.assign(window, { __game: game, __store: useStore, __input: input, __rig: rig }) }, [rig])

  // Runs before the lake draws its mirror image, so both use the same camera.
  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 20)
    // On slow devices, give up resolution first and then shadows.
    r.slow += ((delta > 1 / 38 ? 1 : 0) - r.slow) * 0.02
    if (r.slow > 0.7 && r.level < 2 && game.time > 3) {
      r.level++
      r.slow = 0
      if (r.level === 1) setDpr(1)
      else { gl.shadowMap.autoUpdate = false; setDpr(0.8) }
    }
    game.time += dt
    const store = useStore.getState()
    const { player, boat: b, cam } = game
    const mode = store.mode

    if (mode !== r.mode) {
      // Arriving somewhere new
      if (mode === 'sit') { r.from.copy(camera.position); r.fromLook.copy(r.look) }
      if (mode === 'row') { cam.yaw = 0; cam.pitch = ROW_PITCH; mooring() }
      if (mode === 'walk' && r.mode === 'row') { mooring(); player.pos.set(1, DOCK_Y, 18); player.heading = -Math.PI / 2; player.speed = 0; cam.yaw = Math.PI; cam.pitch = 0.02 }
      if (mode === 'walk' && (r.mode === 'computer' || r.mode === 'sit')) { player.pos.set(3.6, 0, -2.2); player.heading = -0.9; cam.yaw = 0.5; cam.pitch = 0.04 }
      r.mode = mode
      r.since = 0
      r.seen = { strokes: input.strokes, use: input.use, reset: input.reset }
    }
    r.since += dt
    const used = input.use !== r.seen.use
    const strokes = input.strokes - r.seen.strokes
    const resets = input.reset !== r.seen.reset
    r.seen = { strokes: input.strokes, use: input.use, reset: input.reset }

    // ---- On foot ----
    let prompt: typeof store.prompt = null
    if (mode === 'walk') {
      const mx = input.x + input.stick.x, my = input.y + input.stick.y
      const push = Math.min(1, Math.hypot(mx, my))
      const top = isRunning() || Math.hypot(input.stick.x, input.stick.y) > 0.95 ? 5 : 2.5
      player.speed += (push * top - player.speed) * Math.min(1, dt * 9)
      if (push > 0.08) {
        const dx = Math.sin(cam.yaw) * my - Math.cos(cam.yaw) * mx
        const dz = Math.cos(cam.yaw) * my + Math.sin(cam.yaw) * mx
        const want = Math.atan2(dx, dz)
        player.heading += angleTo(player.heading, want) * Math.min(1, dt * 11)
      }
      cam.yaw -= input.turn * 1.9 * dt
      const nx = player.pos.x + Math.sin(player.heading) * player.speed * dt
      const nz = player.pos.z + Math.cos(player.heading) * player.speed * dt
      const x0 = player.pos.x, z0 = player.pos.z
      if (canStand(nx, player.pos.z)) player.pos.x = nx
      if (canStand(player.pos.x, nz)) player.pos.z = nz
      const moved = Math.hypot(player.pos.x - x0, player.pos.z - z0) / Math.max(dt, 1e-4)
      player.speed = Math.min(player.speed, moved + 0.6)
      player.pos.y = groundY(player.pos.z)
      player.phase += dt * (player.speed * 2.05 + (player.speed > 0.2 ? 1.2 : 0))
      if (Math.hypot(player.pos.x - 4.1, player.pos.z + 2.5) < 1.7) prompt = { id: 'desk', label: 'Sit down at the computer' }
      else if (player.pos.z > 15 && player.pos.z < 22 && player.pos.x > -0.9) prompt = { id: 'boat', label: 'Take the scull out' }
      if (used && prompt) store.set({ mode: prompt.id === 'desk' ? 'sit' : 'row' })
    }

    // ---- In the scull ----
    if (mode === 'row') {
      if (strokes > 0) stroke()
      stepBoat(dt, Math.max(-1, Math.min(1, input.x + input.turn + input.steer)))
      const near = b.ready >= 1 && b.v < 2 && b.z < 30 && Math.abs(b.x) < 11
      if (near && r.since > 3) prompt = { id: 'leaveBoat', label: 'Get out at the dock' }
      if (resets || (used && near && r.since > 3)) store.set({ mode: 'walk' })
    }
    if (prompt?.id !== store.prompt?.id && useStore.getState().mode === mode) store.set({ prompt })

    // ---- Boat and oars ----
    const oar = rowPose(r.pose)
    const g = boat.current!
    g.position.set(b.x, WATER_Y + Math.sin(game.time * 1.3) * 0.012 + Math.min(0.03, b.v * 0.004), b.z)
    g.rotation.set(-0.004 * b.v + Math.sin(game.time * 0.9) * 0.003, b.heading, b.roll + Math.sin(game.time * 1.1) * 0.008, 'YXZ')
    const driving = b.stage === 'drive'
    oars.forEach((o, i) => {
      // The rower faces the stern, so their left hand holds the oar on the -x side.
      const side = i ? -1 : 1, held = oar.oars[i ? 0 : 1]
      o.group.position.set(side * GATE.x, GATE.y - side * GATE_STEP, GATE.z)
      o.group.quaternion.setFromUnitVectors(r.tmp.copy(X).multiplyScalar(side), oarDirection(side, held))
      o.blade.rotation.x = oar.feather * Math.PI * 0.47
      // Leave a puddle where each blade comes out.
      if (mode === 'row' && r.wasDrive && !driving) {
        const d = oarDirection(side, held)
        r.tmp.set(side * GATE.x + d.x * OUTBOARD, 0, GATE.z + d.z * OUTBOARD).applyAxisAngle(r.dir.set(0, 1, 0), b.heading)
        r.puddles[r.next++ % r.puddles.length] = { x: b.x + r.tmp.x, z: b.z + r.tmp.z, age: 0 }
      }
    })
    r.wasDrive = driving
    r.puddles.forEach((p, i) => {
      p.age += dt
      const s = p.age > 7 ? 0 : 0.25 + p.age * 0.24
      r.o.position.set(p.x, WATER_Y + 0.012, p.z)
      r.o.rotation.x = -Math.PI / 2
      r.o.scale.set(s, s, s * (1 - p.age / 7))
      r.o.updateMatrix()
      rings.current!.setMatrixAt(i, r.o.matrix)
    })
    rings.current!.instanceMatrix.needsUpdate = true

    // ---- Body ----
    // The seat is part of the boat, so the rower takes the boat's exact position and roll.
    seat.current!.position.z = -r.pose.hip.z
    rig.group.visible = mode === 'row'
    if (mode === 'row') {
      rig.group.position.copy(g.position)
      rig.group.quaternion.copy(g.quaternion).multiply(r.q.setFromAxisAngle(UP, Math.PI))
      rig.apply(r.pose)
      if (Math.floor(game.time * 2) !== Math.floor((game.time - dt) * 2)) meter.show(b.v > 0.8 ? clock(500 / b.v) : '-:--', b.rate ? String(Math.round(b.rate)) : '--', clock(b.race ?? b.finished ?? 0))
    }

    // ---- Camera ----
    const lens = camera as PerspectiveCamera
    const portrait = lens.aspect < 0.9
    const fov = mode === 'row' ? mix(ROW_FOV, r.fov, r.ahead * 0.5) + (portrait ? ROW_FOV_TALL - ROW_FOV : 0) : r.fov
    if (Math.abs(lens.fov - fov) > 0.01) {
      lens.fov += (fov - lens.fov) * Math.min(1, dt * 6)
      lens.updateProjectionMatrix()
    }
    if (mode === 'intro') {
      const t = calm ? 0 : game.time
      r.want.set((portrait ? -2.5 : -6.5) + Math.sin(t * 0.12) * 1.6, 2.5 + Math.sin(t * 0.17) * 0.3, portrait ? 40 : 32)
      r.eye.set(portrait ? 0.4 : -3, portrait ? 1 : 1.5, 6)
      camera.position.lerp(r.want, Math.min(1, dt * 2))
      r.look.lerp(r.eye, Math.min(1, dt * 2))
    } else if (mode === 'sit' || mode === 'computer') {
      const k = calm ? 1 : Math.min(1, r.since / 2)
      const fit = Math.tan((r.fov * Math.PI) / 360)
      const dist = Math.min(SCREEN.h / 2 / fit, SCREEN.w / 2 / (fit * lens.aspect)) * 0.98
      const e = smooth(k)
      // Swing over the shoulder first, then push in to the glass.
      r.want.set(3.2, 1.75, -2.1).lerp(r.eye.set(SCREEN.x - dist, SCREEN.y, SCREEN.z), smooth((k - 0.35) / 0.65))
      camera.position.lerpVectors(r.from, r.want, smooth(k / 0.6))
      r.look.lerpVectors(r.fromLook, r.eye.set(SCREEN.x, SCREEN.y, SCREEN.z), e)
      if (k >= 1 && mode === 'sit') store.set({ mode: 'computer', prompt: null })
    } else {
      // You see through the rower's eyes, both on foot and in the boat.
      const inBoat = mode === 'row'
      let yaw = cam.yaw
      if (inBoat) {
        // A sculler sits with their back to the bow, and looks over a shoulder to see ahead.
        if (game.time - cam.lastDrag > 2.5) { cam.yaw += angleTo(cam.yaw, 0) * dt * 1.4; cam.pitch += (ROW_PITCH - cam.pitch) * dt * 1.4 }
        r.ahead += (Number(input.ahead) - r.ahead) * Math.min(1, dt * 7)
        yaw += b.heading + Math.PI + r.ahead * 2.9
        // Turning to look ahead takes the head out over the shoulder.
        r.want.copy(rig.eye).applyQuaternion(rig.group.quaternion).add(rig.group.position)
      } else {
        const bob = calm ? 0 : Math.min(1, player.speed / 2.5)
        r.want.copy(player.pos)
        r.want.y += EYE + Math.abs(Math.cos(player.phase)) * 0.035 * bob
      }
      const pitch = mix(cam.pitch, 0.1, r.ahead)
      r.dir.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      // Ease in after a change of scene, then stay locked to the head.
      const k = calm || r.since > 1.4 ? 1 : 1 - Math.exp(-dt * (2.5 + 20 * r.since * r.since))
      camera.position.lerp(r.want, k)
      r.look.lerp(r.eye.copy(r.want).add(r.dir), k)
    }
    camera.lookAt(r.look)

    // Keep the shadow area centred on what you are looking at.
    const focus = mode === 'row' ? g.position : mode === 'intro' ? r.tmp.set(0, 0, 8) : player.pos
    sun.current!.target.position.copy(focus)
    sun.current!.position.copy(focus).addScaledVector(SUN, 70)
    sun.current!.target.updateMatrixWorld()
    // Out on the lake only the boat needs a shadow, so all of the map goes to it.
    const near = mode === 'row' && b.z > (r.near ? 42 : 46)
    if (near !== r.near) {
      r.near = near
      const s = sun.current!.shadow.camera, e = near ? 4.5 : 26
      Object.assign(s, { left: -e, right: e, top: e, bottom: -e })
      s.updateProjectionMatrix()
    }
  }, -1)

  const small = matchMedia('(pointer: coarse)').matches
  return (
    <>
      <fogExp2 attach="fog" args={[HAZE, HAZE_DENSITY * 1.6]} />
      <directionalLight ref={sun} castShadow intensity={0.9} color="#fff3e2" shadow-mapSize={small ? [1024, 1024] : [2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03}>
        <orthographicCamera attach="shadow-camera" args={[-26, 26, 26, -26, 1, 160]} />
      </directionalLight>
      <Landscape />
      <Boathouse />
      <primitive object={rig.group} />
      <group ref={boat}>
        <Hull color="#eef0ee" seat={seat} screen={meter.material} />
        {oars.map((o, i) => <primitive key={i} object={o.group} />)}
      </group>
      <instancedMesh ref={rings} args={[undefined, undefined, 24]} frustumCulled={false}>
        <ringGeometry args={[0.72, 0.8, 28]} /><meshBasicMaterial color="#c9d3da" transparent opacity={0.3} depthWrite={false} />
      </instancedMesh>
    </>
  )
}
