import { CanvasTexture, SRGBColorSpace } from 'three'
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

const FACE = '"Familjen Grotesk Variable", Arial, sans-serif'

/** Dark in the middle and clear at the edges: a contact shadow. */
export const softSpot = () => canvas(64, 64, (c) => {
  const d = c.createImageData(64, 64)
  for (let i = 0; i < 4096; i++) {
    const x = Math.abs((i % 64) / 31.5 - 1), y = Math.abs(Math.floor(i / 64) / 31.5 - 1)
    const e = (v: number) => { const t = Math.min(1, (1 - v) / 0.55); return t * t * (3 - 2 * t) }
    d.data[i * 4 + 3] = 140 * e(x) * e(y)
  }
  c.putImageData(d, 0, 0)
})

/** The white inside of a door leaf after many seasons: scuffs, runs of dirt and chipped edges. */
export const wornDoor = () => canvas(512, 1024, (c) => {
  c.fillStyle = '#dcdcd6'
  c.fillRect(0, 0, 512, 1024)
  for (let i = 0; i < 420; i++) {
    c.fillStyle = `rgba(${90 + rnd() * 60},${88 + rnd() * 50},${74 + rnd() * 40},${0.015 + rnd() * 0.035})`
    c.fillRect(rnd() * 512, rnd() * 1024, 1 + rnd() * 14, 30 + rnd() * 420)
  }
  for (let i = 0; i < 46; i++) {
    c.strokeStyle = `rgba(60,58,50,${0.04 + rnd() * 0.12})`
    c.lineWidth = 0.6 + rnd() * 1.6
    const x = rnd() * 512, y = 380 + rnd() * 600
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo(x + rnd() * 60 - 30, y + rnd() * 30, x + rnd() * 130 - 65, y + rnd() * 50 - 20)
    c.stroke()
  }
  const g = c.createLinearGradient(0, 1024, 0, 850)
  g.addColorStop(0, 'rgba(74,68,52,.75)')
  g.addColorStop(1, 'rgba(74,68,52,0)')
  c.fillStyle = g
  c.fillRect(0, 850, 512, 174)
  // Paint gone from the edges, down to grey wood.
  for (let i = 0; i < 340; i++) {
    const t = rnd() * 3072, w = 2 + rnd() * 9, l = 6 + rnd() * 40
    c.fillStyle = rnd() > 0.35 ? 'rgba(58,50,42,.85)' : 'rgba(130,120,106,.8)'
    const chip = (x: number, y: number, rx: number, ry: number) => { c.beginPath(); c.ellipse(x, y, rx, ry, rnd() * 0.2, 0, 7); c.fill() }
    if (t < 1024) chip(0, t, w * 0.8, l / 2)
    else if (t < 2048) chip(512, t - 1024, w * 0.8, l / 2)
    else if (t < 2560) chip(t - 2048, 0, l / 2, w * 0.7)
    else chip(t - 2560, 1024, l / 2, w * 1.5)
  }
})

/** Hull paint: u runs along the boat, v from one gunwale round the keel to the other. */
export const hullSkin = () => canvas(1024, 256, (c) => {
  c.fillStyle = '#fff'
  c.fillRect(0, 0, 1024, 256)
  for (const s of [0, 1]) {
    const y = (v: number) => (s ? 256 - v : v)
    c.fillStyle = '#24406b'
    c.fillRect(0, y(26) - 2, 1024, 4)
    c.fillRect(0, y(38) - 1, 1024, 2)
  }
  for (let i = 0; i < 260; i++) {
    c.fillStyle = `rgba(70,70,62,${rnd() * 0.14})`
    c.fillRect(rnd() * 1024, rnd() * 256, 6 + rnd() * 90, 0.6 + rnd() * 1.2)
  }
  const g = c.createLinearGradient(0, 0, 0, 256)
  for (const [p, a] of [[0, 0.16], [0.18, 0], [0.42, 0], [0.5, 0.2], [0.58, 0], [0.82, 0], [1, 0.16]]) g.addColorStop(p, `rgba(92,88,70,${a})`)
  c.fillStyle = g
  c.fillRect(0, 0, 1024, 256)
})

/** Grey sky over dark trees through a window that nobody washes. */
export const paneTexture = () => canvas(128, 160, (c) => {
  const g = c.createLinearGradient(0, 0, 0, 160)
  for (const [p, k] of [[0, '#c9d0d3'], [0.45, '#b7bfc0'], [0.55, '#55604e'], [0.75, '#39432f'], [1, '#4a4f3a']] as const) g.addColorStop(p, k)
  c.fillStyle = g
  c.fillRect(0, 0, 128, 160)
  for (let i = 0; i < 90; i++) {
    c.fillStyle = `rgba(${rnd() > 0.5 ? '30,38,24' : '190,190,170'},${rnd() * 0.16})`
    c.beginPath()
    c.arc(rnd() * 128, 70 + rnd() * 90, 2 + rnd() * 12, 0, 7)
    c.fill()
  }
})

