import { useCallback, useEffect, useMemo, useState } from 'react'
import { useStore } from '../store'
import { site } from '../site'
import { cvPdf, cvText, docs, folders, type Doc } from '../content'
import { paintWallpaper } from '../wallpaper'
import { Window, type Win } from './Window'
import { Contact, CvViewer, DocViewer, Finder } from './apps'
import { Icon } from './Icon'

let z = 10
const small = () => innerWidth < 720

export function Desktop({ can3d }: { can3d: boolean }) {
  const { openOnBoot, set, sceneReady, returnTo } = useStore()
  const [wins, setWins] = useState<Win[]>([])
  const [menu, setMenu] = useState(false)
  const [now, setNow] = useState(() => new Date())

  const open = useCallback((id: string, title: string, w = 760, h = 560) => {
    setWins((ws) => {
      if (ws.some((x) => x.id === id)) return ws.map((x) => (x.id === id ? { ...x, min: false, z: ++z } : x))
      const n = ws.length % 5
      const y = 44 + n * 26
      const W = Math.min(w, innerWidth - 40), H = Math.max(260, Math.min(h, innerHeight - y - 100)) // clear of the dock
      return [...ws, {
        id, title, w: W, h: H, z: ++z, min: false, max: small(),
        x: Math.max(12, Math.min(innerWidth - W - 12, (innerWidth - W) / 2 - 60 + n * 30)), y,
      }]
    })
  }, [])
  const openCv = useCallback(() => open('cv', 'CV.pdf', 780, 900), [open])
  const openDoc = useCallback((d: Doc) => open(`doc:${d.path}`, d.name, 720, 640), [open])
  const openFolder = useCallback((f: string) => open(`folder:${f}`, f, 720, 440), [open])
  const leave = useCallback(() => set({ mode: sceneReady && can3d ? returnTo : 'intro', openOnBoot: null, returnTo: 'walk' }), [set, sceneReady, can3d, returnTo])

  useEffect(() => { if (openOnBoot === 'cv') openCv() }, [openOnBoot, openCv])
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 10000); return () => clearInterval(t) }, [])

  const wall = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 1600
    c.height = 900
    paintWallpaper(c.getContext('2d')!, 1600, 900)
    return c.toDataURL('image/jpeg', 0.9)
  }, [])

  const patch = (id: string, p: Partial<Win>) => setWins((ws) => ws.map((w) => (w.id === id ? { ...w, ...p } : w)))
  const visible = wins.filter((w) => !w.min).sort((a, b) => b.z - a.z)
  const active = visible[0]
  const icons = [
    ...(cvText || cvPdf ? [{ key: 'cv', label: 'CV.pdf', icon: 'pdf' as const, go: openCv }] : []),
    ...folders.map((f) => ({ key: f, label: f, icon: 'folder' as const, go: () => openFolder(f) })),
  ]
  const dock = [
    { key: 'cv', label: 'CV', icon: 'pdf' as const, go: openCv, on: 'cv' },
    { key: 'files', label: 'Files', icon: 'files' as const, go: () => folders[0] && openFolder(folders[0]), on: 'folder:' },
    { key: 'contact', label: 'Contact', icon: 'mail' as const, go: () => open('contact', 'Contact', 460, 380), on: 'contact' },
    { key: 'leave', label: !can3d ? 'Back to start' : returnTo === 'row' ? 'Back to the boat' : 'Back to the boathouse', icon: 'oars' as const, go: leave, on: '-' },
  ]

  return (
    <div className="os" style={{ backgroundImage: `url(${wall})` }} onPointerDown={() => menu && setMenu(false)}>
      <header className="menubar">
        <div onPointerDown={(e) => e.stopPropagation()}>
          <button id="os-menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name="oars" /><b>{site.name}</b></button>
          {menu && (
            <div className="menu">
              <button onClick={() => { setMenu(false); open('contact', 'Contact', 460, 380) }}>Contact</button>
              <button onClick={leave}>{!can3d ? 'Back to start' : returnTo === 'row' ? 'Back to the boat' : 'Back to the boathouse'}</button>
            </div>
          )}
        </div>
        <span className="active">{active?.title ?? 'Desktop'}</span>
        <time>{now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} {now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</time>
      </header>

      <div className="icons">
        {icons.map((i) => <button key={i.key} onClick={i.go}><Icon name={i.icon} /><span>{i.label}</span></button>)}
      </div>

      {wins.map((w) => {
        const doc = w.id.startsWith('doc:') ? docs.find((d) => d.path === w.id.slice(4)) : null
        return (
          <Window key={w.id} win={w} active={active?.id === w.id}
            onFocus={() => active?.id !== w.id && patch(w.id, { z: ++z })}
            onChange={(p) => patch(w.id, p)}
            onClose={() => setWins((ws) => ws.filter((x) => x.id !== w.id))}>
            {w.id === 'cv' && <CvViewer />}
            {w.id === 'contact' && <Contact />}
            {w.id.startsWith('folder:') && <Finder start={w.id.slice(7)} onOpen={openDoc} onTitle={(t) => w.title !== t && patch(w.id, { title: t })} />}
            {doc && <DocViewer doc={doc} />}
          </Window>
        )
      })}

      <footer className="dock">
        {dock.map((d) => (
          <button key={d.key} onClick={d.go} aria-label={d.label} data-open={wins.some((w) => w.id.startsWith(d.on))}>
            <Icon name={d.icon} /><span>{d.label}</span>
          </button>
        ))}
      </footer>
    </div>
  )
}
