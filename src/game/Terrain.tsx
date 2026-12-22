import { useMemo } from 'react'
import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, MeshStandardMaterial, Object3D, PlaneGeometry, ShaderMaterial,
} from 'three'
import { GRID, assets, gridAt, heightAt } from './assets'
import { HAZE, HAZE_DENSITY, NOISE, hash } from './light'
import { WATER_Y } from './state'
import { skipMirror } from './Water'

export function Ground() {
  const geo = useMemo(() => {
    const g = new BufferGeometry()
    const n = GRID * GRID
    const pos = new Float32Array(n * 3), mask = new Float32Array(n * 2), idx = new Uint32Array((GRID - 1) ** 2 * 6)
    const { height, mask: m } = assets.land
    for (let j = 0, k = 0; j < GRID; j++) for (let i = 0; i < GRID; i++, k++) {
      pos.set([gridAt(i), (height[k] / 65535) * 400 - 10, gridAt(j)], k * 3)
      mask.set([m[k * 2] / 255, m[k * 2 + 1] / 255], k * 2)
    }
    for (let j = 0, o = 0; j < GRID - 1; j++) for (let i = 0; i < GRID - 1; i++, o += 6) {
      const a = j * GRID + i
      idx.set([a, a + GRID, a + 1, a + 1, a + GRID, a + GRID + 1], o)
    }
    g.setAttribute('position', new BufferAttribute(pos, 3))
    g.setAttribute('mask', new BufferAttribute(mask, 2))
    g.setIndex(new BufferAttribute(idx, 1))
    g.computeVertexNormals()
    return g
  }, [])
  const mat = useMemo(() => {
    const { grass, grass_n, asphalt, asphalt_n, gravel, gravel_n } = assets.map
    const m = new MeshStandardMaterial({ roughness: 0.95 })
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { tG: { value: grass }, tGn: { value: grass_n }, tA: { value: asphalt }, tAn: { value: asphalt_n }, tS: { value: gravel }, tSn: { value: gravel_n } })
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 mask; varying vec2 vMask; varying vec3 vW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMask = mask; vW = (modelMatrix * vec4(position,1.)).xyz;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec2 vMask; varying vec3 vW; uniform sampler2D tG, tGn, tA, tAn, tS, tSn; ${NOISE}
          vec3 bump; float wet;`)
        .replace('#include <map_fragment>', `
          vec2 p = vW.xz; float far = smoothstep(40., 260., length(vViewPosition));
          float n1 = fbm(p * .23), n2 = fbm(p * 1.3 + 9.), n3 = fbm(p * .035);
          vec3 g = mix(texture2D(tG, p * .31).rgb, texture2D(tG, p.yx * .083 + .3).rgb, .45);
          g *= mix(vec3(1.18,1.05,.72), vec3(.74,.9,.72), smoothstep(.3,.7,n1)) * (.72 + .5 * n2);
          vec3 field = mix(vec3(.15,.135,.055), vec3(.075,.105,.034), smoothstep(.35,.62,n3)) * (.85 + .3 * n1);
          g = mix(g, field, vMask.y * smoothstep(60., 160., length(p)));
          g = mix(g, vec3(.016,.021,.01), smoothstep(.2, .8, vMask.x) * .88);
          // Tarmac yard with a ragged gravel edge, and a path down to the dock.
          float yard = max(abs(p.x - 1.) - 10.5, max(p.y - 9.6, -14. - p.y));
          yard = min(yard, max(abs(p.x) - 2.1, max(p.y - 12.4, -p.y))) + (n2 - .5) * 1.5 + (n1 - .5) * 1.4;
          float tar = 1. - smoothstep(-.12, .12, yard);
          float grit = (1. - smoothstep(.2, 1.3, yard + (n2 - .5) * 2.)) * (1. - tar);
          vec3 a = texture2D(tA, p * .27).rgb * mix(.6, 1.08, smoothstep(.25,.75, fbm(p*.5+2.))) ;
          float moss = smoothstep(.6, .72, n2 + .25 * smoothstep(-1.6, 0., yard)) * .75; 
          a = mix(a, g * .8, moss * tar);
          vec3 s = texture2D(tS, p * .42).rgb * (.55 + .5 * n2);
          vec3 c = mix(mix(g, s, grit), a, tar);
          // Mud and wet stones along the waterline.
          float shore = 1. - smoothstep(${(WATER_Y + 0.02).toFixed(2)}, ${(WATER_Y + 0.4).toFixed(2)}, vW.y + (n2 - .5) * .25);
          c = mix(c, vec3(.045,.04,.028) * (.6 + n2), shore * .85);
          // Less sky reaches the ground right beside the buildings.
          vec2 q = max(abs(p - vec2(0., -4.)) - vec2(6.2, 8.2), 0.); vec2 q2 = max(abs(p - vec2(-14.2, -3.)) - vec2(4.4, 5.), 0.);
          float door = step(4., p.y) * (1. - smoothstep(2.2, 3., abs(p.x)));
          float ao = 1. - .55 * exp(-length(q) / .8) * (1. - door * .7) - .5 * exp(-length(q2) / .9);
          diffuseColor.rgb = c * max(ao, .25);
          vec3 tn = mix(mix(texture2D(tGn, p * .31).xyz, texture2D(tSn, p * .42).xyz, grit), texture2D(tAn, p * .27).xyz, tar) * 2. - 1.;
          bump = vec3(tn.x, 0., -tn.y) * (1. - far) * mix(1.1, .8, tar); wet = shore;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .45, wet);')
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(bump, 0.)).xyz);')
    }
    return m
  }, [])
  return <mesh geometry={geo} material={mat} receiveShadow />
}

