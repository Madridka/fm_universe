import { movementViews } from '@/game/config/camera.config'

import animationRu from '@/locales/ru/animation.json'
import controlsRu from '@/locales/ru/controls.json'
import laboratoryRu from '@/locales/ru/laboratory.json'

import type { MovementView } from '@/game/config/camera.config'
import type { Shortcut } from '@/game/core/Shortcuts'
import type { Diagnostics } from '@/game/diagnostics/Diagnostics'

type MovementBinding = Omit<Shortcut, 'enabled' | 'action'> & {
  enabled?: (tools: Diagnostics) => boolean
  action: (tools: Diagnostics, event: KeyboardEvent) => void
}

const controls = {
  KeyW: [laboratoryRu.forward, controlsRu.moveForward],
  KeyS: [laboratoryRu.back, controlsRu.moveBackward],
  KeyA: [laboratoryRu.left, controlsRu.stepLeft],
  KeyD: [laboratoryRu.right, controlsRu.stepRight],
  KeyQ: [controlsRu.turnLeft, controlsRu.turnBodyLeft],
  KeyE: [controlsRu.turnRight, controlsRu.turnBodyRight],
  ShiftLeft: [controlsRu.sprintAlt, controlsRu.holdWithADirectionKey],
}

/** Обрабатывает ручное управление. */
const manual = (tools: Diagnostics) => tools.movement?.single?.route === 'manual'
/** Формирует команду для сценария. */
const team = (tools: Diagnostics) => !!tools.movement?.team
const views = Object.keys(movementViews) as MovementView[]
export const movementBindings: MovementBinding[] = [
  ...views.map((value, i): MovementBinding => ({
    code: 'Digit' + (i + 1),
    label: movementViews[value],
    description:
      value === 'all' || value === 'tactical' ? controlsRu.pitchOverview : controlsRu.followPlayer,
    category: 'Камера',
    enabled: tools => value !== 'all' || team(tools),
    action: tools => tools.move({ type: 'camera', value }),
  })),
  ...Object.entries(controls).map(([code, [label, description]]): MovementBinding => ({
    code,
    label,
    description,
    allowShift: true,
    category: 'Движение',
    enabled: manual,
    action: (tools, event) => {
      const single = tools.movement?.single
      if (single && !single.paused && !single.finished) single.keys.add(event.code)
    },
  })),
  ...[-1, 1].map((step): MovementBinding => ({
    code: step === 1 ? 'ArrowRight' : 'ArrowLeft',
    category: 'Движение',
    label: step === 1 ? controlsRu.next : controlsRu.previous,
    description: controlsRu.selectCameraTarget,
    enabled: team,
    action: tools => {
      const count = tools.squad.count
      const index = tools.movement?.selected ?? 0
      tools.move({ type: 'select', value: (index + step + count) % count })
    },
  })),
  {
    code: 'KeyP',
    category: 'Движение',
    label: animationRu.pause,
    description: controlsRu.pauseOrResume,
    action: tools => tools.move({ type: 'pause' }),
  },
  {
    code: 'KeyP',
    shift: true,
    category: 'Движение',
    label: laboratoryRu.rewind,
    description: controlsRu.returnToStartAndPause,
    action: tools => tools.move({ type: 'home' }),
  },
  {
    code: 'KeyX',
    category: 'Движение',
    label: controlsRu.turnAround,
    description: controlsRu.rotateBodyBy180,
    enabled: manual,
    action: tools => tools.move({ type: 'turn', value: 180 }),
  },
  {
    code: 'Escape',
    category: 'Движение',
    label: laboratoryRu.toEditor,
    description: controlsRu.exitDemo,
    action: tools => tools.exit(),
  },
]

/** Собирает команды демонстрации движения. */
export const movementShortcuts = (tools: Diagnostics): Shortcut[] => {
  return movementBindings.map(({ enabled, action, ...binding }) => ({
    ...binding,
    enabled: enabled && (() => enabled(tools)),
    action: event => action(tools, event),
  }))
}
