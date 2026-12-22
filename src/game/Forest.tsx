import { useMemo } from 'react'
import {
  BufferAttribute, BufferGeometry, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Object3D, PlaneGeometry, ShaderMaterial, Vector3,
} from 'three'
import { assets, heightAt } from './assets'
import { HAZE, HAZE_DENSITY, hash } from './light'
import { skipMirror } from './Water'

/** Metres from a spot to the nearest place the camera can be: the yard, the dock or the lane. */
export function fromPaths(x: number, z: number) {
  const box = (x0: number, x1: number, z0: number, z1: number) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1))
  return Math.min(box(-14, 14, -16, 11), box(-1.5, 1.5, 10, 25), box(3, 7.5, 28, 290))
}
/** Trees closer than this are real branches; the rest are pictures of the same trees. */
const NEAR = 37
const BUSH = 10

/** Kinds: 0-4 spruce, 5-7 pine, 8-9 birch, 10-11 bush. Every tree gets its own shade, and some birches have turned. */
const PAINT = /* glsl */ `
  uniform vec3 uHaze;
  vec3 paint(vec3 c, float kind, vec2 r, float dist) {
    float leaf = step(7.5, kind) * smoothstep(1.3, 2., c.g / max(c.b, .001));
    vec3 needles = mix(vec3(.82,.95,1.), vec3(1.4,1.22,.8), r.x) * (kind > 4.5 ? vec3(1.12,1.08,1.05) : vec3(1.));
    vec3 leaves = mix(mix(vec3(.8,.95,.85), vec3(1.25,1.12,.8), r.x / .72), vec3(2.1,1.35,.5), smoothstep(.76, 1., r.x));
    c *= mix(kind > 7.5 ? vec3(1.) : needles, leaves, leaf) * (.86 + .42 * r.y);
    return mix(uHaze, c, exp(-pow(dist * ${HAZE_DENSITY}, 1.15)));
  }
  // Keeps edges one pixel wide at any size, and stops thin twigs vanishing in the small mipmaps.
  float edge(float a, vec2 px) {
    float lod = max(0., .5 * log2(max(dot(px, px), 1.)));
    a *= 1. + lod * .05;
    return clamp((a - .47) / max(fwidth(a), .08) + .5, 0., 1.);
  }`
const OUT = `#include <tonemapping_fragment>
          #include <colorspace_fragment>`

type Tree = { x: number; y: number; z: number; kind: number; flip: number; h: number; id: number }

export function Forest() {
  const { far, near, shadows } = useMemo(() => {
    const src = assets.land.trees, n = src.length / 5
    const away: Tree[] = [], close: Tree[][] = assets.trees.sorts.map(() => [])
    for (let i = 0; i < n; i++) {
      const [x, y, z, k, h] = src.subarray(i * 5, i * 5 + 5)
      const t = { x: (x / 32767) * 1600, y: y / 50 - 0.15, z: (z / 32767) * 1600, kind: k >> 1, flip: k & 1, h: h / 100, id: i }
      if (fromPaths(t.x, t.z) < NEAR) close[t.kind].push(t)
      else away.push(t)
    }
    return { far: pictures(away), near: branches(close), shadows: contact(close.flat()) }
  }, [])
  return (
    <>
      <mesh geometry={far.geometry} material={far.material} frustumCulled={false} />
      {near.map((m, i) => <primitive key={i} object={m} />)}
      <primitive ref={skipMirror} object={shadows} />
    </>
  )
}

