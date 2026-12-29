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

export function animationShortcuts(
  send: (command: AnimationCommand) => void,
  enabled: () => boolean,
  single: () => boolean,
): Shortcut[] {
  const choices = Object.keys(animationLabels) as AnimationChoice[]
  return [
    ...choices.map((value, i): Shortcut => ({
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
      enabled,
      action: () => send({ type: 'state', value }),
    })),
    {
      code: 'KeyP',
      category: 'Анимации',
      label: 'Пауза',
      description: 'Приостановить или продолжить',
      enabled,
      action: () => send({ type: 'togglePause' }),
    },
    {
      code: 'KeyP',
      shift: true,
      category: 'Анимации',
      label: 'Сброс анимации',
      description: 'Остановить в начале цикла и пути',
      enabled,
      action: () => send({ type: 'reset' }),
    },
    {
      code: 'KeyD',
      category: 'Анимации',
      label: 'Движение',
      description: 'На месте или по прямой',
      enabled: () => enabled() && single(),
      action: () => send({ type: 'mode' }),
    },
  ]
}
