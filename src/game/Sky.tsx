import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  BackSide, CylinderGeometry, Mesh, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { assets } from './assets'
import { HAZE, NOISE } from './light'
import { WATER_Y, game } from './state'

// ---- Sky ----------------------------------------------------------------

const SKY_TURN = 2.2
/** Shared by the sky and the lake, which looks up the sky for reflections outside its mirror picture. */
export const skyUniforms = { tSky: { value: null as unknown }, uT: { value: 0 } }

/** skyAt(direction, blur). The clouds drift on a flat layer overhead, so they move fast above you and barely at the horizon. */
export const SKY = /* glsl */ `
  uniform sampler2D tSky;
  vec3 skyTexel(vec3 d, float lod){
    float a = atan(d.z, d.x) / 6.2831853 + ${(SKY_TURN / 6.2831853).toFixed(4)} + 1.; // + 1 keeps rounding away from the picture's edge
    float y = max(asin(clamp(d.y, -1., 1.)) / 3.14159265, .004);
    return textureLod(tSky, vec2(a, 1. - (.5 - y) * 2048. / 1080.), lod).rgb * 3.2;
  }
  vec3 skyAt(vec3 d, float lod){
    // Two copies half a cycle apart. Each starts over while it is faded out.
    float p = fract(uT / 160.), q = fract(p + .5); vec2 wind = vec2(.16, -.07) * max(d.y, 0.);
    vec3 a = normalize(d + vec3(wind.x, 0., wind.y) * (p - .5)), b = normalize(d + vec3(wind.x, 0., wind.y) * (q - .5));
    return mix(skyTexel(a, lod), skyTexel(b, lod), smoothstep(.2, .8, abs(2. * p - 1.)));
  }`

function skyMaterial(ground: number) {
  return new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms: { ...skyUniforms, uGround: { value: ground } },
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `varying vec3 vD; uniform float uT, uGround; ${SKY}
      void main(){ vec3 d = normalize(vD);
        vec3 c = mix(skyAt(d, 0.), vec3(.05,.06,.04), uGround * smoothstep(0., -.12, d.y));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}

export function Sky() {
  const ref = useRef<Mesh>(null)
  const { gl, scene } = useThree()
  const mat = useMemo(() => { skyUniforms.tSky.value = assets.map.sky; return skyMaterial(0) }, [])
  useEffect(() => {
    // Light the whole scene with the sky itself, plus dark ground below the horizon.
    const s = new Scene()
    s.add(new Mesh(new SphereGeometry(10, 48, 32), skyMaterial(1)))
    const gen = new PMREMGenerator(gl)
    const env = gen.fromScene(s, 0.01)
    scene.environment = env.texture
    gen.dispose()
    return () => { scene.environment = null; env.dispose() }
  }, [gl, scene])
  useFrame(({ camera }) => { skyUniforms.uT.value = game.time; ref.current?.position.copy(camera.position) })
  return <><mesh ref={ref} material={mat} renderOrder={-1} frustumCulled={false}><sphereGeometry args={[1700, 48, 32]} /></mesh><Mist /></>
}

/** Thin veils of mist lying on the water far down the lake. */
function Mist() {
  const geo = useMemo(() => mergeGeometries([420, 640, 900, 1200].map((r) => new CylinderGeometry(r, r, 1, 64, 1, true).translate(0, 0.5, 0).scale(1, r * 0.04, 1))), [])
  const mat = useMemo(() => new ShaderMaterial({
    side: BackSide, transparent: true, depthWrite: false, uniforms: { uT: skyUniforms.uT, uHaze: { value: HAZE } },
    vertexShader: `varying vec3 vP; varying vec2 vUv; void main(){ vUv = uv; vP = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP,1.); }`,
    fragmentShader: `varying vec3 vP; varying vec2 vUv; uniform float uT; uniform vec3 uHaze; ${NOISE}
      void main(){
        float n = fbm(vec2(vUv.x * 46. + length(vP.xz) + uT * .004, vUv.y * 1.6 - uT * .003));
        float a = smoothstep(1., 0., vUv.y + (n - .5) * .7) * smoothstep(1., .75, vUv.y) * smoothstep(.2, .8, n) * .34;
        gl_FragColor = vec4(uHaze * 1.12, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), [])
  return <mesh geometry={geo} material={mat} position-y={WATER_Y} frustumCulled={false} />
}
