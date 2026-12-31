import { helpKey, hint } from '@/game/core/Shortcuts'

import controlsRu from '@/locales/ru/controls.json'
import laboratoryRu from '@/locales/ru/laboratory.json'

import type { Gesture, Shortcut } from '@/game/core/Shortcuts'

export const navigation = {
  help: helpKey,
  back: {
    code: 'Escape',
    category: 'Общие',
    label: laboratoryRu.back,
    description: controlsRu.closeTheDialogOrReturnTo,
    context: 'global',
  },
  tab: {
    gesture: 'Tab',
    category: 'Общие',
    label: controlsRu.focus,
    description: controlsRu.moveToTheNextButton,
  },
  tabs: {
    gesture: '← / →',
    category: 'Общие',
    label: controlsRu.settingsTabs,
    description: controlsRu.selectTheAdjacentTabWhileIts,
  },
  left: {
    code: 'ArrowLeft',
    category: 'Главное меню',
    label: controlsRu.previous,
    description: controlsRu.inPanorama,
    allowRepeat: true,
  },
  right: {
    code: 'ArrowRight',
    category: 'Главное меню',
    label: controlsRu.next,
    description: controlsRu.inPanorama,
    allowRepeat: true,
  },
  up: {
    code: 'ArrowUp',
    category: 'Главное меню',
    label: controlsRu.previous,
    description: controlsRu.inRetroAndTacticsBoard,
    allowRepeat: true,
  },
  down: {
    code: 'ArrowDown',
    category: 'Главное меню',
    label: controlsRu.next,
    description: controlsRu.inRetroAndTacticsBoard,
    allowRepeat: true,
  },
  open: {
    code: 'Enter',
    category: 'Главное меню',
    label: controlsRu.open,
    description: controlsRu.enterTheSelectedMode,
  },
} satisfies Record<string, Omit<Shortcut, 'action'> | Gesture>

const databaseCommands: Gesture[] = [
  {
    gesture: '↑ / ↓',
    category: 'Лаборатория',
    label: controlsRu.select,
    description: controlsRu.rosterMove,
  },
  {
    gesture: 'Ctrl + K',
    category: 'Лаборатория',
    label: controlsRu.playerSearch,
    description: controlsRu.goToFootballDatabaseSearch,
  },
  {
    gesture: 'Enter',
    category: 'Лаборатория',
    label: controlsRu.select,
    description: controlsRu.openTheRecordOrActivateThe,
  },
  {
    ...navigation.tabs,
    category: 'Лаборатория',
    label: controlsRu.databaseTabs,
  },
]

export const databaseHints = databaseCommands.map(hint)

/** Выбирает команды с учётом ориентации меню. */
export const shellHints = (horizontal?: boolean, settings = false) => {
  const { help, back, tab, left, right, up, down, open } = navigation
  const commands = [help, back, tab]
  if (settings) return [...commands, navigation.tabs].map(hint)
  if (horizontal === undefined) return commands.map(hint)
  return [...commands, ...(horizontal ? [left, right] : [up, down]), open].map(hint)
}
