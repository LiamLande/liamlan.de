import { game } from './state'

/** Keyboard, mouse drag and touch all end up here. */
export const input = { x: 0, y: 0, stick: { x: 0, y: 0 }, steer: 0, turn: 0, ahead: false, strokes: 0, use: 0, reset: 0 }
const down = new Set<string>()

function read() {
  const k = (...c: string[]) => (c.some((x) => down.has(x)) ? 1 : 0)
  input.x = k('KeyD') - k('KeyA')
  input.turn = k('ArrowRight') - k('ArrowLeft')
  input.ahead = down.has('KeyC')
  input.y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown')
}

export function isRunning() {
  return down.has('ShiftLeft') || down.has('ShiftRight')
}

export function attachInput(el: HTMLElement) {
  const kd = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const onButton = (e.target as HTMLElement)?.closest?.('button,a,input')
    if (e.code === 'Space' && !onButton) e.preventDefault()
    if (e.code.startsWith('Arrow')) e.preventDefault()
    if (!e.repeat) {
      if ((e.code === 'Space' && !onButton) || e.code === 'KeyW' || e.code === 'ArrowUp') input.strokes++
      if (e.code === 'KeyE') input.use++
      if (e.code === 'KeyR') input.reset++
    }
    down.add(e.code)
    read()
  }
  const ku = (e: KeyboardEvent) => { down.delete(e.code); read() }
  const blur = () => { down.clear(); read() }
  let id = -1
  let px = 0
  let py = 0
  const pd = (e: PointerEvent) => { id = e.pointerId; px = e.clientX; py = e.clientY; el.setPointerCapture(id) }
  const pm = (e: PointerEvent) => {
    if (e.pointerId !== id) return
    const s = e.pointerType === 'touch' ? 0.007 : 0.005
    game.cam.yaw -= (e.clientX - px) * s
    game.cam.pitch = Math.min(1.1, Math.max(-1.1, game.cam.pitch + (e.clientY - py) * s * 0.7))
    game.cam.lastDrag = game.time
    px = e.clientX
    py = e.clientY
  }
  const pu = (e: PointerEvent) => { if (e.pointerId === id) id = -1 }
  addEventListener('keydown', kd)
  addEventListener('keyup', ku)
  addEventListener('blur', blur)
  el.addEventListener('pointerdown', pd)
  el.addEventListener('pointermove', pm)
  el.addEventListener('pointerup', pu)
  el.addEventListener('pointercancel', pu)
  return () => {
    blur()
    removeEventListener('keydown', kd)
    removeEventListener('keyup', ku)
    removeEventListener('blur', blur)
    el.removeEventListener('pointerdown', pd)
    el.removeEventListener('pointermove', pm)
    el.removeEventListener('pointerup', pu)
    el.removeEventListener('pointercancel', pu)
  }
}
