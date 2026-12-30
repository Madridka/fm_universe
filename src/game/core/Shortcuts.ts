import controlsRu from '@/locales/ru/controls.json'
import laboratoryRu from '@/locales/ru/laboratory.json'

/** Описание доступной команды без исполняемого обработчика. */
export interface CommandHint {
  label: string
  description: string
  category:
    | 'Общие'
    | 'Главное меню'
    | 'Лаборатория'
    | 'Камера'
    | 'Персонаж'
    | 'Экипировка'
    | 'Анимации'
    | 'Движение'
    | 'Редактор'
    | 'Диагностика'
  keys: string[]
}

type Command = Omit<CommandHint, 'keys'> & {
  enabled?: () => boolean
  context?: 'global' | 'help' | 'editor'
}

export type Shortcut = Command & {
  code: string
  shift?: boolean
  allowShift?: boolean
  allowRepeat?: boolean
  action: (event: KeyboardEvent) => void
}

export type Gesture = Command & { gesture: string }
type Definition = Shortcut | Gesture

export const helpKey = {
  code: 'KeyH',
  category: 'Общие',
  label: laboratoryRu.controls,
  description: controlsRu.showOrHideHelp,
  context: 'global',
} satisfies Omit<Shortcut, 'action'>

const names: Record<string, string> = {
  ArrowRight: '→',
  ArrowLeft: '←',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Escape: 'Esc',
  ShiftLeft: 'Shift',
}
const fieldSelector = [
  'input:not([type=radio]):not([type=checkbox])',
  'textarea',
  'select',
  '[contenteditable]:not([contenteditable=false])',
  '[role=textbox]',
  '[role=combobox]',
  '[role=listbox]',
  '[role=spinbutton]',
  '[role=searchbox]',
].join(',')

/** Нормализует сочетание клавиш. */
const binding = (code: string, shift = false) => {
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'Shift'
  const physical = code.replace(/^Numpad(?=\d$)/, 'Digit')
  return (shift ? 'Shift+' : '') + physical
}

/** Преобразует команду в подсказку без обработчика. */
export const hint = (command: Omit<Shortcut, 'action' | 'enabled'> | Gesture): CommandHint => {
  const { label, description, category } = command
  const keys =
    'gesture' in command
      ? [command.gesture]
      : [
          ...(command.shift ? ['Shift'] : []),
          names[command.code] ?? command.code.replace(/^(Key|Digit)/, ''),
        ]
  return { label, description, category, keys }
}

// Команды сцены и открытой справки не могут сработать одновременно.
// Жесты уже обслуживают OrbitControls и выбор игрока на canvas.
export class ShortcutRegistry {
  private readonly bindings = new Map<string, Shortcut[]>()

  constructor(private readonly commands: Definition[]) {
    for (const command of commands) {
      if (!('code' in command)) continue
      const key = binding(command.code, command.shift)
      const group = this.bindings.get(key) ?? []
      if (
        group.some(
          other =>
            other.context === 'global' ||
            command.context === 'global' ||
            (other.context === 'help') === (command.context === 'help'),
        )
      ) {
        throw new Error('Повторная привязка ' + key)
      }
      group.push(command)
      this.bindings.set(key, group)
    }
  }

  /** Собирает подсказки только для доступных команд. */
  hints() {
    return this.commands.filter(command => command.enabled?.() ?? true).map(hint)
  }

  /** Проверяет контекст ввода и передаёт сочетание активному обработчику. */
  dispatch(event: KeyboardEvent, help: boolean) {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey
    )
      return
    const group =
      this.bindings.get(binding(event.code, event.shiftKey)) ??
      (event.shiftKey
        ? this.bindings.get(binding(event.code))?.filter(item => item.allowShift)
        : undefined)
    if (!group) return
    const target = event.target instanceof Element ? event.target : null
    if (
      !help &&
      (document.querySelector(
        'dialog[open], [role=dialog][aria-modal=true], [aria-expanded=true][aria-haspopup]',
      ) ||
        target?.closest('[role=menu], [role=listbox], [aria-expanded=true][role=combobox]'))
    )
      return
    const command = group.find(
      ({ context }) => context === 'global' || (context === 'help') === help,
    )
    if (!command || (event.repeat && !command.allowRepeat) || command.enabled?.() === false) return
    if (command.context === 'editor') {
      if (!target?.closest('.appearance-editor') || target.closest('select')) return
      if (event.code === 'Enter' && !(target instanceof HTMLInputElement)) return
    } else if (
      target?.closest(fieldSelector) ||
      (target instanceof HTMLElement && target.isContentEditable)
    ) {
      return
    }
    event.preventDefault()
    command.action(event)
  }
}