// ---- Forest -------------------------------------------------------------

/** Width and height in metres of each tree picture, left to right and top to bottom. */
const TREES = [[6.46, 18.84], [7.03, 14.43], [4.94, 8.74], [4.31, 7.68], [7.19, 14.79], [5.65, 13.97], [3.2, 4.53], [4.75, 8.91]]

export function Forest() {
  const [geo, mat] = useMemo(() => {
    const src = assets.land.trees
    const n = src.length / 5
    const place = new Float32Array(n * 4), look = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      const [x, y, z, kind, h] = src.subarray(i * 5, i * 5 + 5)
      const bush = kind >> 1 === 6
      place.set([(x / 32767) * 1600, y / 50 - 0.25 - (bush ? (h / 100) * 0.4 : 0), (z / 32767) * 1600, h / 100], i * 4)
      look.set([kind >> 1, kind & 1, hash(i, 1), hash(i, 2)], i * 4)
    }
    const g = new InstancedBufferGeometry()
    const q = new PlaneGeometry(1, 1).translate(0, 0.5, 0)
    g.index = q.index
    g.setAttribute('position', q.attributes.position)
    g.setAttribute('uv', q.attributes.uv)
    g.setAttribute('place', new InstancedBufferAttribute(place, 4))
    g.setAttribute('look', new InstancedBufferAttribute(look, 4))
    g.instanceCount = n
    const m = new ShaderMaterial({
      alphaToCoverage: true, side: DoubleSide,
      uniforms: { map: { value: assets.map.trees }, uHaze: { value: HAZE }, uSize: { value: TREES.map(([w, h]) => w / h) } },
      vertexShader: `attribute vec4 place, look; varying vec2 vUv; varying vec4 vLook; varying float vDist, vUp; uniform float uSize[8];
        void main(){
          int k = int(look.x + .5); vec2 to = cameraPosition.xz - place.xz; vec2 r = normalize(vec2(to.y, -to.x));
          float w = uSize[k] * place.w * (.9 + .35 * look.w);
          vec3 p = place.xyz + vec3(r.x, 0., r.y) * position.x * w + vec3(0., position.y * place.w, 0.);
          float u = look.y > .5 ? 1. - uv.x : uv.x;
          vUv = (vec2(mod(look.x, 4.), look.x > 3.5 ? 0. : 1.) + vec2(u, uv.y)) * vec2(.25, .5);
          vLook = look; vUp = position.y; vDist = length(cameraPosition - p);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `varying vec2 vUv; varying vec4 vLook; varying float vDist, vUp; uniform sampler2D map; uniform vec3 uHaze;
        void main(){
          vec4 t = texture2D(map, vUv);
          vec2 px = fwidth(vUv) * vec2(2048.); float lod = max(0., .5 * log2(max(px.x * px.y, 1.)));
          float a = t.a * (1. + lod * .2); a = clamp((a - .42) / max(fwidth(a), .08) + .5, 0., 1.);
          if (a < .05 || vUp > .985) discard; // the very top row can pick up the picture above it
          bool leaf = vLook.x > 5.5 && vLook.x < 6.5;
          vec3 tint = leaf ? mix(vec3(.62,.72,.5), vec3(1.3,.86,.28), smoothstep(.72, .95, vLook.z)) : mix(vec3(.5,.62,.55), vec3(.8,.86,.62), vLook.z);
          vec3 c = t.rgb * tint * mix(.4, 1.08, smoothstep(leaf ? .35 : 0., leaf ? .85 : .6, vUp)) * (.8 + .4 * vLook.w);
          c *= mix(.42, 1., smoothstep(.25, .95, t.a)); // thin outer twigs would otherwise glow
          c = mix(uHaze, c, exp(-pow(vDist * ${HAZE_DENSITY}, 1.15)));
          gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    return [g, m] as const
  }, [])
  return <mesh geometry={geo} material={mat} frustumCulled={false} />
}

// ---- Grass, reeds and fallen leaves ------------------------------------

/** A tuft of curved, tapering blades. The colour runs from dark at the root to pale at the tip. */
function tuft(blades: number, spread: number, droop: number, width: number, seed: number) {
  const pos: number[] = [], col: number[] = [], nrm: number[] = [], idx: number[] = []
  for (let b = 0; b < blades; b++) {
    const a = hash(b, seed) * 6.283, r = Math.sqrt(hash(b, seed + 1)) * spread, out = hash(b, seed + 2) * droop, h = 0.55 + hash(b, seed + 3) * 0.45
    const cx = Math.cos(a), cz = Math.sin(a), turn = a + 1.57 + (hash(b, seed + 4) - 0.5) * 1.5
    const tx = Math.cos(turn), tz = Math.sin(turn), base = pos.length / 3
    for (let k = 0; k < 4; k++) {
      const t = k / 3, w = width * (1 - t) ** 0.7, lean = out * t * t
      const x = cx * (r + lean), z = cz * (r + lean), y = h * t * (1 - 0.25 * out * t)
      for (const s of k < 3 ? [-1, 1] : [0]) {
        pos.push(x + tx * w * s, y, z + tz * w * s)
        nrm.push(cx * 0.35, 1, cz * 0.35)
        const v = 0.22 + 0.78 * t
        col.push(v * (0.9 + 0.25 * t), v, v * 0.8)
      }
      if (k < 2) { const i = base + k * 2; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2) }
    }
    idx.push(base + 4, base + 5, base + 6)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nrm), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3))
  g.setIndex(idx)
  return g
}

