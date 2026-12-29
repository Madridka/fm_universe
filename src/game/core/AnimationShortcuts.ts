import {
  stateSpeeds,
  type AnimationChoice,
  type AnimationCommand,
  type PlayerAnimationState,
} from '../player/animations/AnimationView'
import type { Shortcut } from './Shortcuts'

export const animationLabels = {
  static: 'Статичная поза',
  idle: 'Ожидание',
  walk: 'Ходьба',
  jog: 'Лёгкий бег',
  run: 'Бег',
  sprint: 'Спринт',
  auto: 'Автовыбор по скорости',
} satisfies Record<AnimationChoice, string>

export const stateLabels: Record<PlayerAnimationState, string> = {
  ...animationLabels,
  defensiveIdle: 'Защитная стойка',
  strafeLeft: 'Приставной влево',
  strafeRight: 'Приставной вправо',
  backpedal: 'Спиной вперёд',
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
        ? 'Подбирать движение по скорости'
        : value === 'static'
          ? 'Вернуть исходную стойку'
          : value === 'idle'
            ? 'Дыхание и перенос веса'
            : stateSpeeds[value] + ' м/с',
    command: { type: 'state', value },
  })),
  {
    code: 'KeyP',
    category: 'Анимации',
    label: 'Пауза',
    description: 'Приостановить или продолжить',
    command: { type: 'togglePause' },
  },
  {
    code: 'KeyP',
    shift: true,
    category: 'Анимации',
    label: 'Сброс анимации',
    description: 'Остановить в начале цикла и пути',
    command: { type: 'reset' },
  },
  {
    code: 'KeyD',
    category: 'Анимации',
    label: 'Движение',
    description: 'На месте или по прямой',
    command: { type: 'mode' },
  },
]

export function animationShortcuts(
  send: (command: AnimationCommand) => void,
  enabled: () => boolean,
  single: () => boolean,
): Shortcut[] {
  return animationBindings.map(({ command, ...binding }) => ({
    ...binding,
    enabled: () => enabled() && (command.type !== 'mode' || single()),
    action: () => send(command),
  }))
}
