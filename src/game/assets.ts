import { FileLoader, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture, TextureLoader } from 'three'
import { propsReady } from './props'

// Everything in public/scene is built by tools/scene/build.py. Loading starts as soon as this module does.
const base = `${import.meta.env.BASE_URL}scene/`
const textures = new TextureLoader().setPath(base)

const MAPS = ['sky', 'trees', 'boughs', 'waves', 'marks', 'redwall', 'redwall_n', 'redsiding', 'redsiding_n', 'asphalt', 'asphalt_n', 'grass', 'grass_n', 'gravel', 'gravel_n', 'deck', 'deck_n', 'board', 'board_n', 'ply', 'ply_n', 'floor', 'floor_n', 'props', 'props_r'] as const
type MapName = (typeof MAPS)[number]
const map = {} as Record<MapName, Texture>
/** Trees as cards: one mesh per kind, in metres, and the width and height of each kind's flat picture. */
type Sort = { position: Float32Array; shade: Float32Array; uv: Float32Array; index: Uint16Array }
const trees = { sorts: [] as Sort[], sizes: [] as [number, number][] }
const land = { height: new Uint16Array(), mask: new Uint8Array(), trees: new Int16Array() }
export const assets = { map, land, trees }

export const GRID = 289
/** Grid line i of the terrain, in metres: 0.5 m apart by the boathouse, 40 m apart on the far hills. */
export const gridAt = (i: number) => {
  const u = (i / (GRID - 1)) * 2 - 1, a = Math.abs(u)
  return Math.sign(u) * (a * 70 + a ** 3.2 * 1530)
}
const lineOf = (v: number) => {
  let lo = 0, hi = GRID - 2
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (gridAt(m) <= v) lo = m; else hi = m - 1 }
  return lo
}
/** Terrain height in metres. y = 0 is the boathouse floor. */
export function heightAt(x: number, z: number) {
  const i = lineOf(x), j = lineOf(z)
  const u = (x - gridAt(i)) / (gridAt(i + 1) - gridAt(i)), v = (z - gridAt(j)) / (gridAt(j + 1) - gridAt(j))
  const h = (a: number, b: number) => land.height[b * GRID + a]
  return (((h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v) / 65535) * 400 - 10
}

async function binary(name: string) {
  return (await new FileLoader().setPath(base).setResponseType('arraybuffer').loadAsync(name)) as ArrayBuffer
}

export const ready = Promise.all([
  propsReady,
  ...MAPS.map(async (name) => {
    const t = await textures.loadAsync(`${name}.webp`)
    t.colorSpace = name === 'waves' || name === 'marks' || name.endsWith('_n') ? NoColorSpace : SRGBColorSpace
    if (name !== 'trees' && name !== 'boughs' && name !== 'sky') t.wrapS = t.wrapT = RepeatWrapping
    if (name === 'sky') t.wrapS = RepeatWrapping
    t.anisotropy = name === 'marks' ? 1 : 8
    map[name] = t
  }),
  binary('land.bin').then((b) => {
    const n = GRID * GRID
    land.height = new Uint16Array(b, 0, n)
    land.mask = new Uint8Array(b, n * 2, n * 4)
    land.trees = new Int16Array(b, n * 6)
  }),
  binary('trees.bin').then((b) => {
    const size = new Uint32Array(b, 0, 1)[0]
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, size))) as { sizes: [number, number][]; sorts: { v: number; i: number; m: number }[] }
    let at = 4 + size
    trees.sizes = head.sizes
    trees.sorts = head.sorts.map(({ v, i, m }) => {
      // Six 16-bit numbers for each corner: x, y, z, shade, u, v.
      const p = new Int16Array(b, at, v * 6), q = new Uint16Array(b, at, v * 6)
      const s: Sort = { position: new Float32Array(v * 3), shade: new Float32Array(v), uv: new Float32Array(v * 2), index: new Uint16Array(b, at + v * 12, i) }
      for (let k = 0; k < v; k++) {
        for (let a = 0; a < 3; a++) s.position[k * 3 + a] = (p[k * 6 + a] / 32767) * m
        s.shade[k] = (q[k * 6 + 3] / 65535) * 1.25
        s.uv.set([q[k * 6 + 4] / 65535, 1 - q[k * 6 + 5] / 65535], k * 2)
      }
      at += v * 12 + i * 2 + ((i * 2) % 4)
      return s
    })
  }),
])
