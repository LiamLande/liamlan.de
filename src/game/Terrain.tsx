import { useMemo } from 'react'
import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, MeshStandardMaterial,
} from 'three'
import { GRID, assets, gridAt, heightAt } from './assets'
import { hash } from './light'
import { scatter } from './scatter'
import { WATER_Y } from './state'
import { skipMirror } from './Water'

export function Ground() {
  const geo = useMemo(() => {
    const g = new BufferGeometry()
    const n = GRID * GRID
    const pos = new Float32Array(n * 3), mask = new Float32Array(n * 4), idx = new Uint32Array((GRID - 1) ** 2 * 6)
    const { height, mask: m } = assets.land
    for (let j = 0, k = 0; j < GRID; j++) for (let i = 0; i < GRID; i++, k++) {
      pos.set([gridAt(i), (height[k] / 65535) * 400 - 10, gridAt(j)], k * 3)
      for (let c = 0; c < 4; c++) mask[k * 4 + c] = m[k * 4 + c] / 255
    }
    for (let j = 0, o = 0; j < GRID - 1; j++) for (let i = 0; i < GRID - 1; i++, o += 6) {
      const a = j * GRID + i
      idx.set([a, a + GRID, a + 1, a + 1, a + GRID, a + GRID + 1], o)
    }
    g.setAttribute('position', new BufferAttribute(pos, 3))
    g.setAttribute('mask', new BufferAttribute(mask, 4))
    g.setIndex(new BufferAttribute(idx, 1))
    g.computeVertexNormals()
    return g
  }, [])
  const mat = useMemo(() => {
    const { grass, grass_n, asphalt, asphalt_n, gravel, gravel_n, marks } = assets.map
    const m = new MeshStandardMaterial({ roughness: 0.95 })
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { tG: { value: grass }, tGn: { value: grass_n }, tA: { value: asphalt }, tAn: { value: asphalt_n }, tS: { value: gravel }, tSn: { value: gravel_n }, tM: { value: marks } })
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 mask; varying vec4 vMask; varying vec3 vW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMask = mask; vW = (modelMatrix * vec4(position,1.)).xyz;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec4 vMask; varying vec3 vW; uniform sampler2D tG, tGn, tA, tAn, tS, tSn, tM;
          vec3 bump; float wet, pool;
          // Mixes two shifted copies of a texture, switching with slow noise, so no repeat can be seen.
          vec2 px, py; // how far p moves from one pixel to the next
          vec3 loose(sampler2D t, float size, vec2 p, float k) {
            float i = floor(k), f = smoothstep(.25, .75, fract(k)); vec2 uv = p * size;
            return mix(textureGrad(t, uv + sin(vec2(3., 7.) * i), px * size, py * size).rgb, textureGrad(t, uv + sin(vec2(3., 7.) * (i + 1.)), px * size, py * size).rgb, f);
          }
          float soft(vec2 p) { return texture2D(tM, p / 32.).b; }`)
        .replace('#include <map_fragment>', `
          vec2 p = vW.xz; px = dFdx(p); py = dFdy(p); float dist = length(vViewPosition), far = smoothstep(40., 260., dist);
          float n1 = soft(p * .23), n2 = soft(p * 1.3 + 9.), n3 = soft(p * .035), slow = soft(p * .21) * 7.;
          vec3 turf = loose(tG, .42, p, slow);
          float lum = dot(turf, vec3(.3, .6, .1));
          // The lawn by the yard is mown and yellowish; further out the ground lies dark under long grass.
          float open = 1. - smoothstep(1., 7., max(abs(p.x) - 13., max(p.y - 12.6, -13. - p.y)));
          vec3 g = turf * mix(vec3(.95,.88,.68), vec3(.66,.72,.4), smoothstep(.3,.7,n1)) * (.62 + .6 * n2);
          g *= mix(mix(.55, 1., far), 1., open);
          vec3 field = mix(vec3(.17,.15,.055), vec3(.085,.125,.036), smoothstep(.35,.62,n3)) * (.85 + .3 * n1);
          g = mix(g, field, vMask.y * smoothstep(30., 90., length(p)));
          float marsh = 1. - smoothstep(.7, 1.1, length((p - vec2(-168., 46.)) / vec2(34., 26.)) + (n1 - .5) * .4);
          g = mix(g, vec3(.13,.105,.035) * (.6 + .8 * n2), marsh * .8);
          vec3 litter = mix(vec3(.022,.024,.011), vec3(.05,.036,.018), n2) * (.6 + 1.6 * lum);
          g = mix(g, litter, smoothstep(.25, .8, vMask.x) * .9);
          bool rocky = vMask.z + vMask.w > .01 || max(abs(p.x) - 22., abs(p.y) - 20.) < 0.;
          vec3 stones = (rocky ? loose(tS, .5, p, slow) : vec3(.2)) * mix(vec3(.5,.49,.47), vec3(.92,.9,.86), n2);
          // Bare rock and gravel round the island
          g = mix(g, stones * (.55 + .6 * n1), smoothstep(.25, .6, vMask.w + (n2 - .5) * .5) * (1. - marsh));
          // Tarmac yard, and a path down to the dock. Grass and gravel eat into the edge.
          float yard = max(abs(p.x - 1.) - 10.5, max(p.y - 9.6, -14. - p.y));
          yard = min(yard, max(abs(p.x) - 1.75, max(p.y - 13.4, -p.y))) + (n2 - .5) * .9 + (n1 - .5) * 1.2 + (lum - .12) * 1.5;
          float tar = 1. - smoothstep(-.05, .05, yard);
          float side = max(max(p.x + 6.1, -10.4 - p.x), max(p.y - 3.4, -13. - p.y)) + (n2 - .5) * 1.1; // gravel between the houses
          float grit = max(1. - smoothstep(-.1, .1, side), (1. - smoothstep(.1, .75, yard + (n2 - .5) * 1.4)) * (1. - tar));
          grit = max(grit, smoothstep(.35, .65, vMask.z + (n2 - .5) * .5));
          tar *= smoothstep(-.1, .1, side + .25);
          vec3 a = vec3(0.); float crack = 0.; pool = 0.;
          if (tar > .001) {
            a = loose(tA, .33, p, slow) * mix(vec3(.78,.76,.73), vec3(1.12,1.08,1.), smoothstep(.25,.75, soft(p * .5 + 2.)));
            float fine = 1. - smoothstep(9., 26., dist);
            a *= mix(1., .62 + .76 * soft(p * 74.), fine * .5) * (.86 + .28 * soft(p * 2.7));
            a = mix(a, stones, smoothstep(.56, .74, soft(p * .9 + 21.) + .12 * smoothstep(-1.4, 0., yard)) * .5 * step(.45, soft(p * 38.))); // loose grit
            // Patched strips are darker and smoother
            vec2 r1 = abs(p - vec2(4.6, 7.)) - vec2(1.5, .65); a *= mix(.7, 1., smoothstep(-.02, .03, max(r1.x, r1.y) + (n2 - .5) * .1));
            // Old tarmac cracks in wide lines, with a fine web here and there.
            vec2 lines = texture2D(tM, p / 9. + .17).rg * vec2(.15, .03);
            float wide = .002 + .022 * smoothstep(.35, .75, soft(p * 2.3 + 5.));
            crack = (1. - smoothstep(wide * .4, wide + .004 + dist * .0012, lines.x)) * smoothstep(.42, .58, soft(p * .7 + 11.));
            crack = max(crack, (1. - smoothstep(.001, .006 + dist * .001, lines.y)) * smoothstep(.55, .66, soft(p * .55 + 40.)) * .6);
            float weeds = crack * smoothstep(.55, .75, soft(p * 1.9 + 3.));
            a = mix(a, vec3(.018,.017,.015), crack * .75); a = mix(a, turf * vec3(.45,.6,.3), weeds * .7);
            float low = soft(p * .42 + 17.) + (soft(p * 5.) - .5) * .05;
            float damp = smoothstep(.56, .675, low); pool = smoothstep(.67, .682, low) * (1. - smoothstep(-.5, -.1, yard));
            a *= mix(1., .55, damp); a = mix(a, a * .35 + vec3(.004), pool); wet = damp * .55;
          }
          vec3 c = mix(mix(g, stones, grit), a, tar);
          // Mud and wet stones along the waterline
          float shore = 1. - smoothstep(${(WATER_Y + 0.02).toFixed(2)}, ${(WATER_Y + 0.3).toFixed(2)}, vW.y + (n2 - .5) * .25);
          c = mix(c, mix(vec3(.04,.036,.026) * (.6 + n2), stones * .35, vMask.w), shore * .9);
          // Less sky reaches the ground right beside the buildings.
          vec2 q = max(abs(p - vec2(0., -4.)) - vec2(6.2, 8.2), 0.); vec2 q2 = max(abs(p - vec2(-14.2, -3.)) - vec2(4.4, 5.), 0.);
          float door = step(4., p.y) * (1. - smoothstep(2.2, 3., abs(p.x)));
          float ao = 1. - .55 * exp(-length(q) / .8) * (1. - door * .7) - .5 * exp(-length(q2) / .9);
          diffuseColor.rgb = c * max(ao, .25);
          vec3 tn = vec3(0.);
          if (far < 1.) tn = (tar > .5 ? loose(tAn, .33, p, slow) : grit > .5 ? loose(tSn, .5, p, slow) : loose(tGn, .42, p, slow)) * 2. - 1.;
          bump = vec3(tn.x, 0., -tn.y) * (1. - far) * mix(1.1, .8, tar) * (1. - pool); wet = max(wet, shore);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roughness, .45, wet), .04, pool);')
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(bump, 0.)).xyz);')
    }
    return m
  }, [])
  // Drawn last of the solid things, so no work goes into ground that trees, houses or water hide.
  return <mesh geometry={geo} material={mat} renderOrder={1} receiveShadow />
}

