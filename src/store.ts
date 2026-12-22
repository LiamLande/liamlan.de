import { create } from 'zustand'

/** intro: title screen · walk: on foot · sit: camera moving into the monitor · computer: desktop UI · row: in the scull */
export type Mode = 'intro' | 'walk' | 'sit' | 'computer' | 'row'
export type Prompt = { id: 'desk' | 'boat' | 'leaveBoat'; label: string } | null

type State = {
  mode: Mode
  prompt: Prompt
  /** The 3D scene is only loaded once it is wanted, or after the title screen has painted. */
  sceneReady: boolean
  /** What the desktop opens straight away. */
  openOnBoot: string | null
  /** Where closing the desktop takes you. */
  returnTo: 'walk' | 'row'
  set: (s: Partial<State>) => void
}

export const useStore = create<State>((set) => ({
  mode: 'intro',
  prompt: null,
  sceneReady: false,
  openOnBoot: null,
  returnTo: 'walk',
  set: (s) => set(s),
}))
