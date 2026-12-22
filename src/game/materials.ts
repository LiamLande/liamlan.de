import { DoubleSide, Material, MeshBasicMaterial, MeshStandardMaterial, MeshStandardMaterialParameters, NoColorSpace, Vector2 } from 'three'
import { assets } from './assets'
import { NOISE, SUN } from './light'
import { boardPapers, clubFlag, hullSkin, paneTexture, softSpot, wornDoor } from './textures'

// The real boathouse by Jonsvatnet, seen from the lake: gable roof, one wide doorway.
export const EAVE = 4, RISE = 3, HALF = 6.2
export const roofAt = (x: number) => EAVE + RISE * (1 - Math.abs(x) / HALF)
export const DOOR = { half: 2.6, top: 3.42 }
/** Fluorescent tubes: x, z of the middle of each fitting. They run along z. */
export const TUBES: [number, number][] = [[-1.7, -9.6], [2.1, -8.2], [-1.7, -4.2], [2.6, -2.6], [-1.7, 1]]
export const TUBE_Y = 3.72
/** Middle of each side window, along z. */
export const WINDOWS = [-9, -5, 0.6]

const mapped = (name: 'redwall' | 'redsiding' | 'deck' | 'board' | 'ply' | 'floor' | 'asphalt', depth: number): MeshStandardMaterialParameters =>
  ({ map: assets.map[name], normalMap: assets.map[`${name}_n`], normalScale: new Vector2(depth, depth) })

function scanned() {
  // These pictures are laid out for glTF models: first row at the top.
  const { props: map, props_r: r } = assets.map
  map.flipY = r.flipY = false
  r.colorSpace = NoColorSpace
  return { map, roughnessMap: r, metalnessMap: r, metalness: 0.9 }
}

const WORLD = {
  vertex: ['#include <begin_vertex>', `#include <begin_vertex>
    vWorld = (modelMatrix * vec4(position, 1.)).xyz;`],
  pick: (s: { vertexShader: string; fragmentShader: string }, common: string) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorld;').replace(WORLD.vertex[0], WORLD.vertex[1])
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWorld;\n${common}`)
  },
}

// ---- Light inside -------------------------------------------------------

const num = (v: number) => v.toFixed(3)
/**
 * Inside, the light comes from the open doorway, three windows, the tubes and the computer screen.
 * It is worked out per pixel from their size and place, so no lamps or extra shadow maps are needed.
 */
const ROOM = /* glsl */ `
  float patchOf(vec3 v, vec3 n, vec3 facing, float area){ float d2 = dot(v, v) + .2; vec3 l = v / sqrt(d2);
    return area * max(dot(n, l) * .85 + .15, 0.) * max(dot(-l, facing), 0.) / d2; }
  // From out in the daylight the room looks nearly black; your eyes adjust as you step in.
  float eye(){ return mix(1.7, .34, smoothstep(1.5, 8.5, cameraPosition.z)); }
  // Shells in the racks keep the light from the wall behind them.
  float racked(vec3 p){ return mix(mix(.22, 1., smoothstep(-5.9, -3.7, p.x)), 1., smoothstep(3.3, 4.1, p.y)); }
  vec3 bounce(vec3 p, vec3 n){
    float deep = exp((p.z - 4.) / 4.2);
    float side = min(6. - abs(p.x), p.z + 12.);
    float k = mix(.55, 1., smoothstep(0., 1.1, side)) * mix(1., .45, smoothstep(3.9, 6.6, p.y)) * mix(.6, 1., smoothstep(0., .7, p.y + n.y));
    return vec3(1., .94, .85) * (.15 + .55 * deep) * k * (1. - .25 * n.y);
  }
  vec3 roomLight(vec3 p, vec3 n){
    vec3 e = vec3(0.), sky = vec3(.93, 1., 1.08) * 1.5;
    const vec3 IN = vec3(0., 0., -1.);
    for (int i = 0; i < 4; i++) e += sky * patchOf(vec3(-1.95 + 1.3 * float(i), 2.3, 4.1) - p, n, IN, 2.9);
    e += vec3(.42, .43, .36) * patchOf(vec3(0., .5, 4.1) - p, n, IN, 5.4);
    ${WINDOWS.map((z) => `e += sky * .75 * patchOf(vec3(5.95, 2.2, ${num(z)}) - p, n, vec3(-1., 0., 0.), 1.2);`).join('\n    ')}
    vec3 t = vec3(0.);
    ${TUBES.map(([x, z]) => `{ vec3 v = vec3(${num(x)}, ${num(TUBE_Y)}, clamp(p.z, ${num(z - 0.7)}, ${num(z + 0.7)})) - p; float d2 = dot(v, v) + .12;
      t += (.25 + .75 * smoothstep(-.1, .5, v.y / sqrt(d2))) * max(dot(n, v) / sqrt(d2) * .85 + .15, 0.) / d2; }`).join('\n    ')}
    e += t * vec3(1., .95, .8) * 6.;
    e *= racked(p);
    e += vec3(.75, .9, 1.) * patchOf(vec3(5.42, 1.17, -2.5) - p, n, vec3(-1., 0., 0.), .3);
    return (e + bounce(p, n) * mix(.45, 1., racked(p))) * eye();
  }
  /** What a shiny surface sees: the bright doorway, the tubes, or the dim room. */
  vec3 roomMirror(vec3 p, vec3 r, float rough, vec3 env){
    vec3 c = bounce(p, r) * .22;
    if (r.z > 0.) { float t = (4. - p.z) / max(r.z, .01), s = .05 + rough * min(t, 9.) * .6; vec2 h = p.xy + r.xy * t;
      c = mix(c, env, smoothstep(-s, s, ${num(DOOR.half)} - abs(h.x)) * smoothstep(-s, s, ${num(DOOR.top)} - h.y)); }
    if (r.y > .02) { float t = (${num(TUBE_Y)} - p.y) / r.y, w = .035 + rough * rough * abs(t) * 1.4;
      if (t > 0.) { vec2 h = p.xz + r.xz * t;
        ${TUBES.map(([x, z]) => `c += vec3(1., .95, .8) * 9. * .035 / w * exp(-(pow(h.x - ${num(x)}, 2.) + pow(max(abs(h.y - ${num(z)}) - .7, 0.), 2.)) / (w * w));`).join('\n        ')} } }
    return c * racked(p) * eye();
  }`

function indoors(p: MeshStandardMaterialParameters, look = '') {
  const m = new MeshStandardMaterial({ vertexColors: true, ...p })
  m.onBeforeCompile = (s) => {
    WORLD.pick(s, (look ? NOISE : '') + ROOM)
    if (look) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${look}`)
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      #ifdef USE_ENVMAP
        { vec3 wn = inverseTransformDirection(normal, viewMatrix), wr = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
          irradiance = roomLight(vWorld, wn);
          radiance = roomMirror(vWorld, wr, roughnessFactor, radiance);
          // Sun and shadow only reach in just behind the doorway.
          float t = (4. - vWorld.z) / ${num(SUN.z)};
          float lit = smoothstep(.3, -.3, vWorld.y + t * ${num(SUN.y)} - ${num(DOOR.top)});
          reflectedLight.directDiffuse *= lit; reflectedLight.directSpecular *= lit; }
      #endif`)
  }
  m.customProgramCacheKey = () => `room${look}`
  return m
}

