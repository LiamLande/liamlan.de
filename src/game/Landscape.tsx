import { Course } from './Course'
import { Dock } from './Dock'
import { Sky } from './Sky'
import { Forest } from './Forest'
import { Shore } from './Shore'
import { Ground, Meadow } from './Terrain'
import { Water } from './Water'

export function Landscape() {
  return <><Sky /><Ground /><Forest /><Meadow /><Shore /><Dock /><Course /><Water /></>
}
