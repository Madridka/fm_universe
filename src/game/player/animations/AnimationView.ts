export const stateSpeeds = { static: 0, idle: 0, walk: 1.5, jog: 3, run: 5, sprint: 8 } as const
export type PlayerAnimationState = keyof typeof stateSpeeds
export type AnimationChoice = PlayerAnimationState | 'auto'
export type Marker = 'skeleton' | 'joints' | 'contacts' | 'direction' | 'surface'

export type AnimationCommand =
  | { type: 'state'; value: AnimationChoice }
  | { type: 'speed' | 'rate' | 'phase'; value: number }
  | { type: 'marker'; value: Marker }
  | {
      type:
        | 'play'
        | 'pause'
        | 'togglePause'
        | 'reset'
        | 'repeat'
        | 'step'
        | 'mode'
        | 'follow'
        | 'diagnostics'
    }

// Снимок для редактора. Объекты Three.js остаются внутри сцены.
export interface AnimationView {
  choice: AnimationChoice
  state: PlayerAnimationState
  target: PlayerAnimationState
  speed: number
  targetSpeed: number
  rate: number
  paused: boolean
  phase: number
  cadence: number // шагов в секунду
  stepLength: number
  support: 'left' | 'right' | 'both' | 'flight'
  blend: number // 0..1
  straight: boolean
  follow: boolean
  finished: boolean
  distance: number
  diagnostics: boolean
  markers: Record<Marker, boolean>
  updateMs: number
}