const FLOOR = /* glsl */ `{
  vec2 q = vWorld.xz;
  float big = fbm(q * .45), mid = fbm(q * 1.7 + 9.), fine = vn(q * 38.);
  // Oil, old water marks and the lighter path worn by many feet.
  float stain = smoothstep(.5, .72, mid) * .2 + smoothstep(.58, .74, fbm(q * .9 + 31.)) * .32;
  float path = smoothstep(1.9, .5, abs(q.x + .3 + .5 * sin(q.y * .5))) * .2;
  float ring = smoothstep(.04, .0, abs(length(fract(q * .37 + .2) - .5) - .3 - .06 * mid)) * smoothstep(.45, .6, big) * .2;
  float wet = smoothstep(1.6, 3.9, q.y + (mid - .5) * 3.4);
  float joint = min(abs(fract(q.y / 4. + .02) - .5) * 4., abs(q.x - .06 * vn(vec2(q.y * 2., 1.)) + 1.2));
  float crack = smoothstep(.012, .002, abs(vn(q * .8 + 3.) - .5 + .06 * (vn(q * 9.) - .5))) * smoothstep(.5, .65, big);
  diffuseColor.rgb *= (.62 + .62 * big + .14 * fine) * (1. - stain) * (1. + path) * (1. - ring) * (1. - .34 * wet);
  diffuseColor.rgb *= 1. - .6 * smoothstep(.012, .004, joint) - .5 * crack;
  diffuseColor.rgb *= mix(vec3(1.), vec3(1.06, .97, .84), mid);
  roughnessFactor = mix(.62 + .3 * mid, .24, wet * smoothstep(.4, .62, mid + .1)) - .12 * path;
}`

const once = <T,>(make: () => T) => { let v: T | undefined; return () => (v ??= make()) }