// ---- Grass, reeds and fallen leaves ------------------------------------

/** A tuft of curved, tapering blades. The colour runs from dark at the root to pale at the tip. */
function tuft(blades: number, spread: number, droop: number, width: number, seed: number, parts = 3) {
  const pos: number[] = [], col: number[] = [], nrm: number[] = [], idx: number[] = []
  for (let b = 0; b < blades; b++) {
    const a = hash(b, seed) * 6.283, r = Math.sqrt(hash(b, seed + 1)) * spread, out = hash(b, seed + 2) * droop, h = 0.55 + hash(b, seed + 3) * 0.45
    const cx = Math.cos(a), cz = Math.sin(a), turn = a + 1.57 + (hash(b, seed + 4) - 0.5) * 1.5
    const tx = Math.cos(turn), tz = Math.sin(turn), base = pos.length / 3
    for (let k = 0; k <= parts; k++) {
      const t = k / parts, w = width * (1 - t) ** 0.7, lean = out * t * t
      const x = cx * (r + lean), z = cz * (r + lean), y = h * t * (1 - 0.25 * out * t)
      for (const s of k < parts ? [-1, 1] : [0]) {
        pos.push(x + tx * w * s, y, z + tz * w * s)
        nrm.push(cx * 0.35, 1, cz * 0.35)
        const v = 0.22 + 0.78 * t
        col.push(v * (0.9 + 0.25 * t), v, v * 0.8)
      }
      if (k < parts - 1) { const i = base + k * 2; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2) }
    }
    const tip = base + parts * 2 - 2
    idx.push(tip, tip + 1, tip + 2)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nrm), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3))
  g.setIndex(idx)
  return g
}

