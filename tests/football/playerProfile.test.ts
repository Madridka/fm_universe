import { expect, test } from 'bun:test'
import { createPinia, setActivePinia } from 'pinia'

import { useDatabaseStore } from '@/stores/football/database'
import { usePlayerAttributesStore } from '@/stores/football/playerAttributes'
import { usePlayerProfileStore } from '@/stores/football/playerProfile'

import { attributeColor, ratingPreview } from '@/components/football/attributes/indicator'
import {
  compareValues,
  COORDINATES,
  levelOf,
  metrics,
  positionInfo,
  profileAt,
  radar,
} from '@/components/football/profile/analysis'
import { comparisonRows, participants } from '@/components/football/profile/comparison'
import { loadFootballDatabase, RATED_POSITIONS } from '@/football'

import en from '@/locales/en/profile.json'
import ru from '@/locales/ru/profile.json'

import type { PlayerId } from '@/football'

const database = await loadFootballDatabase()
/** Возвращает запись конкретной даты из действующей авторской выборки. */
const at = (id: PlayerId, date: string) =>
  profileAt(database, database.getPlayerSnapshot(id, date)!, date)!

const mbappe = at('player-kylian-mbappe', '2026-10-25')
const lunin = at('player-andriy-lunin', '2026-10-25')
const early = at('player-cristiano-ronaldo', '2014-05-24')
const late = at('player-cristiano-ronaldo', '2018-05-26')

test('Возраст, клуб и профиль относятся к выбранной дате', () => {
  expect(mbappe.age).toBe(27)
  expect(mbappe.club?.id).toBe('club-real-madrid')
  expect(early.primary).toBe('LW')
  expect(late.primary).toBe('ST')
  expect(early.id).not.toBe(late.id)
  expect(profileAt(database, early.snapshot, late.date)).toBeUndefined()
  expect(database.searchPlayers('Mbappe')).toContain(mbappe.player)
  expect(database.searchPlayers('Modric')[0].displayName).toBe('Luka Modrić')
})

test('Список синхронизирован со срезом, режимом оценки и регистрацией в клубе', async () => {
  setActivePinia(createPinia())
  const db = useDatabaseStore()
  db.db = database
  db.point = database.data.startPoints.find(p => p.date === mbappe.date)
  const store = usePlayerProfileStore()
  const editor = usePlayerAttributesStore()
  editor.developer = false
  await store.refresh()
  expect(store.filtered).toHaveLength(7)
  store.filters.club = 'club-real-madrid'
  expect(store.filtered).toHaveLength(4)
  for (const row of store.filtered) {
    expect(row.club?.id).toBe(store.filters.club)
    expect(ratingPreview(row.assessment.currentRange, editor.mode).kind).toBe('range')
  }
  store.filters.text = 'mbappe'
  expect(store.filtered.map(p => p.id)).toEqual([mbappe.id])
  db.point = database.data.startPoints.find(p => p.date === late.date)
  expect(store.filtered).toHaveLength(0)
  store.filters.text = 'modric'
  expect(store.filtered[0].primary).toBe('CM')
  editor.mode = 'DESCRIPTIVE'
  store.filters.minScore = '100'
  expect(store.filtered).toHaveLength(1)
})

test('Профиль показывает все открытые способности, 18 склонностей и отдельные умения вратаря', () => {
  const field = metrics(mbappe, 'EXACT')
  const keeper = metrics(lunin, 'EXACT')
  expect(field.filter(r => ['technical', 'physical', 'mental'].includes(r.group))).toHaveLength(39)
  expect(field.filter(r => r.group === 'tendencies')).toHaveLength(18)
  expect(field.some(r => r.group === 'personality')).toBe(false)
  expect(lunin.registration?.shirtNumber).toBe(13)
  expect(keeper.filter(r => r.group === 'goalkeeper')).toHaveLength(11)
  expect(keeper.filter(r => r.group === 'technical')).toHaveLength(17)
  expect(field.some(r => r.group === 'goalkeeper')).toBe(false)
})

