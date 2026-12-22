import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  BufferAttribute, BufferGeometry, DepthTexture, HalfFloatType, LinearMipmapLinearFilter, Matrix4, Mesh, Object3D, PerspectiveCamera, Plane, ShaderMaterial,
  Vector3, Vector4, WebGLRenderTarget,
} from 'three'
import { GRID, assets, gridAt } from './assets'
import { HAZE, HAZE_DENSITY, NOISE } from './light'
import { SKY, skyUniforms } from './Sky'
import { WATER_Y, game } from './state'

/** Small things the lake leaves out of its mirror image, to save drawing them twice. */
const notMirrored = new Set<Object3D>()
export const skipMirror = (o: Object3D | null) => { if (o) notMirrored.add(o); return () => { if (o) notMirrored.delete(o) } }

// ---- What the boat does to the lake -------------------------------------

/** Where the boat is, set once a frame. The lake draws its wake from this. Heading as in game.boat, speed v in m/s. */
export const wake = { x: 0, z: 0, heading: 0, v: 0 }

const puddles = Array.from({ length: 16 }, () => ({ x: 0, z: 0, born: -99, strength: 0 }))
let nextPuddle = 0
const PUDDLE_LIFE = 12
/** Call once for each blade as it leaves the water, with the spot in world metres. */
export function puddle(x: number, z: number, strength = 1) {
  Object.assign(puddles[nextPuddle++ % puddles.length], { x, z, born: game.time, strength })
}

// ---- The lake -----------------------------------------------------------

/** Draws the scene upside down into a texture, so the lake mirrors the real boathouse, trees and sky. */
class Mirror {
  target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 2, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, anisotropy: 8, depthTexture: new DepthTexture(4, 4) })
  /** World to mirror picture, and back. */
  matrix = new Matrix4()
  inverse = new Matrix4()
  private cam = new PerspectiveCamera()
  private pos = new Vector3()
  private aim = new Vector3()
  private rot = new Matrix4()
  private plane = new Plane()
  private clip = new Vector4()
  private q = new Vector4()
  private n = new Vector3(0, 1, 0)

  render(gl: import('three').WebGLRenderer, scene: import('three').Scene, camera: PerspectiveCamera, hide: Object3D) {
    const { cam, pos, aim, rot, clip, q } = this
    camera.updateMatrixWorld()
    pos.setFromMatrixPosition(camera.matrixWorld)
    if (pos.y < WATER_Y + 0.02) return
    rot.extractRotation(camera.matrixWorld)
    aim.set(0, 0, -1).applyMatrix4(rot)
    cam.up.set(0, 1, 0).applyMatrix4(rot).reflect(this.n)
    cam.position.set(pos.x, 2 * WATER_Y - pos.y, pos.z)
    cam.lookAt(aim.add(pos).setY(2 * WATER_Y - aim.y))
    cam.far = camera.far
    cam.updateMatrixWorld()
    cam.projectionMatrix.copy(camera.projectionMatrix)
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse)
    // Cut away everything below the surface by moving the near plane onto the water.
    this.plane.setFromNormalAndCoplanarPoint(this.n, aim.set(0, WATER_Y - 0.03, 0)).applyMatrix4(cam.matrixWorldInverse)
    clip.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant)
    const e = cam.projectionMatrix.elements
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14])
    clip.multiplyScalar(2 / clip.dot(q))
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w
    this.inverse.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse).invert()
    const shadows = gl.shadowMap.autoUpdate
    gl.shadowMap.autoUpdate = false
    hide.visible = false
    notMirrored.forEach((o) => { o.visible = false })
    gl.setRenderTarget(this.target)
    gl.clear()
    gl.render(scene, cam)
    gl.setRenderTarget(null)
    hide.visible = true
    notMirrored.forEach((o) => { o.visible = true })
    gl.shadowMap.autoUpdate = shadows
  }
}

