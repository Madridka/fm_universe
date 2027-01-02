import { expect, test } from 'bun:test'

import { editProfile, profileChanges } from '@/components/football/attributes/temporaryProfile'
import { loadFootballDatabase } from '@/football'
import { getSource } from '@/football/domain/attributes'
import { playerNames } from '@/football/domain/playerNames'
import { batch, simulate } from '@/football/simulation/engine'
import { distance } from '@/football/simulation/geometry'
import { owner } from '@/football/simulation/model'
import { scenario, SCENARIOS, substitute } from '@/football/simulation/scenarios'
import { ballSymbol, pitchLabels } from '@/views/football/pitchLabels'

import type { ProfileEdit } from '@/components/football/attributes/temporaryProfile'

test('Короткое имя и имя комментария не зависят от разбиения строки', async () => {
  const db = await loadFootballDatabase()
  const expected = {
    'player-vinicius-junior': 'Vini Jr.',
    'player-cristiano-ronaldo': 'Ronaldo',
    'player-luka-modric': 'Modrić',
    'player-toni-kroos': 'Kroos',
    'player-kylian-mbappe': 'Mbappé',
    'player-casemiro': 'Casemiro',
  }
  for (const person of db.data.players) {
    const names = playerNames(person)
    expect(names.full).toBe(person.fullName)
    expect(names.display).toBe(person.displayName)
    expect(names.short).toBe(
      Object.entries(expected).find(([key]) => key === person.id)?.[1] ?? names.short,
    )
  }
  expect(
    playerNames({
      ...db.data.players[0],
      lastName: 'van der Meer',
      displayName: 'T. van der Meer',
      commentaryName: 'T.',
    }),
  ).toMatchObject({ short: 'van der Meer', commentary: 'T.' })
})

test('Участники, подписи и мяч разделены во всех стартовых расстановках', () => {
  for (const id of SCENARIOS) {
    const e = scenario(id)
    const labels = Object.fromEntries(e.players.map(p => [p.id, 'Modrić']))
    const ball = ballSymbol(e.ball, e.players)
    expect(e.players.every(p => distance(p, ball) > 2.25)).toBe(true)
    const captions = pitchLabels(e.players, labels, 2, ball, e.field)
    expect(captions[0].id).toBe(2)
    for (const caption of captions) {
      expect(
        captions.some(
          other =>
            other !== caption &&
            Math.abs(other.x - caption.x) < other.halfWidth + caption.halfWidth &&
            Math.abs(other.y - caption.y) < 3,
        ),
      ).toBe(false)
    }
  }
})

test('Временные изменения переходят в одиночный расчёт, серию и сравнение, отмена сохраняет источник', async () => {
  const db = await loadFootballDatabase()
  const version = db.getPlayerSnapshot('player-luka-modric', '2018-05-26')!
  const other = db.getPlayerSnapshot('player-toni-kroos', '2018-05-26')!
  const e = scenario('press')
  const p = owner(e)
  substitute(p, version)
  const initial = structuredClone(p)
  const changes: ProfileEdit[] = [
    { group: 'attribute', id: 'shortPassing', value: 30.125 },
    { group: 'attribute', id: 'longPassing', value: 30 },
    { group: 'attribute', id: 'ballControl', value: 30 },
    { group: 'attribute', id: 'dribbleFrequency', value: 15 },
    { group: 'attribute', id: 'selfControl', value: 63 },
    { group: 'state', id: 'energy', value: 73 },
  ]
  for (const change of changes) Object.assign(p, editProfile(initial, p, [change]))
  const edited = profileChanges(initial, p)
  expect(edited).toHaveLength(changes.length)
  expect(simulate(e).start.profile).toEqual(p.profile)
  const seen: number[] = []
  batch(
    e,
    10,
    { mode: 'auto' },
    { inspect: r => seen.push(r.start.profile.abilities.shortPassing) },
  )
  expect(seen).toEqual(Array(10).fill(30.125))
  const copy = structuredClone(initial)
  substitute(copy, other)
  Object.assign(copy, editProfile(copy, copy, edited))
  expect(copy.profile.abilities.shortPassing).toBe(30.125)
  expect(copy.state.energy).toBe(73)
  Object.assign(p, editProfile(initial, p, [{ group: 'attribute', id: 'longPassing' }]))
  expect(profileChanges(initial, p)).toHaveLength(changes.length - 1)
  expect(getSource(p.profile, 'longPassing')).toBe(getSource(initial.profile, 'longPassing'))
  expect(p.profile.abilities.shortPassing).toBe(30.125)
  expect(initial.profile.abilities.longPassing).toBe(
    version.attributeProfile!.abilities.longPassing,
  )
  expect(other.attributeProfile!.abilities.shortPassing).not.toBe(30.125)
})
