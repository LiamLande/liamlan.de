import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { useStore } from '../store'
import { game } from '../game/state'
import { input } from '../game/input'
import { recoveryTime } from '../game/rowing'

const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`

export function Hud() {
  const mode = useStore((s) => s.mode)
  const prompt = useStore((s) => s.prompt)
  const set = useStore((s) => s.set)
  const [touch, setTouch] = useState(() => matchMedia('(pointer: coarse)').matches)
  useEffect(() => {
    const f = (e: globalThis.PointerEvent) => setTouch(e.pointerType === 'touch')
    addEventListener('pointerdown', f)
    return () => removeEventListener('pointerdown', f)
  }, [])
  return (
    <>
      <nav className="top">
        {mode === 'row' && <button id="look-ahead" onPointerDown={() => { input.ahead = true }} onPointerUp={() => { input.ahead = false }} onPointerLeave={() => { input.ahead = false }} onPointerCancel={() => { input.ahead = false }}>Look ahead{!touch && <kbd>C</kbd>}</button>}
        {mode === 'row' && <button id="to-dock" onClick={() => input.reset++}>Back to dock{!touch && <kbd>R</kbd>}</button>}
        <button id="open-cv" onClick={() => set({ mode: 'computer', openOnBoot: 'cv', prompt: null, returnTo: mode === 'row' ? 'row' : 'walk' })}>CV</button>
      </nav>
      {mode === 'walk' && <WalkHint touch={touch} />}
      {mode === 'row' && <RowPanel touch={touch} />}
      {prompt && (
        <button className="prompt" id="use" onClick={() => input.use++}>
          {!touch && <kbd>E</kbd>}{prompt.label}
        </button>
      )}
      {touch && mode === 'walk' && <Stick />}
      {touch && mode === 'row' && <RowTouch />}
    </>
  )
}

function WalkHint({ touch }: { touch: boolean }) {
  const [gone, setGone] = useState(false)
  useEffect(() => {
    const t = setInterval(() => { if (game.player.pos.z > 6) setGone(true) }, 500)
    return () => clearInterval(t)
  }, [])
  if (gone) return null
  return (
    <div className="hint">
      <p>{touch ? 'Drag the left stick to walk, drag anywhere else to look.' : <><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> to walk, <kbd>Shift</kbd> to run, drag or <kbd>←</kbd><kbd>→</kbd> to look.</>}</p>
      <p>The computer is on your left. The scull is out on the dock.</p>
    </div>
  )
}

function RowPanel({ touch }: { touch: boolean }) {
  const dot = useRef<HTMLElement>(null)
  const zone = useRef<HTMLElement>(null)
  const out = useRef<Record<string, HTMLElement | null>>({})
  const [started, setStarted] = useState(false)
  useEffect(() => {
    let id = 0
    // The marker travels to the catch line, then on past it if you wait.
    const tick = () => {
      id = requestAnimationFrame(tick)
      const b = game.boat
      const o = out.current
      const rec = recoveryTime()
      const span = 0.8
      const line = 72
      let x = b.stage === 'drive' ? 0 : b.t < 1 ? b.t * line : Math.min(100, line + (b.held / span) * (100 - line))
      if (!b.strokes && b.held > 0.3) x = line
      if (dot.current) dot.current.style.left = `${x}%`
      if (zone.current) {
        const a = line - (0.2 / rec) * line
        zone.current.style.left = `${a}%`
        zone.current.style.width = `${line + (0.22 / span) * (100 - line) - a}%`
      }
      const fresh = game.time - b.noteAt < 0.9
      if (o.note) { o.note.textContent = fresh ? b.note : ''; o.note.dataset.q = String(b.quality) }
      if (o.split) o.split.textContent = b.v > 0.8 ? clock(500 / b.v) : '–'
      if (o.rate) o.rate.textContent = b.rate ? String(Math.round(b.rate)) : '–'
      const shown = b.race ?? b.finished
      if (o.time) o.time.textContent = shown !== null ? clock(shown) : '–'
      if (o.label) o.label.textContent = b.finished !== null ? (b.finished === b.best ? 'New best' : 'Finished') : '250 m'
      if (o.best) o.best.textContent = b.best ? clock(b.best) : '–'
      if (b.strokes > 4) setStarted(true)
    }
    tick()
    return () => cancelAnimationFrame(id)
  }, [])
  const ref = (k: string) => (el: HTMLElement | null) => { out.current[k] = el }
  return (
    <div className="rowing">
      {!started && (
        <p className="tip">{touch ? 'Tap Row each time the marker reaches the white line. Steer with the arrows.' : <>Press <kbd>Space</kbd> each time the marker reaches the white line. Steer with <kbd>A</kbd> <kbd>D</kbd>.</>}</p>
      )}
      <b className="note" ref={ref('note')} aria-live="off" />
      <div className="strip">
        <dl>
          <div><dt>/500 m</dt><dd ref={ref('split')}>–</dd></div>
          <div><dt>Strokes/min</dt><dd ref={ref('rate')}>–</dd></div>
        </dl>
        <div className="beat"><i ref={zone} className="zone" /><i className="line" /><i ref={dot} className="dot" /></div>
        <dl>
          <div><dt ref={ref('label')}>250 m</dt><dd ref={ref('time')}>–</dd></div>
          <div><dt>Best</dt><dd ref={ref('best')}>–</dd></div>
        </dl>
      </div>
    </div>
  )
}

function Stick() {
  const nub = useRef<HTMLElement>(null)
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId)
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const r = e.currentTarget.getBoundingClientRect()
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 2)
    let y = (e.clientY - r.top - r.height / 2) / (r.height / 2)
    const l = Math.max(1, Math.hypot(x, y))
    x /= l
    y /= l
    input.stick = { x, y: -y }
    nub.current!.style.transform = `translate(${x * 38}px, ${y * 38}px)`
  }
  const end = () => { input.stick = { x: 0, y: 0 }; if (nub.current) nub.current.style.transform = '' }
  useEffect(() => end, [])
  return <div className="stick" onPointerDown={move} onPointerMove={move} onPointerUp={end} onPointerCancel={end}><i ref={nub} /></div>
}

function RowTouch() {
  const steer = (v: number) => ({
    onPointerDown: () => { input.steer = v },
    onPointerUp: () => { input.steer = 0 },
    onPointerLeave: () => { input.steer = 0 },
    onPointerCancel: () => { input.steer = 0 },
  })
  useEffect(() => () => { input.steer = 0 }, [])
  return (
    <div className="pads">
      <button aria-label="Steer left" {...steer(-1)}>←</button>
      <button aria-label="Steer right" {...steer(1)}>→</button>
      <button className="pull" onPointerDown={() => input.strokes++}>Row</button>
    </div>
  )
}
