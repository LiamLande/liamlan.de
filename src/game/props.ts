import { BufferAttribute, BufferGeometry, FileLoader } from 'three'

// Scanned models (Poly Haven, CC0) packed by tools/scene/props.py: life jackets, tools, bins and so on.
let head: { nv: number; ni: number; at: Record<string, [number, number, number, number, number]> }
let pos: Int16Array, uv: Uint16Array, nor: Int8Array, idx: Uint16Array

export const propsReady = new FileLoader().setPath(`${import.meta.env.BASE_URL}scene/`).setResponseType('arraybuffer').loadAsync('props.bin').then((data) => {
  const b = data as ArrayBuffer, n = new DataView(b).getUint32(0, true)
  head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)))
  let o = 4 + n
  pos = new Int16Array(b, o, head.nv * 3)
  uv = new Uint16Array(b, (o += head.nv * 6), head.nv * 2)
  idx = new Uint16Array(b, (o += head.nv * 4), head.ni)
  nor = new Int8Array(b, o + head.ni * 2, head.nv * 3)
})

export function props(name: string) {
  const [v, nv, i, ni, size] = head.at[name]
  const part = (a: ArrayLike<number> & { slice(x: number, y: number): ArrayLike<number> }, k: number, s: number) => new BufferAttribute(Float32Array.from(a.slice(v * k, (v + nv) * k), (x) => x * s), k)
  const g = new BufferGeometry()
  g.setAttribute('position', part(pos, 3, size / 32767))
  g.setAttribute('normal', part(nor, 3, 1 / 127))
  g.setAttribute('uv', part(uv, 2, 1 / 65535))
  g.setIndex(Array.from(idx.slice(i, i + ni)))
  return g
}
