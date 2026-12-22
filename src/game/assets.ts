import { FileLoader, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture, TextureLoader } from 'three'
import { propsReady } from './props'

// Everything in public/scene is built by tools/scene/build.py. Loading starts as soon as this module does.
const base = `${import.meta.env.BASE_URL}scene/`
const textures = new TextureLoader().setPath(base)

const MAPS = ['sky', 'trees', 'waves', 'redwall', 'redwall_n', 'redsiding', 'redsiding_n', 'asphalt', 'asphalt_n', 'grass', 'grass_n', 'gravel', 'gravel_n', 'deck', 'deck_n', 'board', 'board_n', 'ply', 'ply_n', 'floor', 'floor_n', 'props', 'props_r'] as const
type MapName = (typeof MAPS)[number]
const map = {} as Record<MapName, Texture>
const land = { height: new Uint16Array(), mask: new Uint8Array(), trees: new Int16Array() }
export const assets = { map, land }

export const GRID = 257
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
    t.colorSpace = name === 'waves' || name.endsWith('_n') ? NoColorSpace : SRGBColorSpace
    if (name !== 'trees' && name !== 'sky') t.wrapS = t.wrapT = RepeatWrapping
    if (name === 'sky') t.wrapS = RepeatWrapping
    t.anisotropy = 8
    map[name] = t
  }),
  binary('land.bin').then((b) => {
    const n = GRID * GRID
    land.height = new Uint16Array(b, 0, n)
    land.mask = new Uint8Array(b, n * 2, n * 2)
    land.trees = new Int16Array(b, n * 4)
  }),
])