const glow = (r: number, g: number, b: number) => new MeshBasicMaterial({ color: [r, g, b] as unknown as number })
const shade = once(() => new MeshBasicMaterial({ map: softSpot(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }))

/** Materials for everything under the roof. */
export const indoor = once((): Record<string, Material> => ({
  board: indoors({ ...mapped('board', 1.2), roughness: 0.85 }),
  ply: indoors({ ...mapped('ply', 0.7), roughness: 0.72 }),
  floor: indoors({ ...mapped('floor', 1.2), roughness: 0.7 }, FLOOR),
  matte: indoors({ roughness: 0.88 }),
  plain: indoors({ roughness: 0.42 }),
  gloss: indoors({ map: hullSkin(), roughness: 0.17, side: DoubleSide }),
  metal: indoors({ metalness: 0.85, roughness: 0.36 }),
  props: indoors(scanned()),
  papers: indoors({ map: boardPapers(), roughness: 0.8 }),
  pane: new MeshBasicMaterial({ map: paneTexture() }),
  tube: glow(3.4, 3.25, 2.8),
  shade: shade(),
}))

// ---- Outside ------------------------------------------------------------

/** Painted boards: less sky reaches them under the eaves, rain bleaches them and dirt splashes up from the ground. */
const EAVES = /* glsl */ `if (abs(vWorld.x) < 6.6 && vWorld.z < 4.6) {
  float under = ${EAVE + RISE}. - ${num(RISE / HALF)} * abs(vWorld.x) - vWorld.y;
  float shade = mix(.42, 1., smoothstep(-.1, .75, under)) * mix(.6, 1., smoothstep(0., .8, vWorld.y));
  float lintel = 1. - .35 * smoothstep(.4, 0., abs(vWorld.y - ${num(DOOR.top)})) * step(vWorld.y, ${num(DOOR.top + 0.05)});
  diffuseColor.rgb *= under > -.1 ? shade * lintel : 1.;
}`
const WALL = /* glsl */ `${EAVES}
{ float a = vWorld.x + vWorld.z, streak = fbm(vec2(a * 9., vWorld.y * .55)), blot = fbm(vec2(a * .7, vWorld.y * .9 + 4.));
  diffuseColor.rgb *= .8 + .42 * streak * (.6 + .8 * blot);
  // Bleached patches, and green growth near the ground.
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.4))) * vec3(1.25, 1., .92), .3 * smoothstep(.5, .75, streak * .6 + blot * .5));
  float low = smoothstep(.75, .02, vWorld.y + (streak - .5) * .7);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.055, .05, .036), .55 * low); }`

const STONE = /* glsl */ `{ float a = vWorld.x + vWorld.z, n = fbm(vWorld.xz * 2.3 + vWorld.y * 3.), low = fbm(vec2(a * 4., vWorld.y * 1.5));
  diffuseColor.rgb *= .7 + .5 * n;
  // Moss and water marks on the sides.
  float up = abs(inverseTransformDirection(normalize(vNormal), viewMatrix).y);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075, .085, .035), (1. - up) * .75 * smoothstep(.4, .62, low));
  diffuseColor.rgb *= mix(1., .5, (1. - up) * smoothstep(-.35, -.6, vWorld.y)); }`

function outdoors(p: MeshStandardMaterialParameters, look = '') {
  const m = new MeshStandardMaterial({ vertexColors: true, ...p })
  if (look) {
    m.onBeforeCompile = (s) => {
      WORLD.pick(s, NOISE)
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n${look}`)
    }
    m.customProgramCacheKey = () => look
  }
  return m
}

/** Materials for everything in the open. */
export const outdoor = once((): Record<string, Material> => ({
  red: outdoors({ ...mapped('redwall', 0.8), roughness: 0.78 }, WALL),
  siding: outdoors({ ...mapped('redsiding', 1), roughness: 0.74 }, WALL),
  white: outdoors({ color: '#d2d0c8', normalMap: assets.map.redwall_n, normalScale: new Vector2(0.35, 0.35), roughness: 0.6 }, WALL),
  door: outdoors({ map: wornDoor(), normalMap: assets.map.ply_n, normalScale: new Vector2(0.4, 0.4), roughness: 0.55 }, EAVES),
  roof: outdoors({ color: '#1b1d1f', roughness: 0.45, metalness: 0.3 }),
  concrete: outdoors({ ...mapped('asphalt', 0.6), color: '#cfcbc2', roughness: 0.95 }, STONE),
  tar: outdoors({ ...mapped('asphalt', 1), color: '#a19d94', roughness: 0.93 }),
  deck: outdoors({ ...mapped('deck', 1), roughness: 0.82 }),
  glass: outdoors({ color: '#0b0f10', roughness: 0.04, metalness: 0.15 }),
  matte: outdoors({ roughness: 0.88 }),
  plain: outdoors({ roughness: 0.42 }),
  metal: outdoors({ metalness: 0.8, roughness: 0.42 }),
  props: outdoors(scanned()),
  flag: outdoors({ map: clubFlag(), alphaTest: 0.5, side: DoubleSide, roughness: 0.65 }),
  shade: shade(),
}))