test('Координаты и словари полны, просмотр другой позиции не меняет профиль', () => {
  const original = structuredClone(mbappe.profile)
  for (const id of RATED_POSITIONS) {
    const [x, y] = COORDINATES[id]
    expect(x).toBeGreaterThan(0)
    expect(x).toBeLessThan(100)
    expect(y).toBeGreaterThan(0)
    expect(y).toBeLessThan(100)
    expect(en.codes[id]).toBe(id)
    expect(ru.codes[id]).toBeTruthy()
    expect(positionInfo(mbappe, id, 'RANGES').familiarity).toBeUndefined()
  }
  expect(ru.codes.SS).toBe('ОФ')
  expect(COORDINATES.GK[0]).toBe(50)
  expect(COORDINATES.GK[1]).toBeGreaterThan(100 - 1650 / 105)
  expect(COORDINATES.CB[1]).toBeGreaterThan(65)
  expect(COORDINATES.ST[1]).toBeLessThan(20)
  expect(mbappe.profile).toEqual(original)
})

test('Палитра переключается только на границах, нейтральная шкала постоянна', () => {
  for (const threshold of [40, 55, 70, 80, 90, 95]) {
    expect(attributeColor(threshold)).not.toBe(attributeColor(threshold - 1))
    expect(attributeColor(threshold)).toBe(attributeColor(threshold + 1))
    expect(attributeColor(threshold, 'negative')).toBe(attributeColor(101 - threshold))
  }
  expect(attributeColor(1, 'neutral')).toBe(attributeColor(100, 'neutral'))
  expect(levelOf({ kind: 'range', min: 70, max: 80 })).toBe(75)
})

test('Радар использует открытые данные и не раскрывает разницу внутри категории', () => {
  const { acceleration, sprintSpeed } = mbappe.profile.abilities
  expect(radar(mbappe, 'EXACT')[0].low).toBe((acceleration + sprintSpeed) / 2)
  expect(radar(lunin, 'EXACT')[0].id).toBe('reflex')
  expect(radar(lunin, 'EXACT')).toHaveLength(7)
  const copy = structuredClone(mbappe)
  copy.profile.abilities.acceleration = 91
  const description = radar(copy, 'DESCRIPTIVE')
  const intervals = radar(copy, 'RANGES')
  copy.profile.abilities.acceleration = 92
  expect(radar(copy, 'DESCRIPTIVE')).toEqual(description)
  expect(radar(copy, 'RANGES')).toEqual(intervals)
  expect(metrics(copy, 'RANGES').some(row => row.estimate.kind === 'exact')).toBe(false)
})

test('Сравнение принимает версии одного игрока и до четырёх уникальных участников', () => {
  const ids = [early.id, early.id, late.id, lunin.id, mbappe.id, 'extra']
  expect(participants(ids)).toEqual([early.id, late.id, lunin.id, mbappe.id])
  const rows = comparisonRows([early, late, lunin, mbappe], 'RANGES', 'CM')
  expect(rows.every(row => row.delta === undefined && row.values.length === 4)).toBe(true)
  expect(rows.find(row => row.id === 'gkReflexes')?.values[0].kind).toBe('hidden')
  const pair = comparisonRows([early, late], 'EXACT', 'ST')
  expect(pair.find(row => row.id === 'finishing')?.delta).toBe(
    early.profile.abilities.finishing - late.profile.abilities.finishing,
  )
  const overlap = compareValues(
    [
      { kind: 'range', min: 70, max: 80 },
      { kind: 'range', min: 75, max: 85 },
    ],
    'positive',
  )
  expect(overlap.best).toEqual([false, false])
  expect(overlap.delta).toBeUndefined()
  const values = [
    { kind: 'exact', value: 5 },
    { kind: 'exact', value: 90 },
  ] as const
  expect(compareValues([...values], 'negative').best).toEqual([true, false])
  expect(compareValues([...values], 'neutral').best).toEqual([false, false])
})

test('Сохранённая копия влияет на просмотр только своего экземпляра', () => {
  const profile = structuredClone(early.profile)
  profile.abilities.finishing = 1
  const custom = profileAt(database, early.snapshot, early.date, {
    profile,
    currentState: early.state,
  })!
  expect(custom.profile.abilities.finishing).toBe(1)
  expect(early.profile.abilities.finishing).not.toBe(1)
  expect(custom.assessment.rating).toBeLessThan(early.assessment.rating)
})
