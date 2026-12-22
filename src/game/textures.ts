import { CanvasTexture, Color, RepeatWrapping, SRGBColorSpace } from 'three'
import { paintWallpaper } from '../wallpaper'
import { club, site } from '../site'

function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  draw(el.getContext('2d')!)
  const t = new CanvasTexture(el)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return t
}

let seed = 7
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647

/** Boards running along v (vertical) on a 512px tile. */
export function planks(color: string, boards = 8, gap = 'rgba(0,0,0,.35)', vary = 0.09) {
  const t = canvas(512, 512, (c) => {
    const base = new Color(color)
    const w = 512 / boards
    for (let i = 0; i < boards; i++) {
      const k = base.clone().offsetHSL(0, 0, (rnd() - 0.5) * vary)
      c.fillStyle = `#${k.getHexString()}`
      c.fillRect(i * w, 0, w, 512)
      for (let j = 0; j < 9; j++) {
        c.fillStyle = `rgba(${rnd() > 0.5 ? '255,240,220' : '30,10,0'},${0.03 + rnd() * 0.05})`
        c.fillRect(i * w + rnd() * w, 0, 1 + rnd() * 2, 512)
      }
      c.fillStyle = gap
      c.fillRect(i * w, 0, 3, 512)
      c.fillStyle = 'rgba(255,255,255,.1)'
      c.fillRect(i * w + 3, 0, 2, 512)
    }
  })
  t.wrapS = t.wrapT = RepeatWrapping
  return t
}

export const signTexture = () => canvas(1024, 192, (c) => {
  c.fillStyle = '#f6f1e6'
  c.fillRect(0, 0, 1024, 192)
  c.strokeStyle = club.black
  c.lineWidth = 8
  c.strokeRect(14, 14, 996, 164)
  c.fillStyle = club.black
  c.font = '700 128px "Familjen Grotesk Variable", sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.letterSpacing = '18px'
  c.fillText(site.sign, 521, 102)
})

export const boardTexture = (text: string, bg: string, ink: string) => canvas(256, 256, (c) => {
  c.fillStyle = bg
  c.fillRect(0, 0, 256, 256)
  c.fillStyle = ink
  c.font = `700 ${text.length > 3 ? 88 : 128}px "Familjen Grotesk Variable", sans-serif`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(text, 128, 138)
})

export const finishTexture = () => canvas(1024, 128, (c) => {
  c.fillStyle = '#f6f1e6'
  c.fillRect(0, 0, 1024, 128)
  c.fillStyle = '#1b2a35'
  for (let x = 0; x < 6; x++) for (let y = 0; y < 4; y++) if ((x + y) % 2) { c.fillRect(x * 32, y * 32, 32, 32); c.fillRect(832 + x * 32, y * 32, 32, 32) }
  c.font = '700 96px "Familjen Grotesk Variable", sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText('250 M', 512, 70)
})

export const screenTexture = () => canvas(1280, 720, (c) => {
  paintWallpaper(c, 1280, 720)
  c.fillStyle = 'rgba(250,246,238,.82)'
  c.fillRect(0, 0, 1280, 26)
  c.fillStyle = '#1b2a35'
  c.font = '600 15px system-ui, sans-serif'
  c.fillText(site.name, 44, 18)
  const icon = (y: number, label: string, folder: boolean) => {
    c.fillStyle = folder ? '#5aa9d6' : '#fdfbf6'
    c.fillRect(1180, y, folder ? 56 : 42, folder ? 42 : 54)
    c.fillStyle = '#fff'
    c.textAlign = 'center'
    c.fillText(label, 1206, y + 76)
    c.textAlign = 'left'
  }
  icon(52, 'CV.pdf', false)
  icon(152, 'Projects', true)
  icon(252, 'Rowing', true)
  c.fillStyle = 'rgba(250,246,238,.45)'
  c.beginPath()
  c.roundRect(500, 642, 280, 66, 18)
  c.fill()
})
