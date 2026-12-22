// One painted fjord, used both on the 3D monitor and as the desktop background,
// so sitting down at the computer feels like moving into the same picture.
export function paintWallpaper(c: CanvasRenderingContext2D, w: number, h: number) {
  const sky = c.createLinearGradient(0, 0, 0, h * 0.62)
  sky.addColorStop(0, '#27678f')
  sky.addColorStop(0.6, '#e9a68a')
  sky.addColorStop(1, '#ffdcae')
  c.fillStyle = sky
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#fff1d2'
  c.beginPath()
  c.arc(w * 0.66, h * 0.43, h * 0.055, 0, 7)
  c.fill()
  const ridge = (base: number, amp: number, seed: number, fill: string) => {
    c.fillStyle = fill
    c.beginPath()
    c.moveTo(0, h * 0.62)
    for (let i = 0; i <= 60; i++) {
      const t = i / 60
      const y = Math.abs(Math.sin(t * 7 + seed)) * 0.6 + Math.abs(Math.sin(t * 17 + seed * 2)) * 0.28 + Math.abs(Math.sin(t * 41 + seed)) * 0.1
      const valley = 0.35 + Math.min(1, Math.abs(t - 0.64) * 2.4)
      c.lineTo(t * w, h * (base - y * amp * valley))
    }
    c.lineTo(w, h * 0.62)
    c.fill()
  }
  ridge(0.6, 0.2, 1.3, '#c98f8c')
  ridge(0.61, 0.17, 4.1, '#8a6f88')
  ridge(0.62, 0.12, 2.2, '#3f5a72')
  const sea = c.createLinearGradient(0, h * 0.62, 0, h)
  sea.addColorStop(0, '#f0b795')
  sea.addColorStop(0.25, '#5b8a9c')
  sea.addColorStop(1, '#123f55')
  c.fillStyle = sea
  c.fillRect(0, h * 0.62, w, h * 0.38)
  c.fillStyle = 'rgba(255,240,208,.55)'
  for (let i = 0; i < 26; i++) {
    const y = h * (0.63 + 0.33 * (i / 26) ** 1.5)
    const len = w * (0.02 + 0.05 * Math.abs(Math.sin(i * 5.3)))
    c.fillRect(w * 0.66 - len / 2 + Math.sin(i * 9.1) * w * 0.018, y, len, Math.max(1, h * 0.0035))
  }
  // A single sculler, far out.
  const u = h / 100
  const x = w * 0.4
  const y = h * 0.77
  c.fillStyle = '#0d2b3c'
  c.fillRect(x - 13 * u, y, 26 * u, 0.7 * u)
  c.fillRect(x - 0.9 * u, y - 4 * u, 1.8 * u, 4 * u)
  c.beginPath()
  c.arc(x, y - 5 * u, 1 * u, 0, 7)
  c.fill()
  c.strokeStyle = '#0d2b3c'
  c.lineWidth = 0.35 * u
  c.beginPath()
  c.moveTo(x, y - 2 * u)
  c.lineTo(x + 9 * u, y + 2 * u)
  c.stroke()
}