/** The lake uses the same grid as the terrain, so the depth at each point, and with it the shoreline, is exact. */
function lakeGeometry() {
  const pos = new Float32Array(GRID * GRID * 3), depth = new Float32Array(GRID * GRID), idx: number[] = []
  for (let j = 0, k = 0; j < GRID; j++) for (let i = 0; i < GRID; i++, k++) {
    pos.set([gridAt(i), 0, gridAt(j)], k * 3)
    depth[k] = WATER_Y - ((assets.land.height[k] / 65535) * 400 - 10)
  }
  for (let j = 0; j < GRID - 1; j++) for (let i = 0; i < GRID - 1; i++) {
    const a = j * GRID + i, b = a + 1, c = a + GRID, d = c + 1
    if (Math.max(depth[a], depth[b], depth[c], depth[d]) > 0) idx.push(a, c, b, b, c, d)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('depth', new BufferAttribute(depth, 1))
  g.setIndex(idx)
  return g
}

const vertexShader = /* glsl */ `
  attribute float depth; varying vec3 vP; varying float vDepth;
  void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vDepth = depth; gl_Position = projectionMatrix * viewMatrix * w; }`

const fragmentShader = /* glsl */ `
  varying vec3 vP; varying float vDepth;
  uniform float uT; uniform sampler2D tM, tD, tW; uniform mat4 uM, uMi; uniform vec3 uHaze; uniform vec2 uLens;
  uniform vec4 uPuddle[16], uWake, uArea;
  ${NOISE}
  ${SKY}
  // One layer of ripples: tile size, direction and speed in metres. Ripples finer than a pixel fade
  // out of the picture and into "lost", which widens the reflection instead. That is what stops shimmer.
  vec2 layer(vec2 p, float size, float turn, float speed, float amp, float foot, inout float lost){
    float c = cos(turn), s = sin(turn); mat2 m = mat2(c, -s, s, c);
    float keep = 1. / (1. + pow(foot * 7. / size, 2.));
    lost += amp * amp * (1. - keep * keep);
    return ((texture2D(tW, (m * p + vec2(speed * uT, 0.)) / size).xy - .5) * m) * 7. * amp * keep;
  }

  // Tilt of the surface left by the blades and the hull.
  void boatMarks(vec2 p, float foot, inout vec2 tilt, inout float rough, inout float foam){
    vec2 fwd = vec2(sin(uWake.z), cos(uWake.z)), side = vec2(fwd.y, -fwd.x), q = p - uWake.xy;
    float u = -dot(q, fwd), l = dot(q, side), a = abs(l); vec2 out_ = side * sign(l);
    float power = smoothstep(.3, 4.5, uWake.w);
    // Two narrow V's, from the bow and the stern, each made of short slanting wavelets.
    for (int i = 0; i < 2; i++) {
      float t = u + (i == 0 ? 3.9 : -3.7); if (t < 0.) continue;
      float d = (a - .1 - t * .23) / (.16 + .045 * t);
      float env = exp(-d * d) * exp(-t / 16.) * smoothstep(0., .8, t) * power * (i == 0 ? .12 : .19) * (.35 + 1.3 * vn(p * 1.9 + 9.));
      float ph = (a * .86 - t * .5) * (17. - min(t, 12.) * .6) + (vn(p * 1.3) - .5) * 4.;
      tilt += (out_ * .86 + fwd * .5) * cos(ph) * env / (1. + pow(foot * 5., 2.));
    }
    float t = u - 3.8;
    if (t > 0.) {
      // Smooth, slowly boiling water straight behind the stern.
      float w = a / (.2 + .035 * t), trail = exp(-w * w) * exp(-t / 22.) * power * smoothstep(0., .4, t);
      vec3 b = textureLod(tW, vec2(l * .16, u * .05 + uT * .01), log2(1. + foot * 60.)).xyz - .5;
      tilt += (side * b.x + fwd * b.y) * trail * .5; rough *= 1. - .7 * trail;
    }
    for (int i = 0; i < 16; i++) {
      vec4 k = uPuddle[i]; if (k.w <= 0.) continue;
      vec2 c = p - k.xy; float age = k.z, r = length(c), size = .24 + .13 * sqrt(age) + .025 * age;
      if (r > size * 3. + .6) continue;
      float ring = r - .1 - .42 * age;
      tilt += c / max(r, .05) * cos(ring * 17.) * exp(-ring * ring * 16.) * exp(-age * .9) * .025 * k.w * (1.5 * vn(p * 1.7 + k.xy)) / (1. + pow(foot * 9., 2.));
      // A pair of whirls turning against each other, winding the ripples up into spirals.
      float fade = k.w * exp(-age / 4.) * smoothstep(${PUDDLE_LIFE}., 8., age);
      c = vec2(dot(c, side), dot(c, fwd)) / size;
      vec2 c1 = c - vec2(.6, 0.), c2 = c + vec2(.6, 0.);
      float w1 = exp(-dot(c1, c1) * 1.7), w2 = exp(-dot(c2, c2) * 1.7), body = exp(-dot(c, c) * .55);
      float turn = (w1 - w2) * (1. + min(age, 4.) * .4), cs = cos(turn), sn = sin(turn); mat2 m = mat2(cs, -sn, sn, cs);
      vec3 b = textureLod(tW, m * c * .2 + k.xy * .37, log2(1. + foot * 100. / size)).xyz - .5;
      vec2 s = (b.xy * m) * body * 1.1 / (1. + foot * 12.) + (c1 * w1 + c2 * w2) * .2;
      tilt += (side * s.x + fwd * s.y) * fade; rough *= 1. - .75 * body * fade;
      foam += smoothstep(.62, .85, textureLod(tW, m * c * 1.1 + k.xy, 0.).z) * (w1 + w2) * exp(-age * 1.4) * k.w * .35;
    }
  }

  void main(){
    vec3 to = cameraPosition - vP; float dist = length(to); vec3 v = to / dist; vec2 p = vP.xz;
    vec2 fx = dFdx(p), fy = dFdy(p); float foot = max(min(length(fx), length(fy)), max(length(fx), length(fy)) / 7.);
    float depth = max(vDepth, 0.);

    // Wind: broad ruffled areas with ragged edges, broken by long calm streaks lying along the wind.
    vec2 wp = mat2(.92, -.39, .39, .92) * p + vec2(uT * .35, 0.);
    float gust = fbm(wp * vec2(.009, .016) + 3.);
    float streak = fbm(wp * vec2(.012, .11) + 40.) - .5;
    gust = smoothstep(.36, .62, gust + streak * .5 / (1. + foot * .6));
    float lee = smoothstep(4., 60., p.y - 8.) * .75 + .25; // sheltered by the bank
    float rough = mix(.013, .077, gust * lee) * smoothstep(-.1, .7, depth);

    vec2 tilt = vec2(0.); float foam = 0.;
    if (all(lessThan(abs(p - uArea.xy), uArea.zw))) boatMarks(p, foot, tilt, rough, foam);
    float lost = 0.;
    tilt += (layer(p, 19., .4, .5, .55, foot, lost) + layer(p, 6.1, -.5, .42, .5, foot, lost)
           + layer(p, 4.3, 2.3, .3, .4, foot, lost) + layer(p, 1.7, .9, .22, .5, foot, lost)) * rough;
    float spread = rough * sqrt(lost + .04) + .0015;

    // How far off the reflected thing is. Without this, nearby posts and hulls would smear as much as the far hills.
    vec4 flat_ = uM * vec4(vP, 1.); vec2 uv0 = clamp(flat_.xy / flat_.w, .002, .998);
    float z = texture2D(tD, uv0).r; vec4 hit = uMi * vec4(uv0, z, 1.);
    float reach = z > .99999 ? 400. : clamp(length(hit.xyz / hit.w - vP), .05, 400.);

    // Average the reflection over the tilts inside this pixel. Slopes that face away are hidden from a low
    // eye, so the rest lean towards you and pick up higher sky: the reason ruffled water looks paler.
    vec2 e = normalize(v.xz + 1e-5); vec3 sum = vec3(0.); float tw = 1e-4, fr = 0.;
    float stepUv = max(1.6 * spread * uLens.y, .0012); vec2 gy = vec2(0., stepUv), gx = vec2(max(stepUv * .12, .7 * spread * v.y * uLens.x), 0.);
    for (int i = -2; i <= 2; i++) {
      float q = float(i) * .8; vec2 g = tilt + e * spread * q; vec3 n = normalize(vec3(g.x, 1., g.y));
      float c = max(dot(n, v), 0.), w = exp(-.5 * q * q) * (c + .002), f = .02 + .98 * pow(1. - c, 5.);
      vec3 r = reflect(-v, n); r.y = max(r.y, .003);
      vec4 s = uM * vec4(vP + r * reach, 1.); vec2 uv = s.xy / s.w;
      float inside = s.w > 0. ? smoothstep(1., .96, uv.y) * step(0., uv.y) : 0.;
      vec3 col = inside > 0. ? textureGrad(tM, clamp(uv, .002, .998), gx, gy).rgb : vec3(0.);
      if (inside < 1.) col = mix(skyAt(r, 3.), col, inside); // looking up past the edge of the mirror picture
      sum += min(col, vec3(2.5)) * w * f; fr += w * f; tw += w;
    }
    sum /= tw; fr /= tw;

    // Peaty lake water: brown and see-through at the edge, nearly black a few metres out.
    float through = exp(-depth * 2.6 / max(sqrt(1. - .56 * (1. - v.y * v.y)), .3)) * .75;
    vec3 body = mix(vec3(.02, .023, .013), vec3(.05, .042, .018), exp(-depth * .8));
    foam = min(foam, .6);
    float alpha = 1. - (1. - fr) * through * (1. - foam);
    vec3 col = (sum + body * (1. - fr) * (1. - through)) / max(alpha, .02);
    col = mix(col, vec3(.5, .53, .54), foam);
    col = mix(uHaze, col, exp(-pow(dist * ${HAZE_DENSITY}, 1.15)));
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

export function Water() {
  const ref = useRef<Mesh>(null)
  const { gl, scene, size, viewport } = useThree()
  const mirror = useMemo(() => new Mirror(), [])
  useEffect(() => {
    const k = Math.min(1, 1400 / (size.width * viewport.dpr)) * viewport.dpr * 0.75
    mirror.target.setSize(Math.max(4, Math.round(size.width * k)), Math.max(4, Math.round(size.height * k)))
  }, [mirror, size, viewport.dpr])
  useEffect(() => () => mirror.target.dispose(), [mirror])
  const geo = useMemo(lakeGeometry, [])
  const mat = useMemo(() => new ShaderMaterial({
    transparent: true, vertexShader, fragmentShader,
    uniforms: {
      ...skyUniforms, tM: { value: mirror.target.texture }, tD: { value: mirror.target.depthTexture }, tW: { value: assets.map.waves },
      uM: { value: mirror.matrix }, uMi: { value: mirror.inverse }, uHaze: { value: HAZE }, uLens: { value: [1, 1] },
      uPuddle: { value: puddles.map(() => new Vector4()) }, uWake: { value: new Vector4() }, uArea: { value: new Vector4() },
    },
  }), [mirror])
  // After the World has moved the camera, before the frame is drawn.
  useFrame(({ camera }) => {
    const u = mat.uniforms, e = camera.projectionMatrix.elements
    u.uLens.value = [e[0] / 2, e[5] / 2]
    // Only the water inside this box is checked for wakes and puddles.
    let x0 = wake.x, x1 = x0, z0 = wake.z, z1 = z0
    if (wake.v > 0.3) {
      const x = wake.x - Math.sin(wake.heading) * 34, z = wake.z - Math.cos(wake.heading) * 34
      x0 = Math.min(x0, x) - 9; x1 = Math.max(x1, x) + 9; z0 = Math.min(z0, z) - 9; z1 = Math.max(z1, z) + 9
    }
    puddles.forEach((p, i) => {
      const age = game.time - p.born, on = age < PUDDLE_LIFE
      ;(u.uPuddle.value[i] as Vector4).set(p.x, p.z, age, on ? p.strength : 0)
      if (on) { x0 = Math.min(x0, p.x - 3); x1 = Math.max(x1, p.x + 3); z0 = Math.min(z0, p.z - 3); z1 = Math.max(z1, p.z + 3) }
    })
    ;(u.uArea.value as Vector4).set((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2)
    ;(u.uWake.value as Vector4).set(wake.x, wake.z, wake.heading, wake.v)
    if (ref.current) mirror.render(gl, scene, camera as PerspectiveCamera, ref.current)
  })
  // Drawn after everything solid, but before other see-through things.
  return <mesh ref={ref} geometry={geo} material={mat} position-y={WATER_Y} renderOrder={-0.5} />
}
