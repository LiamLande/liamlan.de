import { club } from '../site'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  BackSide, BufferAttribute, Color, InstancedMesh, Mesh, Object3D, PlaneGeometry, ShaderMaterial, Vector3,
} from 'three'
import { useStore } from '../store'
import { DOCK_Y, LANE_X, RACE_M, START_Z, WATER_Y, game } from './state'
import { boardTexture, finishTexture, planks } from './textures'

export const SUN = new Vector3(0.42, 0.36, 0.62).normalize()
export const HAZE = '#f4cda9'

// ---- Terrain ------------------------------------------------------------

const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}
const noise = (x: number, y: number) => {
  const i = Math.floor(x), j = Math.floor(y)
  const u = x - i, v = y - j
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v)
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b
}
const fbm = (x: number, y: number) => noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3) * 0.15

export function terrainHeight(x: number, z: number) {
  const n = fbm(x * 0.013 + 40, z * 0.013 + 9)
  const bay = 62 + 26 * noise(z * 0.012 + (x > 0 ? 5 : 90), 1)
  const rise = (d: number, k: number) => (d <= 0 ? 0 : d * k * (0.35 + 1.15 * n) * Math.min(1, 0.35 + d / 160))
  const side = rise(Math.abs(x) - bay, 0.72)
  const back = rise(-26 - z, 0.5)
  const far = rise(z - 420, 0.6)
  const h = Math.max(side, back, far)
  if (z <= 0 && h < 0.5) return -0.06 + h
  return h > 0 ? h - 1.4 : -4
}

function Terrain() {
  const geo = useMemo(() => {
    const g = new PlaneGeometry(900, 1100, 90, 110).rotateX(-Math.PI / 2).translate(0, 0, 250)
    const p = g.attributes.position as BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i)
      const h = terrainHeight(x, z)
      p.setY(i, h)
      if (h > 2) { p.setX(i, x + (hash(x, z) - 0.5) * 6); p.setZ(i, z + (hash(z, x) - 0.5) * 6) }
    }
    const flat = g.toNonIndexed()
    flat.computeVertexNormals()
    const q = flat.attributes.position, nrm = flat.attributes.normal
    const col = new Float32Array(q.count * 3)
    const grass = [new Color('#6f8f4c'), new Color('#7f9a50'), new Color('#5d8048')]
    const rock = new Color('#8d8290'), snow = new Color('#fbf4ee'), c = new Color()
    for (let i = 0; i < q.count; i += 3) {
      const y = (q.getY(i) + q.getY(i + 1) + q.getY(i + 2)) / 3
      const r = hash(i, 3)
      c.copy(grass[i % 3 === 0 ? Math.floor(r * 3) : 0])
      const steep = nrm.getY(i)
      if (y > 34 + r * 16 || steep < 0.62) c.lerp(rock, 0.85)
      if (y > 92 + r * 26) c.copy(snow)
      for (let k = 0; k < 3; k++) c.toArray(col, (i + k) * 3)
    }
    flat.setAttribute('color', new BufferAttribute(col, 3))
    return flat
  }, [])
  return <mesh geometry={geo}><meshStandardMaterial vertexColors flatShading roughness={1} /></mesh>
}

function Trees() {
  const count = 900
  const spots = useMemo(() => {
    const out: [number, number, number, number][] = []
    for (let i = 0; out.length < count && i < 30000; i++) {
      const x = (hash(i, 1) - 0.5) * 420, z = -90 + hash(i, 2) * 560
      const h = terrainHeight(x, z)
      if (h < 1.2 || h > 46 || noise(x * 0.05, z * 0.05) < 0.42) continue
      out.push([x, h, z, 0.7 + hash(i, 4) * 0.9])
    }
    return out
  }, [])
  const place = (y: number) => (m: InstancedMesh | null) => {
    if (!m) return
    const o = new Object3D()
    const c = new Color()
    spots.forEach(([x, h, z, s], i) => {
      o.position.set(x, h + y * s - 0.6, z)
      o.scale.setScalar(s)
      o.rotation.y = i
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, c.set(['#2f5a43', '#3a6a48', '#285040'][i % 3]))
    })
    m.count = spots.length
    m.computeBoundingSphere()
  }
  return (
    <>
      <instancedMesh ref={place(2.6)} args={[undefined, undefined, count]}>
        <coneGeometry args={[1.9, 4, 7]} /><meshStandardMaterial flatShading roughness={1} />
      </instancedMesh>
      <instancedMesh ref={place(4.8)} args={[undefined, undefined, count]}>
        <coneGeometry args={[1.35, 3.6, 7]} /><meshStandardMaterial flatShading roughness={1} />
      </instancedMesh>
    </>
  )
}

// ---- Sky and water ------------------------------------------------------
// Both shaders work directly in display colours, so the horizon matches the fog exactly.

