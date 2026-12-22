import { Color, InstancedMesh, Object3D } from 'three'
import { hash } from './light'

/** Fills an instanced mesh with up to `count` copies. `spot` gets three random numbers and says whether that place will do. */
export function scatter(count: number, seed: number, spot: (a: number, b: number, c: number, o: Object3D, col: Color) => boolean) {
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
