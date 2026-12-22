import { Course } from './Course'
import { Dock } from './Dock'
import { Sky } from './Sky'
import { Forest, Ground, Meadow } from './Terrain'
import { Water } from './Water'

export function Landscape() {
  return <><Sky /><Ground /><Forest /><Meadow /><Dock /><Course /><Water /></>
}