function useScatter(count: number, seed: number, spot: (a: number, b: number, c: number, o: Object3D, col: Color) => boolean) {
  return (m: InstancedMesh | null) => {
    if (!m) return
    const o = new Object3D(), c = new Color()
    let n = 0
    for (let i = 0; i < count * 6 && n < count; i++) {
      o.rotation.set(0, hash(i, seed + 3) * 6.28, 0)
      o.scale.setScalar(1)
      if (!spot(hash(i, seed), hash(i, seed + 1), hash(i, seed + 2), o, c)) continue
      o.updateMatrix()
      m.setMatrixAt(n, o.matrix)
      m.setColorAt(n++, c)
    }
    m.count = n
    m.computeBoundingSphere()
  }
}

export function Meadow() {
  const mat = useMemo(() => {
    const m = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.75 })
    // Light both faces of a blade as if it pointed at the sky.
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;') }
    return m
  }, [])
  const grass = useMemo(() => [tuft(26, 0.3, 0.45, 0.012, 1), tuft(34, 0.42, 0.6, 0.011, 2)], [])
  const stalks = useMemo(() => tuft(12, 0.28, 0.16, 0.011, 3), [])
  const onYard = (x: number, z: number) => (Math.abs(x - 1) < 11.4 && z < 10 && z > -14) || (Math.abs(x) < 2.6 && z < 14) || (Math.abs(x + 14.2) < 5 && Math.abs(z + 3) < 5.6)
  const bank = (seed: number, size: number) => useScatter(5000, seed, (a, b, c, o, col) => {
    const x = (a - 0.5) * 84, z = 14 - b ** 1.5 * 22
    const y = heightAt(x, z)
    if (onYard(x, z) || y < WATER_Y + 0.12) return false
    o.position.set(x, y - 0.02, z)
    const s = size * (0.5 + c * 0.9) * (0.6 + 0.6 * Math.abs(Math.sin(x * 0.31 + z * 0.5)))
    o.scale.set(1.2, s, 1.2)
    const dry = hash(b * 77, a)
    col.setRGB(0.075 + dry * 0.1, 0.12 + dry * 0.045, 0.028 + dry * 0.02)
    return true
  })
  const reeds = useScatter(1300, 41, (a, b, c, o, col) => {
    const x = (a < 0.5 ? -1 : 1) * (3 + b ** 1.4 * 40), z = 11.5 + c * 5
    const y = heightAt(x, z)
    if (y > WATER_Y + 0.12 || y < WATER_Y - 0.75 || Math.sin(x * 0.9) + Math.sin(x * 0.37 + 2) < 0.55) return false
    o.position.set(x, Math.max(y, WATER_Y - 0.25), z)
    o.scale.set(1, 0.9 + hash(a * 99, b) * 0.8, 1)
    col.setRGB(0.09, 0.13, 0.035).lerp(new Color(0.24, 0.19, 0.08), hash(b * 99, a) * 0.7)
    return true
  })
  const leaves = useScatter(900, 71, (a, b, c, o, col) => {
    const x = (a - 0.5) * 26 + 1, z = -6 + b * 17
    if (Math.abs(x) < 6.4 && z < 4.6) return false
    o.position.set(x, heightAt(x, z) + 0.012, z)
    o.rotation.set((c - 0.5) * 0.5, c * 40, (a * 9 % 1 - 0.5) * 0.5)
    o.scale.setScalar(0.035 + c * 0.05)
    col.set(['#b5702a', '#c99a3c', '#7d4a22', '#a8a146', '#8c5a2c'][Math.floor(c * 4.99)])
    return true
  })
  const leaf = useMemo(() => new PlaneGeometry(1, 0.7).rotateX(-Math.PI / 2), [])
  return (
    <>
      <group ref={skipMirror}>
      <instancedMesh ref={bank(11, 0.34)} args={[grass[0], mat, 5000]} receiveShadow />
      <instancedMesh ref={bank(17, 0.28)} args={[grass[1], mat, 5000]} receiveShadow />
      </group>
      <instancedMesh ref={reeds} args={[stalks, mat, 1300]} />
      <instancedMesh ref={leaves} args={[leaf, undefined, 900]}><meshStandardMaterial side={DoubleSide} roughness={0.7} /></instancedMesh>
    </>
  )
}