/** Cork board with notices (top three quarters) and small screens and labels (bottom strip). */
export const boardPapers = () => canvas(1024, 1024, (c) => {
  c.fillStyle = '#a67c50'
  c.fillRect(0, 0, 1024, 768)
  for (let i = 0; i < 9000; i++) {
    c.fillStyle = rnd() > 0.5 ? 'rgba(70,42,20,.22)' : 'rgba(225,185,135,.2)'
    c.fillRect(rnd() * 1024, rnd() * 768, 1 + rnd() * 4, 1 + rnd() * 3)
  }
  const sheet = (x: number, y: number, w: number, h: number, bg: string, tilt: number, draw: () => void) => {
    c.save()
    c.translate(x, y)
    c.rotate(tilt)
    c.shadowColor = 'rgba(30,18,8,.55)'
    c.shadowBlur = 9
    c.shadowOffsetX = 3
    c.shadowOffsetY = 5
    c.fillStyle = bg
    c.fillRect(0, 0, w, h)
    c.shadowColor = 'transparent'
    c.save()
    draw()
    c.restore()
    c.fillStyle = rnd() > 0.5 ? '#c22f2b' : '#2b63a8'
    c.beginPath()
    c.arc(w / 2, 11, 6, 0, 7)
    c.fill()
    c.restore()
  }
  const say = (t: string, x: number, y: number, size: number, ink = '#23262a', weight = 700) => { c.fillStyle = ink; c.font = `${weight} ${size}px ${FACE}`; c.fillText(t, x, y) }
  const lines = (x: number, y: number, w: number, n: number, gap: number) => { for (let i = 0; i < n; i++) { c.fillStyle = 'rgba(40,42,48,.6)'; c.fillRect(x, y + i * gap, w * (0.55 + rnd() * 0.45), 2.4) } }
  sheet(40, 40, 330, 440, '#f1efe6', -0.015, () => {
    say('Treningsplan', 22, 60, 38)
    say('september', 22, 92, 24, '#5b6066', 400)
    ;['Man', 'Tir', 'Ons', 'Tor', 'Fre', 'L\u00f8r', 'S\u00f8n'].forEach((d, i) => {
      say(d, 22, 142 + i * 42, 22)
      say(['2 x 20 min', 'Styrke', '3 x 8 min', 'Rolig 12 km', 'Fri', '6 x 500 m', 'Langtur'][i], 100, 142 + i * 42, 22, '#2d4f8a', 400)
      c.fillStyle = '#b9b7ae'
      c.fillRect(18, 154 + i * 42, 294, 1.5)
    })
  })
  sheet(410, 34, 270, 190, '#ffe98a', 0.03, () => { say('Husk vest!', 24, 76, 42); say('Ta med lys etter kl. 19', 24, 122, 23, '#23262a', 400); lines(24, 144, 200, 2, 14) })
  sheet(425, 260, 260, 340, '#f4f3ee', -0.03, () => { say('B\u00e5tliste', 20, 56, 32); lines(20, 84, 220, 13, 18) })
  sheet(720, 60, 250, 330, '#e9f0f2', 0.02, () => {
    // A hand-drawn map of the lake.
    c.fillStyle = '#7fa9bd'
    c.beginPath()
    c.moveTo(40, 60)
    c.bezierCurveTo(150, 10, 230, 90, 205, 180)
    c.bezierCurveTo(190, 280, 90, 310, 60, 240)
    c.bezierCurveTo(20, 180, 60, 130, 40, 60)
    c.fill()
    c.fillStyle = '#73945c'
    c.beginPath()
    c.ellipse(140, 160, 17, 38, 0.25, 0, 7)
    c.fill()
    c.strokeStyle = '#b8322c'
    c.setLineDash([7, 6])
    c.lineWidth = 3
    c.beginPath()
    c.moveTo(185, 110)
    c.bezierCurveTo(100, 90, 70, 220, 120, 250)
    c.stroke()
    say('Jonsvatnet', 62, 318, 24)
  })
  sheet(740, 440, 210, 270, '#dcebd8', 0.05, () => { say('Dugnad', 22, 66, 36, '#1d5c37'); say('l\u00f8rdag kl. 10', 22, 98, 23, '#23262a', 400); lines(22, 122, 160, 6, 19) })
  sheet(60, 530, 300, 190, '#f1efe6', 0.02, () => { lines(20, 40, 250, 8, 17) })
  // Rowing machine display, extinguisher label, and a white square for plain cards
  c.fillStyle = '#a9b59a'
  c.fillRect(0, 768, 256, 256)
  c.fillStyle = '#2b332a'
  c.font = `700 76px ${FACE}`
  c.fillText('1:58.4', 18, 850)
  c.font = `700 40px ${FACE}`
  c.fillText('5000 m', 18, 910)
  c.fillText('22 s/m', 18, 962)
  c.fillStyle = '#e8e6dd'
  c.fillRect(256, 768, 256, 256)
  say('BRANN', 278, 840, 58, '#b3211c')
  lines(280, 870, 200, 6, 22)
  c.fillStyle = '#fff'
  c.fillRect(512, 768, 512, 256)
})

/** The rowing club's beach flag. */
export const clubFlag = () => canvas(512, 2048, (c) => {
  const edge = (y: number) => (y < 620 ? 470 * Math.sin((Math.max(0, y - 14) / 606) * (Math.PI / 2)) ** 0.62 : 470)
  c.beginPath()
  c.moveTo(24, 14)
  for (let y = 14; y <= 1960; y += 10) c.lineTo(24 + edge(y), y)
  c.quadraticCurveTo(470, 2010, 380, 2020)
  c.lineTo(24, 2040)
  c.closePath()
  c.clip()
  c.fillStyle = '#1f8247'
  c.fillRect(0, 0, 512, 2048)
  for (const y of [300, 1850]) {
    c.save()
    c.translate(0, y)
    c.rotate(-0.06)
    c.fillStyle = '#e9d23a'
    c.fillRect(-20, 0, 560, 118)
    c.fillStyle = '#1c2320'
    c.fillRect(-20, 38, 560, 42)
    c.restore()
  }
  c.translate(262, 1050)
  c.rotate(-Math.PI / 2)
  c.fillStyle = '#ecd940'
  c.font = `700 210px ${FACE}`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText('NTNUI ROING', 0, 0, 1080)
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