/** Far trees: one card each, always turned to the camera. */
function pictures(trees: Tree[]) {
  const n = trees.length, place = new Float32Array(n * 4), look = new Float32Array(n * 4)
  trees.forEach((t, i) => {
    place.set([t.x, t.y, t.z, t.h], i * 4)
    look.set([t.kind * 2 + (hash(t.id, 5) < 0.5 ? 0 : 1), t.flip, hash(t.id, 1), hash(t.id, 2)], i * 4)
  })
  const g = new InstancedBufferGeometry()
  const q = new PlaneGeometry(1, 1).translate(0, 0.5, 0)
  g.index = q.index
  g.setAttribute('position', q.attributes.position)
  g.setAttribute('uv', q.attributes.uv)
  g.setAttribute('place', new InstancedBufferAttribute(place, 4))
  g.setAttribute('look', new InstancedBufferAttribute(look, 4))
  g.instanceCount = n
  const material = new ShaderMaterial({
    alphaToCoverage: true, side: DoubleSide,
    uniforms: { map: { value: assets.map.trees }, uHaze: { value: HAZE }, uSize: { value: assets.trees.sizes.map(([w, h]) => w / h) } },
    vertexShader: `attribute vec4 place, look; varying vec2 vUv; varying vec4 vLook; varying float vDist, vUp; uniform float uSize[${assets.trees.sizes.length}];
      void main(){
        int k = int(look.x * .5 + .01); vec2 to = cameraPosition.xz - place.xz; vec2 r = normalize(vec2(to.y, -to.x));
        float w = uSize[k] * place.w * (.88 + .34 * look.w);
        vec3 p = place.xyz + vec3(r.x, 0., r.y) * position.x * w + vec3(0., position.y * place.w, 0.);
        float u = look.y > .5 ? 1. - uv.x : uv.x;
        vUv = (vec2(mod(look.x, 8.), 2. - floor(look.x / 8. + .01)) + vec2(u, uv.y)) * vec2(.125, 1. / 3.);
        vLook = vec4(float(k), look.yzw); vUp = position.y; vDist = length(cameraPosition - p);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `varying vec2 vUv; varying vec4 vLook; varying float vDist, vUp; uniform sampler2D map; ${PAINT}
      void main(){
        vec4 t = texture2D(map, vUv);
        float a = edge(t.a, fwidth(vUv) * vec2(2048., 1536.));
        if (a < .05 || vUp > .99) discard; // the very top row can pick up the picture above it
        // Little light gets down between the trees.
        vec3 c = t.rgb * mix(.45, 1.1, smoothstep(0., .65, vUp)) * mix(.55, 1., smoothstep(.2, .9, t.a));
        gl_FragColor = vec4(paint(c, vLook.x, vLook.zw, vDist), a);
        ${OUT}
      }`,
  })
  return { geometry: g, material }
}

/** Near trees: trunk and boughs, instanced, one mesh per kind. The light is baked into the corners. */
function branches(kinds: Tree[][]) {
  const material = new ShaderMaterial({
    alphaToCoverage: true, side: DoubleSide,
    uniforms: { map: { value: assets.map.boughs }, uHaze: { value: HAZE } },
    vertexShader: `attribute vec3 look; attribute float shade; varying vec2 vUv; varying vec4 vLook; varying float vDist;
      void main(){
        vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.);
        vUv = uv; vLook = vec4(look, shade); vDist = length(cameraPosition - p.xyz);
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `varying vec2 vUv; varying vec4 vLook; varying float vDist; uniform sampler2D map; ${PAINT}
      void main(){
        vec4 t = texture2D(map, vUv);
        float a = edge(t.a, fwidth(vUv) * vec2(2048., 1024.));
        if (a < .05) discard;
        vec3 c = t.rgb * vLook.w * mix(.65, 1., smoothstep(.2, .9, t.a));
        gl_FragColor = vec4(paint(c, vLook.x, vLook.yz, vDist), a);
        ${OUT}
      }`,
  })
  const o = new Object3D()
  return kinds.flatMap((trees, kind) => {
    if (!trees.length) return []
    const s = assets.trees.sorts[kind], g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(s.position, 3))
    g.setAttribute('uv', new BufferAttribute(s.uv, 2))
    g.setAttribute('shade', new BufferAttribute(s.shade, 1))
    g.setIndex(new BufferAttribute(s.index, 1))
    const m = new InstancedMesh(g, material, trees.length), look = new Float32Array(trees.length * 3)
    trees.forEach((t, i) => {
      const k = t.h / assets.trees.sizes[kind][1], w = k * (0.88 + 0.34 * hash(t.id, 2))
      o.position.set(t.x, t.y, t.z)
      o.rotation.set((hash(t.id, 7) - 0.5) * 0.06, hash(t.id, 6) * 6.283, (hash(t.id, 8) - 0.5) * 0.06)
      o.scale.set(w, k, w)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      look.set([kind, hash(t.id, 1), hash(t.id, 2)], i * 3)
    })
    g.setAttribute('look', new InstancedBufferAttribute(look, 3))
    m.computeBoundingSphere()
    return [m]
  })
}

/** Soft dark patches on the ground under the near trees and bushes. */
function contact(trees: Tree[]) {
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 vUv; void main(){ float d = length(vUv - .5) * 2.; gl_FragColor = vec4(.012, .014, .008, .72 * pow(max(1. - d, 0.), 1.3)); }',
  })
  const m = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, trees.length), o = new Object3D(), up = new Vector3()
  trees.forEach((t, i) => {
    const s = t.kind >= BUSH ? t.h * 1.1 : t.h * 0.3, slope = (dx: number, dz: number) => (heightAt(t.x + dx, t.z + dz) - heightAt(t.x - dx, t.z - dz)) / (s * 0.6)
    o.position.set(t.x, heightAt(t.x, t.z) + 0.03, t.z)
    o.quaternion.setFromUnitVectors(o.up, up.set(-slope(s * 0.3, 0), 1, -slope(0, s * 0.3)).normalize())
    o.scale.setScalar(s)
    o.updateMatrix()
    m.setMatrixAt(i, o.matrix)
  })
  m.computeBoundingSphere()
  return m
}
