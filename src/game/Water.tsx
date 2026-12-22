import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  HalfFloatType, Matrix4, Mesh, Object3D, PerspectiveCamera, Plane, Scene, ShaderMaterial, type Texture, Vector3, Vector4, WebGLRenderTarget,
} from 'three'
import { assets } from './assets'
import { HAZE, HAZE_DENSITY, NOISE } from './light'
import { WATER_Y, game } from './state'

/** Small things the lake leaves out of its mirror image, to save drawing them twice. */
const notMirrored = new Set<Object3D>()
export const skipMirror = (o: Object3D | null) => { if (o) notMirrored.add(o); return () => { if (o) notMirrored.delete(o) } }

// ---- The lake -----------------------------------------------------------

/** Draws the scene upside down into a texture, so the lake mirrors the real boathouse, trees and sky. */
class Mirror {
  target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 2 })
  matrix = new Matrix4()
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

export function Water() {
  const ref = useRef<Mesh>(null)
  const { gl, scene, size, viewport } = useThree()
  const mirror = useMemo(() => new Mirror(), [])
  useEffect(() => {
    const k = Math.min(1, 1400 / (size.width * viewport.dpr)) * viewport.dpr * 0.75
    mirror.target.setSize(Math.max(4, Math.round(size.width * k)), Math.max(4, Math.round(size.height * k)))
  }, [mirror, size, viewport.dpr])
  useEffect(() => () => mirror.target.dispose(), [mirror])
  const mat = useMemo(() => new ShaderMaterial({
    uniforms: { uT: { value: 0 }, tM: { value: mirror.target.texture as Texture }, tW: { value: assets.map.waves }, uM: { value: mirror.matrix }, uHaze: { value: HAZE } },
    vertexShader: `varying vec3 vP; varying vec4 vS; uniform mat4 uM; void main(){ vec4 w = modelMatrix * vec4(position,1.); vP = w.xyz; vS = uM * w; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vP; varying vec4 vS; uniform float uT; uniform sampler2D tM, tW; uniform vec3 uHaze; ${NOISE}
      vec2 slope(vec2 p){
        vec2 a = texture2D(tW, p * .13 + uT * vec2(.007, .017)).xy - .5;
        vec2 b = texture2D(tW, p.yx * .047 + uT * vec2(-.004, .006)).yx - .5;
        vec2 c = texture2D(tW, p * .43 + uT * vec2(-.02, .037)).xy - .5;
        return a * 1.1 + b * 1.2 + c * .6;
      }
      void main(){
        vec3 to = cameraPosition - vP; float dist = length(to); vec3 v = to / dist;
        // Gusts: some patches are ruffled, others stay almost like glass.
        float gust = smoothstep(.36, .68, fbm(vP.xz * vec2(.011, .03) + uT * .006));
        float near = 1. - smoothstep(0., 26., vP.z - 9.); 
        float rough = mix(.03, .13, gust) * mix(1., .55, near);
        vec2 s = slope(vP.xz) * rough;
        vec2 fw = normalize(v.xz);
        float along = dot(s, fw), across = dot(s, vec2(-fw.y, fw.x));
        float graze = clamp(v.y, 0., 1.);
        vec3 n = normalize(vec3(-s.x, 1., -s.y));
        // Waves facing away are hidden at a low angle, so what is left leans towards the viewer.
        float lean = rough * .1 * (1. - smoothstep(0., .5, graze));
        vec2 uv = vS.xy / vS.w;
        uv += vec2(across * (.25 + graze), -(along * 1.15) + lean);
        float blur = rough * .11 * smoothstep(8., 120., dist) + .0035;
        vec3 r = vec3(0.); float tw = 0.;
        for (int i = -3; i <= 3; i++) { float f = float(i) / 3.; float w = 1. - f * f * .75; r += min(texture2D(tM, clamp(uv + vec2(f * blur * .12, f * blur * 1.6), .002, .998)).rgb, vec3(4.)) * w; tw += w; }
        r /= tw;
        float c = max(dot(n, v), 0.);
        float fres = .02 + .98 * pow(1. - max(c, rough * .55), 5.);
        vec3 deep = mix(vec3(.012,.017,.014), vec3(.035,.036,.02), near * .6);
        vec3 col = mix(deep, r, clamp(fres * 1.05, 0., 1.));
        col = mix(uHaze, col, exp(-pow(dist * ${HAZE_DENSITY}, 1.15)));
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), [mirror])
  // After the World has moved the camera, before the frame is drawn.
  useFrame(({ camera }) => {
    mat.uniforms.uT.value = game.time
    if (ref.current) mirror.render(gl, scene, camera as PerspectiveCamera, ref.current)
  })
  return <mesh ref={ref} material={mat} position={[0, WATER_Y, 0]} rotation-x={-Math.PI / 2}><planeGeometry args={[3300, 3300]} /></mesh>
}
