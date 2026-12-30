import { stateSpeeds } from '@/game/player/animations/AnimationView'

import animationRu from '@/locales/ru/animation.json'
import controlsRu from '@/locales/ru/controls.json'
import menuRu from '@/locales/ru/menu.json'

import type { Shortcut } from '@/game/core/Shortcuts'
import type {
  AnimationChoice,
  AnimationCommand,
  PlayerAnimationState,
} from '@/game/player/animations/AnimationView'

export const animationLabels = {
  static: controlsRu.staticPose,
  idle: controlsRu.idle,
  walk: controlsRu.walk,
  jog: controlsRu.jog,
  run: controlsRu.run,
  sprint: controlsRu.sprint,
  auto: controlsRu.autoBySpeed,
} satisfies Record<AnimationChoice, string>

export const stateLabels: Record<PlayerAnimationState, string> = {
  ...animationLabels,
  defensiveIdle: controlsRu.defensiveStance,
  strafeLeft: controlsRu.sidestepLeft,
  strafeRight: controlsRu.sidestepRight,
  backpedal: controlsRu.backpedal,
}

type AnimationBinding = Omit<Shortcut, 'action' | 'enabled'> & {
  command: AnimationCommand
}

const choices = Object.keys(animationLabels) as AnimationChoice[]
export const animationBindings: AnimationBinding[] = [
  ...choices.map((value, i): AnimationBinding => ({
    code: 'Digit' + (i + 1),
    shift: true,
    category: 'Анимации',
    label: animationLabels[value],
    description:
      value === 'auto'
        ? controlsRu.selectMotionBySpeed
        : value === 'static'
          ? controlsRu.restoreInitialStance
          : value === 'idle'
            ? controlsRu.breathingAndWeightShift
            : stateSpeeds[value] + controlsRu.mS,
    command: { type: 'state', value },
  })),
  {
    code: 'KeyP',
    category: 'Анимации',
    label: animationRu.pause,
    description: controlsRu.pauseOrResume,
    command: { type: 'togglePause' },
  },
  {
    code: 'KeyP',
    shift: true,
    category: 'Анимации',
    label: controlsRu.resetAnimation,
    description: controlsRu.stopAtTheStartOfThe,
    command: { type: 'reset' },
  },
  {
    code: 'KeyD',
    category: 'Анимации',
    label: menuRu.movement,
    description: controlsRu.inPlaceOrStraightLine,
    command: { type: 'mode' },
  },
]

/** Связывает команды анимации с обработчиками. */
export const animationShortcuts = (
  send: (command: AnimationCommand) => void,
  enabled: () => boolean,
  single: () => boolean,
): Shortcut[] => {
  return animationBindings.map(({ command, ...binding }) => ({
    ...binding,
    enabled: () => enabled() && (command.type !== 'mode' || single()),
    action: () => send(command),
  }))
}
