import { createRoot } from 'react-dom/client'
import '@fontsource-variable/familjen-grotesk'
import './styles.css'
import { App } from './App'
import { club } from './site'

for (const [k, v] of Object.entries(club)) document.documentElement.style.setProperty(`--${k}`, v)

createRoot(document.getElementById('root')!).render(<App />)
