import { useMemo } from 'react'
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, InstancedBufferAttribute, InstancedMesh, LatheGeometry, MeshStandardMaterial, Object3D,
  PlaneGeometry, SRGBColorSpace, Vector2,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { useStore } from '../store'
import { hash } from './light'
import { skyUniforms } from './Sky'
import { LANE_X, RACE_M, START_Z, WATER_Y } from './state'

const LABELS = ['START', '50', '100', '150', '200', 'FINISH']

/** Everything here floats: the vertex shader rocks each copy a little, out of step with its neighbours. */
function floating(m: MeshStandardMaterial, heave: number, sway: number, uvs = '') {
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = skyUniforms.uT
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uT; ${uvs && 'attribute float cell;'}`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>\n${uvs}`)
      .replace('#include <begin_vertex>', `vec3 transformed = position; vec2 at = instanceMatrix[3].xz;
        vec2 rock = sin(uT * vec2(1.3, 1.7) + at * vec2(1.7, .9) + at.yx) * ${sway.toFixed(3)};
        transformed.xz += rock * position.y; transformed.y += sin(uT * 1.1 + at.y * .8 + at.x) * ${heave.toFixed(3)} - dot(rock, position.xz);`)
  }
  return m
}

/** Give a part one colour, a little uneven, and green-brown with algae near the waterline (y = 0). */
function paint(g: BufferGeometry, color: string, algae = 1) {
  const p = g.attributes.position, c = new Color(), slime = new Color('#2f3320'), out = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), n = hash(p.getX(i) * 9 + y, p.getZ(i) * 9)
    c.set(color).multiplyScalar(0.88 + n * 0.16).lerp(slime, algae * 0.85 * Math.min(1, Math.max(0, 1.25 - Math.max(0, y) / 0.05 - n * 0.3)))
    c.toArray(out, i * 3)
  }
  g.setAttribute('color', new BufferAttribute(out, 3))
  return g
}

/** A hard plastic buoy, 26 cm across, with a moulded seam and a rope eye on top. */
function buoyGeometry() {
  const pts = [new Vector2(0.001, -0.12)]
  for (let i = 1; i < 22; i++) {
    const a = -1.4 + (i / 22) * 2.75, y = Math.sin(a) * 0.13
    pts.push(new Vector2(Math.cos(a) * 0.13 + (Math.abs(y - 0.03) < 0.012 ? 0.004 : 0), y + 0.012))
  }
  pts.push(new Vector2(0.024, 0.15), new Vector2(0.022, 0.172), new Vector2(0.014, 0.178), new Vector2(0.001, 0.178))
  return paint(new LatheGeometry(pts, 22), '#ffffff')
}

/** A small moored raft: grey boards on two plastic floats, with two posts to carry a sign. */
function raftGeometry() {
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new RoundedBoxGeometry(w, h, d, 2, 0.008).translate(x, y, z)
  const parts = [-0.36, 0.36].map((x) => paint(new CylinderGeometry(0.15, 0.15, 1.05, 14).rotateX(Math.PI / 2).translate(x, 0.02, 0).toNonIndexed(), '#23302f'))
  for (let i = 0; i < 7; i++) parts.push(paint(box(1.1, 0.028, 0.135, (hash(i, 3) - 0.5) * 0.02, 0.2, (i - 3) * 0.147), ['#8b877d', '#7c776c', '#969186'][i % 3], 0))
  for (const x of [-1, 1]) {
    parts.push(paint(box(0.07, 0.05, 1.0, x * 0.36, 0.165, 0), '#6d685d', 0))
    parts.push(paint(box(0.045, 1.2, 0.045, x * 0.5, 0.78, 0), '#8f8a7e', 0))
  }
  parts.push(paint(box(0.96, 0.44, 0.018, 0, 1.17, 0), '#c9c6bb', 0))
  return mergeGeometries(parts.map((g) => { g.deleteAttribute('uv'); return g }))!
}