const show = (hex: string) => new Color(hex).convertLinearToSRGB()
const skyGLSL = /* glsl */ `
  uniform vec3 uLow, uMid, uHigh, uSun;
  vec3 skyAt(vec3 d) {
    float h = max(d.y, 0.0);
    vec3 c = mix(uLow, uMid, smoothstep(0.0, 0.22, h));
    c = mix(c, uHigh, smoothstep(0.16, 0.75, h));
    float s = max(dot(d, uSun), 0.0);
    return c + vec3(1.0, 0.72, 0.4) * (pow(s, 12.0) * 0.16 + pow(s, 90.0) * 0.22);
  }`
const skyUniforms = () => ({ uLow: { value: show(HAZE) }, uMid: { value: show('#9cc3cf') }, uHigh: { value: show('#3f86ad') }, uSun: { value: SUN } })

function Sky() {
  const ref = useRef<Mesh>(null)
  const mat = useMemo(() => new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms: skyUniforms(),
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `varying vec3 vD; ${skyGLSL}
      void main(){ vec3 d = normalize(vD); vec3 c = skyAt(d);
        c = mix(c, vec3(1.0,0.96,0.86), smoothstep(0.9988, 0.9992, dot(d,uSun)));
        gl_FragColor = vec4(c,1.); }`,
  }), [])
  useFrame(({ camera }) => ref.current?.position.copy(camera.position))
  return <mesh ref={ref} material={mat} renderOrder={-1} frustumCulled={false}><sphereGeometry args={[900, 32, 24]} /></mesh>
}

function Water() {
  const mat = useMemo(() => new ShaderMaterial({
    uniforms: { ...skyUniforms(), uT: { value: 0 }, uDeep: { value: show('#0f4a5e') }, uShal: { value: show('#2f7f86') } },
    vertexShader: `varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position,1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vP; uniform float uT; uniform vec3 uDeep, uShal; ${skyGLSL}
      vec2 wave(vec2 p, vec2 dir, float f, float s, float a){ return dir * cos(dot(p,dir)*f + uT*s) * a; }
      void main(){
        vec3 toCam = cameraPosition - vP; float dist = length(toCam); vec3 v = toCam / dist;
        vec2 p = vP.xz; vec2 g = vec2(0.);
        vec2 q = p + vec2(sin(p.y*.31+uT*.4), cos(p.x*.27-uT*.3)) * 1.2;
        g += wave(q, vec2(.8,.6), .9, 1.1, .05);
        g += wave(q, vec2(-.5,.86), 1.7, 1.6, .045);
        g += wave(q, vec2(.2,-.98), 3.1, 2.1, .04);
        g += wave(q, vec2(.95,-.3), 5.3, 2.7, .035);
        float calm = 1.0 / (1.0 + dist * .035);
        vec3 n = normalize(vec3(-g.x*calm, 1., -g.y*calm));
        float fres = .06 + .94 * pow(1. - max(dot(n,v),0.), 4.0);
        vec3 r = reflect(-v, n); r.y = abs(r.y);
        vec3 refl = skyAt(normalize(r));
        float cr = smoothstep(.55,.95, .5 + (g.x+g.y) * 4.5 * calm);
        vec3 body = mix(uDeep, uShal, cr * .7);
        vec3 c = mix(body, refl, fres * .82);
        float s = max(dot(normalize(r), uSun), 0.);
        vec2 f = wave(q, vec2(.6,.8), 13., 3.1, .06) + wave(q, vec2(-.78,.62), 19., -3.7, .06) + wave(q, vec2(.1,.99), 27., 4.3, .05);
        vec3 r2 = reflect(-v, normalize(n + vec3(f.x, 0., f.y) * (calm + .25)));
        float glint = smoothstep(.985, .998, dot(normalize(r2), uSun));
        c = mix(c, vec3(1.,.94,.8), glint * .8);
        c += vec3(1.,.72,.45) * pow(s, 30.) * .2;
        c = mix(c, uLow, 1. - exp(-pow(dist / 520., 2.)));
        gl_FragColor = vec4(c, 1.);
      }`,
  }), [])
  useFrame(() => { mat.uniforms.uT.value = game.time })
  return <mesh material={mat} position={[0, WATER_Y, 250]} rotation-x={-Math.PI / 2}><planeGeometry args={[1400, 1400]} /></mesh>
}

function Clouds() {
  const puffs = useMemo(() => Array.from({ length: 9 }, (_, i) => {
    const a = i * 0.7 + hash(i, 8) * 0.4
    return { x: Math.sin(a) * 480, z: 120 + Math.cos(a) * 480, y: 170 + hash(i, 5) * 90, s: 16 + hash(i, 6) * 16 }
  }), [])
  return <>{puffs.map((p, i) => (
    <group key={i} position={[p.x, p.y, p.z]} scale={p.s}>
      {[[0, 0, 1], [1.1, -0.15, 0.75], [-1.2, -0.2, 0.7], [2, -0.32, 0.45], [-2, -0.34, 0.42]].map(([x, y, s], j) => (
        <mesh key={j} position={[x, y, 0]} scale={[s * 1.25, s * 0.55, s]}>
          <icosahedronGeometry args={[1, 2]} /><meshBasicMaterial color="#fff0e0" fog={false} transparent opacity={0.92} />
        </mesh>
      ))}
    </group>
  ))}</>
}

