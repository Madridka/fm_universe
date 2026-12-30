import { expect, test } from 'bun:test'

import { allControlHints } from '@/config/controls'
import { menuItems, modes } from '@/config/menuItems'
import { menuThemes } from '@/config/menuThemes'
import { shellHints } from '@/config/navigation'

test('Меню показывает только четыре игровых режима до появления сохранения', () => {
  const items = menuItems()
  expect(items.map(({ id }) => id)).toEqual(['quick-match', 'career', 'what-if', 'evolutions'])
  expect(items.every(({ status }) => status === 'preview')).toBe(true)
  expect(items.map(({ name }) => name)).toEqual(modes.map(({ name }) => name))
  const withResume = menuItems('career')
  expect(withResume[0]).toMatchObject({ id: 'continue', title: 'Продолжить', name: 'career' })
  expect(withResume.slice(1)).toEqual(items)
  expect(menuItems()).toEqual(items)
})

test('У каждой темы есть собственный фон и отдельная компактная миниатюра WebP', async () => {
  expect(menuThemes.map(({ id }) => id)).toEqual(['retro', 'panorama', 'tactics'])
  const urls = new Set(menuThemes.flatMap(({ preview, background }) => [preview, background]))
  expect(urls.size).toBe(menuThemes.length * 2)
  for (const { preview, background } of menuThemes) {
    const mini = Bun.file(new URL(preview))
    const art = Bun.file(new URL(background))
    expect(await mini.slice(8, 12).text()).toBe('WEBP')
    expect(await art.slice(8, 12).text()).toBe('WEBP')
    expect(mini.size).toBeLessThan(art.size)
  }
})

test('Справка учитывает ориентацию меню и не показывает команды редактора на старте', () => {
  /** Перечисляет сочетания клавиш. */
  const keys = (horizontal: boolean) => shellHints(horizontal).map(({ keys }) => keys.join('+'))
  expect(keys(true)).toEqual(['H', 'Esc', 'Tab', '←', '→', 'Enter'])
  expect(keys(false)).toEqual(['H', 'Esc', 'Tab', '↑', '↓', 'Enter'])
  expect(shellHints().every(item => item.category === 'Общие')).toBe(true)
})

test('Настройки собирают команды обоих режимов сцены без DOM и WebGL', () => {
  const assignments = allControlHints()
  /** Ищет соответствие в справочнике. */
  const lookup = (category: string, keys: string) =>
    assignments.find(hint => hint.category === category && hint.keys.join('+') === keys)?.label
  expect(lookup('Главное меню', 'Enter')).toBe('Открыть')
  expect(lookup('Камера', '7')).toBe('Team Preview')
  expect(lookup('Лаборатория', '7')).toBe('All 22')
  expect(lookup('Анимации', 'Shift+5')).toBe('Бег')
  expect(lookup('Движение', 'D')).toBe('Вправо')
  expect(lookup('Экипировка', 'Shift+K')).toBe('Случайные цвета')
  expect(lookup('Диагностика', 'Shift+H')).toBe('Производительность')
  expect(assignments.filter(({ keys }) => keys.join('+') === 'H')).toHaveLength(1)
})