export function Meadow() {
  const mat = useMemo(() => {
    const m = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 1, envMapIntensity: 0.85 })
    // Light both faces of a blade as if it pointed at the sky.
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;') }
    return m
  }, [])
  const shapes = useMemo(() => ({ turf: tuft(12, 0.14, 0.5, 0.005, 1, 2), long: tuft(17, 0.28, 0.55, 0.008, 2, 2), stalks: tuft(11, 0.26, 0.16, 0.012, 3, 2), heath: tuft(26, 0.45, 0.8, 0.02, 4, 2) }), [])
  const onYard = (x: number, z: number) => (Math.abs(x - 1) < 10.7 && z < 9.7 && z > -14) || (Math.abs(x) < 2 && z < 14) || (x > -19 && x < -6 && Math.abs(z + 2) < 6.2)
  const straw = new Color(0.21, 0.165, 0.06)
  // Mown grass round the tarmac: short, thin and trodden, bright where it is new.
  const turf = scatter(8000, 11, (a, b, c, o, col) => {
    const x = a < 0.62 ? (a / 0.62 - 0.5) * 36 : (hash(a, 5) < 0.5 ? -1 : 1) * (10.5 + b * 7), z = a < 0.62 ? 8.9 + b * 4.2 : -14 + c * 24
    const y = heightAt(x, z)
    if (onYard(x, z) || y < WATER_Y + 0.12) return false
    o.position.set(x, y - 0.012, z)
    const s = (0.045 + 0.075 * hash(c, b)) * (0.7 + 0.6 * Math.abs(Math.sin(x * 0.9 + z * 0.6)))
    o.scale.set(1, s, 1)
    col.setRGB(0.1, 0.125, 0.042).multiplyScalar(0.75 + 0.6 * hash(b * 77, a)).lerp(straw, hash(a * 31, c) ** 2 * 0.75)
    return true
  })
  // Long grass on the banks and outside the yard, with straw in it.
  const long = scatter(6500, 17, (a, b, c, o, col) => {
    const x = (a - 0.5) * 92, z = 14.5 - b ** 1.3 * 42, y = heightAt(x, z)
    const lawn = Math.abs(x) < 15 && z > -14 && z < 12.1
    if (onYard(x, z) || lawn || y < WATER_Y + 0.06 || y > 9 || (Math.abs(x) < 2.6 && z > 10)) return false
    if (x < -19.5 && z < 3 && z > -9 && Math.sin(x * 0.7) < 0.5) return false // the gravel lots
    o.position.set(x, y - 0.02, z)
    const s = (0.2 + c * 0.4) * (0.6 + 0.65 * Math.abs(Math.sin(x * 0.31 + z * 0.5)))
    o.scale.set(1.15, s, 1.15)
    col.setRGB(0.07, 0.085, 0.017).multiplyScalar(0.8 + 0.6 * hash(b * 77, a)).lerp(straw, hash(a * 13, b) ** 1.6 * 0.8)
    return true
  })
  const reeds = scatter(3600, 41, (a, b, c, o, col) => {
    const x = a < 0.75 ? -5 - (a / 0.75) * 130 : 20 + a * 60 * b, z = 11 + c * 9 + Math.max(0, -x - 70) * 0.28 + (x < -110 ? c * 12 : 0), y = heightAt(x, z)
    const bed = Math.sin(x * 0.33) + Math.sin(x * 0.11 + 2)
    if (y > WATER_Y + 0.12 || y < WATER_Y - 0.75 || bed < (x < -70 ? -0.6 : 0.1)) return false
    o.position.set(x, Math.max(y, WATER_Y - 0.25), z)
    o.scale.set(1, (0.75 + hash(a * 99, b) * 0.75) * (x > -14 ? 0.7 : 1), 1)
    col.setRGB(0.1, 0.135, 0.036).lerp(straw, hash(b * 99, a) * 0.85)
    return true
  })
  // Heather, bilberry and moss tufts under the pines on Tronoya
  const heath = scatter(1900, 61, (a, b, c, o, col) => {
    const x = 20 + a * 78, z = 77 + b * 33, y = heightAt(x, z)
    if (y < WATER_Y + 0.35) return false
    o.position.set(x, y - 0.05, z)
    const s = 0.7 + c * 0.9
    o.scale.set(s, s * (0.35 + 0.3 * hash(a, c)), s)
    col.setRGB(0.055, 0.075, 0.024)
    const k = hash(b, c)
    if (k > 0.72) col.setRGB(0.12, 0.055, 0.06)
    else if (k < 0.2) col.lerp(straw, 0.5)
    return true
  })
  const leaves = scatter(700, 71, (a, b, c, o, col) => {
    // Blown into the corners and the edges of the tarmac more than the middle
    const x = 1 + Math.sign(a - 0.5) * Math.abs(a * 2 - 1) ** 0.7 * 13, z = 11.5 - b ** 1.3 * 20
    if (Math.abs(x) < 6.4 && z < 4.3) return false
    o.position.set(x, heightAt(x, z) + 0.006, z)
    o.rotation.set((c - 0.5) * 0.3, c * 40, (a * 9 % 1 - 0.5) * 0.3)
    o.scale.setScalar(0.022 + c * 0.028)
    col.set(['#8a5a2c', '#a88434', '#5e3b20', '#8c8a3c', '#6f4a2a', '#b08a3a'][Math.floor(c * 5.99)])
    return true
  })
  const leaf = useMemo(() => {
    // A folded birch leaf
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1.1, 0.02, 0, -0.45, 0.16, 0.55, 0.35, 0.12, 0.42, 1.05, 0.1, 0, 0.35, 0.12, -0.42, -0.45, 0.16, -0.55, 0, 0, 0]), 3))
    g.setIndex([0, 1, 6, 1, 2, 6, 2, 3, 6, 3, 4, 6, 4, 5, 6, 5, 0, 6])
    g.computeVertexNormals()
    return g
  }, [])
  return (
    <>
      <group ref={skipMirror}>
        <instancedMesh ref={turf} args={[shapes.turf, mat, 8000]} receiveShadow />
        <instancedMesh ref={long} args={[shapes.long, mat, 6500]} receiveShadow />
        <instancedMesh ref={leaves} args={[leaf, undefined, 700]}><meshStandardMaterial side={DoubleSide} roughness={0.7} /></instancedMesh>
      </group>
      <instancedMesh ref={reeds} args={[shapes.stalks, mat, 3600]} />
      <instancedMesh ref={heath} args={[shapes.heath, mat, 1900]} />
    </>
  )
}
