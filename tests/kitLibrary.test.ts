import { expect, test } from 'bun:test'

import { assetIds, loadAsset, maxImageBytes, newId } from '@/game/player/kit/assets'
import { defaultKit, updateKit } from '@/game/player/kit/config'
import { exportKit, importKit, isSavedKit, kitTypes, makeSavedKit } from '@/game/player/kit/kitFile'
import { listKits } from '@/game/player/kit/library'
import { goalkeeperPresets, kitPresets, randomKit } from '@/game/player/kit/presets'

import type { KitType } from '@/game/player/kit/kitFile'

/** Получает очередную выборку. */
const sample = () => {
  return makeSavedKit(defaultKit, 'Сибирь', 'home', false)
}

test('Библиотека принимает все шаблоны, случайные дизайны и типы комплектов', () => {
  for (const type of Object.keys(kitTypes) as KitType[]) {
    const goalkeeper = type.startsWith('goalkeeper')
    for (const preset of goalkeeper ? goalkeeperPresets : kitPresets) {
      for (const kit of [preset, randomKit(preset)]) {
        expect(isSavedKit(makeSavedKit(kit, kit.name, type, goalkeeper))).toBe(true)
      }
    }
  }
  expect(isSavedKit(makeSavedKit(goalkeeperPresets[0], 'Вратарь', 'custom', true))).toBe(true)
  expect(() => makeSavedKit(defaultKit, ' ', 'home', false)).toThrow()
  expect(() => makeSavedKit(defaultKit, 'Клуб', 'home', true)).toThrow()
})

test('Переименование и обновление сохраняют ключ и дату создания. Копии получают новые ключи', () => {
  const first = sample()
  const changed = updateKit(first.config, {
    numberColor: { custom: '#010203' },
    jersey: { collar: { thickness: 1.15 } },
    printing: { name: { arc: true } },
  })
  const second = makeSavedKit(changed, 'Томск', first.type, false, first)
  const copy = makeSavedKit(second.config, 'Копия', second.type, false)
  expect(second.config.id).toBe(first.config.id)
  expect(second.createdAt).toBe(first.createdAt)
  expect(second.updatedAt).toBeGreaterThan(first.updatedAt)
  expect(first.config.name).toBe('Сибирь')
  expect(second.config.name).toBe('Томск')
  expect(copy.config.id).not.toBe(second.config.id)
  expect(copy.config.printing.name.arc).toBe(true)
  expect(copy.config.jersey.collar.thickness).toBe(1.15)
})

test('JSON переносит командный дизайн и не перезаписывает запись при повторном импорте', async () => {
  const original = sample()
  const file = await exportKit(original, new Map())
  const { kit, blobs } = await importKit(file)
  const again = await importKit(file)
  expect(file.type.split(';')[0]).toBe('application/json')
  expect(blobs.size).toBe(0)
  expect(kit.config).toEqual({ ...original.config, id: kit.config.id })
  expect(new Set([original.config.id, kit.config.id, again.kit.config.id]).size).toBe(3)
})

/** Подготавливает переносимое представление. */
const portable = (kit: unknown, images: Record<string, string> = {}, version = 1) => {
  return new Blob([JSON.stringify({ version, kit, images })])
}

test('Отклоняет неверные типы, версии, лишние поля и параметры вне диапазона', async () => {
  const kit = sample()
  const { config } = kit
  await expect(importKit(new Blob(['{']))).rejects.toThrow('JSON')
  await expect(importKit(portable(kit, {}, 2))).rejects.toThrow('Версия')
  await expect(importKit(portable({ ...kit, type: 'invalid' }))).rejects.toThrow()
  await expect(importKit(portable({ ...kit, updatedAt: 0 }))).rejects.toThrow()
  for (const patch of [
    { version: 2 },
    { appearance: { height: 1.9 } },
    { colors: { ...config.colors, primary: 'red' } },
    { socks: { ...config.socks, count: 10000 } },
    { shorts: { ...config.shorts, waist: 'true' } },
    { numberColor: { custom: '#invalid' } },
    { printing: { ...config.printing, name: { ...config.printing.name, size: -10 } } },
    { branding: [] },
    { jersey: { ...config.jersey, pattern: { ...config.jersey.pattern, start: 99 } } },
  ]) {
    await expect(importKit(portable({ ...kit, config: { ...config, ...patch } }))).rejects.toThrow()
  }
})

test('Проверяет все ссылки на изображения, включая повторные и выключенные', async () => {
  const id = newId()
  const kit = structuredClone(sample())
  for (const index of [1, 2]) kit.config.branding[index].assetId = id
  expect(assetIds(kit.config)).toEqual([id])
  await expect(exportKit(kit, new Map())).rejects.toThrow('изображение')
  await expect(importKit(portable(kit))).rejects.toThrow('изображений')
  for (const source of [
    'https://example.invalid/logo.png',
    'data:image/svg+xml;base64,PHN2Zy8+',
    'data:image/png;base64,AAAA',
    'data:image/png;base64,invalid!',
  ]) {
    await expect(importKit(portable(kit, { [id]: source }))).rejects.toThrow()
  }
  const empty = new File([], 'empty.png', { type: 'image/png' })
  const huge = new File([new Uint8Array(maxImageBytes + 1)], 'huge.png', { type: 'image/png' })
  await expect(loadAsset(empty)).rejects.toThrow('3 МБ')
  await expect(loadAsset(huge)).rejects.toThrow('3 МБ')
})

test('При недоступности IndexedDB возвращает понятную ошибку', async () => {
  await expect(listKits()).rejects.toThrow('IndexedDB')
})
