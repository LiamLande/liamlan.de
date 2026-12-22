import { useStore } from '../store'
import { site } from '../site'

export function Intro({ can3d }: { can3d: boolean }) {
  const { sceneReady, set } = useStore()
  return (
    <section className="intro">
      <h1>{site.name}</h1>
      <p>{site.tagline}</p>
      <div className="row">
        {can3d && (
          <button id="enter" className="primary" disabled={!sceneReady} onClick={() => set({ mode: 'walk' })}>
            {sceneReady ? 'Step into the boathouse' : 'Opening the boathouse…'}
          </button>
        )}
        <button id="skip-cv" onClick={() => set({ mode: 'computer', openOnBoot: 'cv' })}>Skip to CV</button>
      </div>
      {!can3d && <p className="small">This browser can't show the 3D boathouse, but everything else is on the computer.</p>}
      {can3d && <p className="credit">Terrain: <a href="https://www.kartverket.no/" target="_blank" rel="noreferrer">© Kartverket</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>), adapted</p>}
    </section>
  )
}