// ---- Quay, dock and course ----------------------------------------------

function Quay() {
  const wood = useMemo(() => {
    const t = planks('#b08a63', 8)
    t.repeat.set(4, 1)
    return t
  }, [])
  const deck = useMemo(() => {
    const t = planks('#a9835d', 24)
    t.rotation = Math.PI / 2
    t.repeat.set(1, 1)
    return t
  }, [])
  return (
    <group>
      <mesh position={[0, -2, -8]} receiveShadow><boxGeometry args={[104, 4, 36]} /><meshStandardMaterial color="#b9a98d" roughness={1} /></mesh>
      <mesh position={[0, -1.9, 10.4]} receiveShadow castShadow><boxGeometry args={[104.4, 3.9, 1.5]} /><meshStandardMaterial color="#8d8a88" roughness={1} /></mesh>
      <mesh position={[0, 0.02, 7.2]} rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[8, 6.4]} /><meshStandardMaterial map={wood} roughness={0.9} /></mesh>
      <mesh position={[0, DOCK_Y / 2 - 0.05, 11.7]} rotation-x={0.095} receiveShadow castShadow><boxGeometry args={[2.4, 0.09, 2.9]} /><meshStandardMaterial map={deck} roughness={0.9} /></mesh>
      <mesh position={[0, DOCK_Y - 0.13, 19]} receiveShadow castShadow><boxGeometry args={[3.2, 0.26, 12]} /><meshStandardMaterial map={deck} roughness={0.9} /></mesh>
      {[14, 19, 24].flatMap((z) => [-1.75, 1.75].map((x) => (
        <group key={`${x}${z}`} position={[x, -0.4, z]}>
          <mesh castShadow><cylinderGeometry args={[0.1, 0.1, 2.2, 10]} /><meshStandardMaterial color="#6d5340" /></mesh>
          <mesh position-y={1.13}><cylinderGeometry args={[0.12, 0.12, 0.08, 10]} /><meshStandardMaterial color="#f6f1e6" /></mesh>
        </group>
      )))}
    </group>
  )
}

function Buoys() {
  const intro = useStore((s) => s.mode === 'intro') // keep the title view clear
  const n = Math.floor(RACE_M / 10) + 1
  const place = (m: InstancedMesh | null) => {
    if (!m) return
    const o = new Object3D(), c = new Color()
    for (let i = 0; i < n * 2; i++) {
      const k = Math.floor(i / 2)
      o.position.set(LANE_X + (i % 2 ? 6 : -6), WATER_Y + 0.05, START_Z + k * 10)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, c.set(k % 5 === 0 ? club.yellow : '#fff3dc'))
    }
    m.computeBoundingSphere()
  }
  const signs = useMemo(() => [0, 50, 100, 150, 200].map((d) => ({ d, tex: boardTexture(d ? String(d) : 'START', club.black, '#fff3dc') })), [])
  const banner = useMemo(finishTexture, [])
  return (
    <group visible={!intro}>
      <instancedMesh ref={place} args={[undefined, undefined, n * 2]} castShadow><sphereGeometry args={[0.24, 14, 10]} /><meshStandardMaterial roughness={0.5} /></instancedMesh>
      {signs.map(({ d, tex }) => (
        <group key={d} position={[LANE_X - 7.6, WATER_Y, START_Z + d]}>
          <mesh position-y={0.05} castShadow><cylinderGeometry args={[0.75, 0.75, 0.3, 14]} /><meshStandardMaterial color={club.yellow} /></mesh>
          <mesh position-y={0.8}><cylinderGeometry args={[0.05, 0.05, 1.4, 8]} /><meshStandardMaterial color="#f6f1e6" /></mesh>
          {[0, Math.PI].map((ry) => <mesh key={ry} position-y={1.75} rotation-y={ry} castShadow><planeGeometry args={[1.2, 1.2]} /><meshStandardMaterial map={tex} /></mesh>)}
        </group>
      ))}
      <group position={[LANE_X, WATER_Y, START_Z + RACE_M]}>
        {[-7.4, 7.4].map((x) => <mesh key={x} position={[x, 2.4, 0]} castShadow><cylinderGeometry args={[0.16, 0.2, 5.6, 10]} /><meshStandardMaterial color="#f6f1e6" /></mesh>)}
        {[0, Math.PI].map((ry) => <mesh key={ry} position-y={4.6} rotation-y={ry}><planeGeometry args={[14.8, 1.5]} /><meshStandardMaterial map={banner} /></mesh>)}
      </group>
    </group>
  )
}

export function Landscape() {
  return <><Sky /><Water /><Terrain /><Trees /><Clouds /><Quay /><Buoys /></>
}
