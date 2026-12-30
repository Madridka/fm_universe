import { helpKey, hint, type Gesture, type Shortcut } from '../game/core/Shortcuts'

export const navigation = {
  help: helpKey,
  back: {
    code: 'Escape',
    category: 'Общие',
    label: 'Назад',
    description: 'Закрыть диалог или вернуться к предыдущей странице',
    context: 'global',
  },
  tab: {
    gesture: 'Tab',
    category: 'Общие',
    label: 'Фокус',
    description: 'Перейти к следующей кнопке',
  },
  tabs: {
    gesture: '← / →',
    category: 'Общие',
    label: 'Вкладки настроек',
    description: 'Выбрать соседнюю вкладку, когда фокус на её заголовке',
  },
  left: {
    code: 'ArrowLeft',
    category: 'Главное меню',
    label: 'Предыдущий',
    description: 'В теме «Панорама»',
    allowRepeat: true,
  },
  right: {
    code: 'ArrowRight',
    category: 'Главное меню',
    label: 'Следующий',
    description: 'В теме «Панорама»',
    allowRepeat: true,
  },
  up: {
    code: 'ArrowUp',
    category: 'Главное меню',
    label: 'Предыдущий',
    description: 'В темах «Ретро» и «Доска»',
    allowRepeat: true,
  },
  down: {
    code: 'ArrowDown',
    category: 'Главное меню',
    label: 'Следующий',
    description: 'В темах «Ретро» и «Доска»',
    allowRepeat: true,
  },
  open: {
    code: 'Enter',
    category: 'Главное меню',
    label: 'Открыть',
    description: 'Перейти к выбранному режиму',
  },
} satisfies Record<string, Omit<Shortcut, 'action'> | Gesture>

const databaseCommands: Gesture[] = [
  {
    gesture: 'Ctrl + K',
    category: 'Лаборатория',
    label: 'Поиск игрока',
    description: 'Перейти к поиску в базе футбольного мира',
  },
  {
    gesture: 'Enter',
    category: 'Лаборатория',
    label: 'Выбрать',
    description: 'Открыть запись или выполнить действие в фокусе',
  },
  {
    ...navigation.tabs,
    category: 'Лаборатория',
    label: 'Вкладки базы',
  },
]

export const databaseHints = databaseCommands.map(hint)

export function shellHints(horizontal?: boolean, settings = false) {
  const { help, back, tab, left, right, up, down, open } = navigation
  const commands = [help, back, tab]
  if (settings) return [...commands, navigation.tabs].map(hint)
  if (horizontal === undefined) return commands.map(hint)
  return [...commands, ...(horizontal ? [left, right] : [up, down]), open].map(hint)
}
