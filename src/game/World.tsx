import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { DirectionalLight, Group, InstancedMesh, Object3D, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { useStore } from '../store'
import { Boathouse, SCREEN } from './Boathouse'
import { HAZE, HAZE_DENSITY, Landscape, SUN } from './Landscape'
import { Hull, OUTBOARD, makeOar } from './Scull'
import { attachInput, input, isRunning } from './input'
import { Rig, mixPose, newPose, sitPose, walkPose } from './rig'
import { GATE, mooring, oarDirection, rowPose, smooth, stepBoat, stroke } from './rowing'
import { DOCK_Y, WATER_Y, cameraReach, canStand, game, groundY } from './state'

const DESK = { x: 4.3, z: -2.5, heading: Math.PI / 2 }
const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const X = new Vector3(1, 0, 0)

export function World() {
  const { camera, gl, setDpr } = useThree()
  const sun = useRef<DirectionalLight>(null)
  const boat = useRef<Group>(null)
  const rings = useRef<InstancedMesh>(null)
  const rig = useMemo(() => new Rig(), [])
  const oars = useMemo(() => [makeOar(1), makeOar(-1)], [])
  const r = useMemo(() => ({
    pose: newPose(), goal: newPose(), idle: newPose(), look: new Vector3(0, 2.4, 6), eye: new Vector3(), want: new Vector3(), dir: new Vector3(),
    tmp: new Vector3(), q: new Quaternion(), mode: 'intro', since: 0, slow: 0, level: 0, seen: { strokes: 0, use: 0, reset: 0 }, o: new Object3D(),
    puddles: Array.from({ length: 24 }, () => ({ x: 0, z: 0, age: 99 })), next: 0, wasDrive: false,
    from: new Vector3(), fromLook: new Vector3(),
  }), [])

  useEffect(() => attachInput(gl.domElement), [gl])
  useEffect(() => {
    camera.position.set(-5.5, 2.7, 33)
    camera.lookAt(0, 2.4, 6)
    game.cam.yaw = 0
  }, [camera])
  useEffect(() => { if (import.meta.env.DEV) Object.assign(window, { __game: game, __store: useStore, __input: input }) }, [])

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
      if (mode === 'row') { cam.yaw = 0; cam.pitch = 0.3; mooring() }
      if (mode === 'walk' && r.mode === 'row') { mooring(); player.pos.set(1, DOCK_Y, 18); player.heading = -Math.PI / 2; player.speed = 0; cam.yaw = Math.PI + 0.35; cam.pitch = 0.24 }
      if (mode === 'walk' && (r.mode === 'computer' || r.mode === 'sit')) { player.pos.set(3.6, 0, -2.2); player.heading = -0.9; cam.yaw = 0.5; cam.pitch = 0.24 }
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
        // Let the camera drift in behind you, unless you are steering it yourself.
        if (game.time - cam.lastDrag > 1.2) {
          const off = angleTo(cam.yaw, player.heading)
          if (Math.abs(off) < 2.4) cam.yaw += off * Math.min(1, dt * 1.5)
        }
      }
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
      walkPose(r.goal, player.phase, player.speed < 0.12 ? 0 : player.speed, game.time)
    }

    // ---- In the scull ----
    if (mode === 'row') {
      if (strokes > 0) stroke()
      stepBoat(dt, Math.max(-1, Math.min(1, input.x + input.steer)))
      const near = b.ready >= 1 && b.v < 2 && b.z < 30 && Math.abs(b.x) < 11
      if (near && r.since > 3) prompt = { id: 'leaveBoat', label: 'Get out at the dock' }
      if (resets || (used && near && r.since > 3)) store.set({ mode: 'walk' })
    }
    if (prompt?.id !== store.prompt?.id && useStore.getState().mode === mode) store.set({ prompt })

    // ---- Boat and oars ----
    const oar = rowPose(mode === 'row' ? r.goal : r.idle)
    const g = boat.current!
    g.position.set(b.x, WATER_Y + Math.sin(game.time * 1.3) * 0.012 + Math.min(0.03, b.v * 0.004), b.z)
    g.rotation.set(-0.004 * b.v + Math.sin(game.time * 0.9) * 0.003, b.heading, b.roll + Math.sin(game.time * 1.1) * 0.008, 'YXZ')
    const driving = b.stage === 'drive'
    oars.forEach((o, i) => {
      const side = i ? -1 : 1
      o.group.position.set(side * GATE.x, GATE.y, GATE.z)
      o.group.quaternion.setFromUnitVectors(r.tmp.copy(X).multiplyScalar(side), oarDirection(side, oar))
      o.blade.rotation.x = oar.feather * Math.PI * 0.46 * side
      // Leave a puddle where each blade comes out.
      if (mode === 'row' && r.wasDrive && !driving) {
        const d = oarDirection(side, oar)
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
    if (mode === 'sit' || mode === 'computer') sitPose(r.goal, game.time)
    if (mode === 'intro') walkPose(r.goal, 0, 0, game.time)
    mixPose(r.pose, r.goal, mode === 'row' && r.since > 0.9 ? 1 : Math.min(1, dt * (mode === 'walk' && r.since > 0.6 ? 22 : 7)))
    rig.apply(r.pose)
    const settle = Math.min(1, dt * 6)
    if (mode === 'row') {
      // The seat is part of the boat, so the rower takes the boat's exact position and roll.
      const k = r.since > 0.9 ? 1 : settle
      rig.group.position.lerp(g.position, k)
      r.q.copy(g.quaternion).multiply(r.o.quaternion.setFromAxisAngle(r.dir.set(0, 1, 0), Math.PI))
      rig.group.quaternion.slerp(r.q, k)
    } else {
      if (mode === 'sit' || mode === 'computer') {
        r.want.set(DESK.x, 0, DESK.z)
        rig.group.position.lerp(r.want, settle)
        r.q.setFromAxisAngle(r.dir.set(0, 1, 0), DESK.heading)
      } else {
        rig.group.position.copy(player.pos)
        r.q.setFromAxisAngle(r.dir.set(0, 1, 0), player.heading)
      }
      rig.group.quaternion.slerp(r.q, mode === 'walk' ? 1 : settle)
    }

    // ---- Camera ----
    const lens = camera as PerspectiveCamera
    const portrait = lens.aspect < 0.9
    if (mode === 'intro') {
      const t = calm ? 0 : game.time
      r.want.set((portrait ? -2.5 : -6.5) + Math.sin(t * 0.12) * 1.6, 2.5 + Math.sin(t * 0.17) * 0.3, portrait ? 40 : 32)
      r.eye.set(portrait ? 0.4 : -3, portrait ? 1 : 1.5, 6)
      camera.position.lerp(r.want, Math.min(1, dt * 2))
      r.look.lerp(r.eye, Math.min(1, dt * 2))
    } else if (mode === 'sit' || mode === 'computer') {
      const k = calm ? 1 : Math.min(1, r.since / 2)
      const fit = Math.tan((lens.fov * Math.PI) / 360)
      const dist = Math.min(SCREEN.h / 2 / fit, SCREEN.w / 2 / (fit * lens.aspect)) * 0.98
      const e = smooth(k)
      // Swing over the shoulder first, then push in to the glass.
      r.want.set(3.2, 1.75, -2.1).lerp(r.eye.set(SCREEN.x - dist, SCREEN.y, SCREEN.z), smooth((k - 0.35) / 0.65))
      camera.position.lerpVectors(r.from, r.want, smooth(k / 0.6))
      r.look.lerpVectors(r.fromLook, r.eye.set(SCREEN.x, SCREEN.y, SCREEN.z), e)
      if (k >= 1 && mode === 'sit') store.set({ mode: 'computer', prompt: null })
    } else {
      const inBoat = mode === 'row'
      const yaw = cam.yaw + (inBoat ? b.heading : 0)
      if (inBoat && game.time - cam.lastDrag > 2.5) { cam.yaw += angleTo(cam.yaw, 0) * dt * 1.4; cam.pitch += (0.3 - cam.pitch) * dt * 1.4 }
      if (inBoat) r.eye.set(b.x + Math.sin(b.heading) * 1.4, WATER_Y + 0.95, b.z + Math.cos(b.heading) * 1.4)
      else r.eye.copy(player.pos).setY(player.pos.y + 1.62)
      r.dir.set(-Math.sin(yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), -Math.cos(yaw) * Math.cos(cam.pitch))
      const reach = inBoat ? (portrait ? 9 : 6.6) : cameraReach(r.eye, r.dir, portrait ? 4.8 : 3.9)
      r.want.copy(r.eye).addScaledVector(r.dir, reach)
      const inside = Math.abs(r.want.x) < 6 && r.want.z > -12 && r.want.z < 4
      if (!inBoat) r.want.y = Math.max(groundY(r.want.z) + 0.25, inside ? Math.min(3.7, r.want.y) : r.want.y)
      // Ease in after a change of scene, then follow tightly.
      const blend = Math.min(1, r.since / 1.8)
      const k = calm ? 1 : 1 - Math.exp(-dt * (2.2 + 14 * blend * blend))
      camera.position.lerp(r.want, k)
      if (inBoat) r.eye.y -= portrait ? 2.1 : 1.45 // aim low, so the boat sits above the stroke panel
      r.look.lerp(r.eye, k)
    }
    camera.lookAt(r.look)
    rig.group.visible = camera.position.distanceTo(r.tmp.copy(rig.group.position).setY(rig.group.position.y + (mode === 'sit' || mode === 'computer' ? 1.15 : 1.6))) > 0.75 && mode !== 'intro'

    // Keep the shadow area centred on what you are looking at.
    const focus = mode === 'row' ? g.position : mode === 'intro' ? r.tmp.set(0, 0, 8) : player.pos
    sun.current!.target.position.copy(focus)
    sun.current!.position.copy(focus).addScaledVector(SUN, 70)
    sun.current!.target.updateMatrixWorld()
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
        <Hull color="#eef0ee" />
        {oars.map((o, i) => <primitive key={i} object={o.group} />)}
      </group>
      <instancedMesh ref={rings} args={[undefined, undefined, 24]} frustumCulled={false}>
        <ringGeometry args={[0.72, 0.8, 28]} /><meshBasicMaterial color="#c9d3da" transparent opacity={0.3} depthWrite={false} />
      </instancedMesh>
    </>
  )
}
