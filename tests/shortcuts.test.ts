import { expect, test } from 'bun:test'

import { animationShortcuts } from '@/game/core/AnimationShortcuts'
import { ShortcutRegistry } from '@/game/core/Shortcuts'

import type { Shortcut } from '@/game/core/Shortcuts'
import type { AnimationCommand } from '@/game/player/animations/AnimationView'

const command: Shortcut = {
  code: 'KeyH',
  category: 'Общие',
  label: 'Управление',
  description: 'Справка',
  action: () => {},
}

test('Дубли команд и привязки цифрового блока отклоняются при регистрации', () => {
  expect(() => new ShortcutRegistry([command, command])).toThrow()
  expect(
    () =>
      new ShortcutRegistry([
        { ...command, code: 'Digit6' },
        { ...command, code: 'Numpad6' },
      ]),
  ).toThrow()
  expect(
    () =>
      new ShortcutRegistry([
        { ...command, context: 'global' },
        { ...command, context: 'help' },
      ]),
  ).toThrow()
  expect(
    () =>
      new ShortcutRegistry([
        { ...command, context: 'editor' },
        { ...command, context: 'help' },
      ]),
  ).not.toThrow()
})

test('Справка формируется из активных привязок вместе с модификаторами и жестами', () => {
  let active = false
  const registry = new ShortcutRegistry([
    command,
    { ...command, shift: true, label: 'Статистика' },
    {
      gesture: 'ЛКМ',
      label: 'Вид',
      category: 'Камера',
      description: 'Вращение',
      enabled: () => active,
    },
  ])
  expect(registry.hints().map(item => item.keys)).toEqual([['H'], ['Shift', 'H']])
  active = true
  expect(registry.hints().at(-1)?.keys).toEqual(['ЛКМ'])
})

test('Анимации сохраняют цифры для камер и учитывают режим показа игрока', () => {
  let visible = true
  let single = true
  const sent: AnimationCommand[] = []
  const shortcuts = animationShortcuts(
    cmd => sent.push(cmd),
    () => visible,
    () => single,
  )
  const cameras = Array.from({ length: 7 }, (_, i) => ({ ...command, code: 'Digit' + (i + 1) }))
  const registry = new ShortcutRegistry([...cameras, ...shortcuts])
  /** Перечисляет сочетания клавиш. */
  const keys = () =>
    registry
      .hints()
      .filter(item => item.category === 'Анимации')
      .map(item => item.keys.join('+'))
  expect(keys()).toEqual([
    'Shift+1',
    'Shift+2',
    'Shift+3',
    'Shift+4',
    'Shift+5',
    'Shift+6',
    'Shift+7',
    'P',
    'Shift+P',
    'D',
  ])
  for (const shortcut of shortcuts) shortcut.action({} as KeyboardEvent)
  expect(sent).toEqual([
    ...['static', 'idle', 'walk', 'jog', 'run', 'sprint', 'auto'].map(value => ({
      type: 'state',
      value,
    })),
    { type: 'togglePause' },
    { type: 'reset' },
    { type: 'mode' },
  ])
  single = false
  expect(keys()).not.toContain('D')
  visible = false
  expect(keys()).toEqual([])
})