/** All the signs in one picture: black on worn white, with rain streaks and a rust stain at each bolt. */
function signSheet() {
  const el = document.createElement('canvas')
  el.width = 512
  el.height = 256 * LABELS.length
  const c = el.getContext('2d')!
  LABELS.forEach((text, k) => {
    c.save()
    c.translate(0, k * 256)
    c.fillStyle = '#d6d4ca'
    c.fillRect(0, 0, 512, 256)
    c.fillStyle = '#1d211f'
    c.font = `700 ${text.length > 3 ? 138 : 200}px "Familjen Grotesk Variable", sans-serif`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(text, 256, 138)
    for (let i = 0; i < 70; i++) {
      const x = hash(i, k) * 512, y = hash(i, k + 9) * 180, l = 30 + hash(i, k + 5) * 150
      const g = c.createLinearGradient(0, y, 0, y + l)
      g.addColorStop(0, `rgba(70,72,52,${0.05 + hash(i, k + 2) * 0.12})`)
      g.addColorStop(1, 'rgba(70,72,52,0)')
      c.fillStyle = g
      c.fillRect(x, y, 1 + hash(i, k + 3) * 6, l)
    }
    for (const x of [64, 448]) for (const y of [26, 230]) {
      c.fillStyle = 'rgba(120,72,40,.35)'
      c.fillRect(x - 3, y, 6, 24)
      c.fillStyle = '#6b6862'
      c.beginPath()
      c.arc(x, y, 7, 0, 7)
      c.fill()
    }
    c.restore()
  })
  const t = new CanvasTexture(el)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** Lane buoys, and the rafts that mark the start, each 50 m and the finish. */
export function Course() {
  const intro = useStore((s) => s.mode === 'intro') // keep the title view clear
  const kit = useMemo(() => {
    const o = new Object3D(), c = new Color()
    const n = RACE_M / 10 + 1
    const buoys = new InstancedMesh(buoyGeometry(), floating(new MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), 0.014, 0.12), n * 2)
    for (let i = 0; i < n * 2; i++) {
      const k = i >> 1
      // A buoy line is never quite straight, and no two buoys sit quite the same.
      o.position.set(LANE_X + (i % 2 ? 6 : -6) + (hash(i, 1) - 0.5) * 0.35, WATER_Y - hash(i, 2) * 0.03, START_Z + k * 10 + (hash(i, 3) - 0.5) * 0.7)
      o.rotation.set((hash(i, 4) - 0.5) * 0.35, hash(i, 5) * 6.28, (hash(i, 6) - 0.5) * 0.35)
      o.updateMatrix()
      buoys.setMatrixAt(i, o.matrix)
      buoys.setColorAt(i, c.set(k % 5 ? '#c9c5b8' : '#b8902c').multiplyScalar(0.82 + hash(i, 7) * 0.2))
    }
    o.rotation.set(0, 0, 0)
    // One raft per distance on the shore side, and a second finish raft across the lane.
    const last = LABELS.length - 1
    const spots = [...LABELS.map((_, k) => ({ k, x: LANE_X - 7.6 })), { k: last, x: LANE_X + 7.6 }]
    const rafts = new InstancedMesh(raftGeometry(), floating(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), 0.008, 0.012), spots.length)
    // Each sign is printed on both sides, because a sculler reads it looking back.
    const face = new PlaneGeometry(0.94, 0.42)
    const both = mergeGeometries([face.clone().translate(0, 1.17, 0.0105), face.rotateY(Math.PI).translate(0, 1.17, -0.0105)])!
    both.setAttribute('cell', new InstancedBufferAttribute(new Float32Array(spots.map((s) => last - s.k)), 1))
    const print = floating(new MeshStandardMaterial({ map: signSheet(), roughness: 0.6 }), 0.008, 0.012, `vMapUv.y = (vMapUv.y + cell) / ${LABELS.length}.;`)
    const signs = new InstancedMesh(both, print, spots.length)
    o.scale.setScalar(1.25)
    spots.forEach(({ k, x }, i) => {
      o.position.set(x, WATER_Y, START_Z + (k * RACE_M) / last)
      o.rotation.y = (hash(k, 8) - 0.5) * 0.2
      o.updateMatrix()
      rafts.setMatrixAt(i, o.matrix)
      signs.setMatrixAt(i, o.matrix)
    })
    for (const m of [buoys, rafts, signs]) { m.castShadow = m !== signs; m.receiveShadow = true; m.computeBoundingSphere() }
    return [buoys, rafts, signs]
  }, [])
  return <group visible={!intro}>{kit.map((m, i) => <primitive key={i} object={m} />)}</group>
}
