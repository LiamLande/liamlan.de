import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  BackSide, Mesh, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry,
} from 'three'
import { assets } from './assets'

// ---- Sky ----------------------------------------------------------------

const SKY_TURN = 2.2
function skyMaterial() {
  return new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms: { map: { value: assets.map.sky }, uGround: { value: 0 } },
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `varying vec3 vD; uniform sampler2D map; uniform float uGround;
      void main(){ vec3 d = normalize(vD);
        float a = atan(d.z, d.x) / 6.2831853 + ${(SKY_TURN / 6.2831853).toFixed(4)};
        float y = max(asin(clamp(d.y,-1.,1.)) / 3.14159265, 0.004);
        vec2 uv = vec2(a, 1. - (.5 - y) * 2048. / 1080.);
        // The seam in atan would otherwise pick the smallest mipmap.
        vec2 dx = dFdx(uv), dy = dFdy(uv); dx.x -= floor(dx.x + .5); dy.x -= floor(dy.x + .5);
        vec3 c = textureGrad(map, uv, dx, dy).rgb * 3.2;
        c = mix(c, vec3(.05,.06,.04), uGround * smoothstep(0., -.12, d.y));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}

export function Sky() {
  const ref = useRef<Mesh>(null)
  const { gl, scene } = useThree()
  const mat = useMemo(skyMaterial, [])
  useEffect(() => {
    // Light the whole scene with the sky itself, plus dark ground below the horizon.
    const m = skyMaterial()
    m.uniforms.uGround.value = 1
    const s = new Scene()
    s.add(new Mesh(new SphereGeometry(10, 48, 32), m))
    const gen = new PMREMGenerator(gl)
    const env = gen.fromScene(s, 0.01)
    scene.environment = env.texture
    gen.dispose()
    return () => { scene.environment = null; env.dispose() }
  }, [gl, scene])
  useFrame(({ camera }) => ref.current?.position.copy(camera.position))
  return <mesh ref={ref} material={mat} renderOrder={-1} frustumCulled={false}><sphereGeometry args={[1700, 48, 32]} /></mesh>
}
