import { type PointerEvent, type ReactNode } from 'react'

export type Win = { id: string; title: string; x: number; y: number; w: number; h: number; z: number; min: boolean; max: boolean }

type Props = { win: Win; active: boolean; children: ReactNode; onFocus: () => void; onClose: () => void; onChange: (p: Partial<Win>) => void }

export function Window({ win, active, children, onFocus, onClose, onChange }: Props) {
  /** Track a drag from here until the pointer is released. */
  const drag = (e: PointerEvent, move: (dx: number, dy: number) => void) => {
    if (win.max || (e.target as HTMLElement).closest('button')) return
    e.preventDefault()
    const el = e.currentTarget as HTMLElement
    const x = e.clientX, y = e.clientY
    el.setPointerCapture(e.pointerId)
    const mv = (ev: globalThis.PointerEvent) => move(ev.clientX - x, ev.clientY - y)
    const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up) }
    el.addEventListener('pointermove', mv)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }
  const { x, y, w, h } = win
  return (
    <section
      className="win" data-active={active} data-max={win.max} hidden={win.min} aria-label={win.title}
      style={win.max ? { zIndex: win.z } : { left: x, top: y, width: w, height: h, zIndex: win.z }}
      onPointerDown={onFocus}
    >
      <header
        onPointerDown={(e) => drag(e, (dx, dy) => onChange({ x: Math.min(innerWidth - 80, Math.max(80 - w, x + dx)), y: Math.min(innerHeight - 60, Math.max(30, y + dy)) }))}
        onDoubleClick={(e) => !(e.target as HTMLElement).closest('button') && onChange({ max: !win.max })}
      >
        <span className="lights">
          <button aria-label={`Close ${win.title}`} onClick={onClose} />
          <button aria-label={`Minimise ${win.title}`} onClick={() => onChange({ min: true })} />
          <button aria-label={`${win.max ? 'Restore' : 'Enlarge'} ${win.title}`} onClick={() => onChange({ max: !win.max })} />
        </span>
        <h2>{win.title}</h2>
      </header>
      <div className="body">{children}</div>
      {!win.max && <i className="grip" onPointerDown={(e) => drag(e, (dx, dy) => onChange({ w: Math.max(320, w + dx), h: Math.max(220, h + dy) }))} />}
    </section>
  )
}
