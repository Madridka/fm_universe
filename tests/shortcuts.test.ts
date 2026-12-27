import { expect, test } from 'bun:test'
import { ShortcutRegistry, type Shortcut } from '../src/game/core/Shortcuts'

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
  expect(registry.hints().map((item) => item.keys)).toEqual([['H'], ['Shift', 'H']])
  active = true
  expect(registry.hints().at(-1)?.keys).toEqual(['ЛКМ'])
})
