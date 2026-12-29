import { movementViews, type MovementView } from '../config/camera.config'
import type { Diagnostics } from '../diagnostics/Diagnostics'
import type { Shortcut } from './Shortcuts'

type MovementBinding = Omit<Shortcut, 'enabled' | 'action'> & {
  enabled?: (tools: Diagnostics) => boolean
  action: (tools: Diagnostics, event: KeyboardEvent) => void
}

const controls = {
  KeyW: ['Вперёд', 'Движение вперёд'],
  KeyS: ['Назад', 'Движение спиной'],
  KeyA: ['Влево', 'Приставной шаг влево'],
  KeyD: ['Вправо', 'Приставной шаг вправо'],
  KeyQ: ['Поворот влево', 'Повернуть корпус влево'],
  KeyE: ['Поворот вправо', 'Повернуть корпус вправо'],
  ShiftLeft: ['Ускорение', 'Удерживать вместе с направлением'],
}

const manual = (tools: Diagnostics) => tools.movement?.single?.route === 'manual'
const team = (tools: Diagnostics) => !!tools.movement?.team
const views = Object.keys(movementViews) as MovementView[]
export const movementBindings: MovementBinding[] = [
  ...views.map((value, i): MovementBinding => ({
    code: 'Digit' + (i + 1),
    label: movementViews[value],
    description: value === 'all' || value === 'tactical' ? 'Обзор поля' : 'Следить за игроком',
    category: 'Камера',
    enabled: (tools) => value !== 'all' || team(tools),
    action: (tools) => tools.move({ type: 'camera', value }),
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
    label: step === 1 ? 'Следующий' : 'Предыдущий',
    description: 'Выбрать игрока для камеры',
    enabled: team,
    action: (tools) => {
      const count = tools.squad.count
      const index = tools.movement?.selected ?? 0
      tools.move({ type: 'select', value: (index + step + count) % count })
    },
  })),
  {
    code: 'KeyP',
    category: 'Движение',
    label: 'Пауза',
    description: 'Приостановить или продолжить',
    action: (tools) => tools.move({ type: 'pause' }),
  },
  {
    code: 'KeyP',
    shift: true,
    category: 'Движение',
    label: 'В начало',
    description: 'Вернуть на старт с паузой',
    action: (tools) => tools.move({ type: 'home' }),
  },
  {
    code: 'KeyX',
    category: 'Движение',
    label: 'Разворот',
    description: 'Повернуть корпус на 180°',
    enabled: manual,
    action: (tools) => tools.move({ type: 'turn', value: 180 }),
  },
  {
    code: 'Escape',
    category: 'Движение',
    label: 'В редактор',
    description: 'Выйти из демонстрации',
    action: (tools) => tools.exit(),
  },
]

export function movementShortcuts(tools: Diagnostics): Shortcut[] {
  return movementBindings.map(({ enabled, action, ...binding }) => ({
    ...binding,
    enabled: enabled && (() => enabled(tools)),
    action: (event) => action(tools, event),
  }))
}
