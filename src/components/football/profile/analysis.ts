import { ratingPreview } from '@/components/football/attributes/indicator'
import {
  ATTRIBUTE_IDS,
  ATTRIBUTES,
  createCurrentState,
  getPositionAssessment,
  POSITION_ENTRIES,
  presentAttribute,
  presentRating,
  RATING_BANDS,
  resolvePlayerProfile,
  SPECIAL_SKILL_IDS,
  STATE_IDS,
  withProfilePositions,
} from '@/football'

import type {
  AbilityId,
  AttributePresentation,
  AttributeVisibilityMode,
  FootballDatabase,
  Interpretation,
  PlayerSnapshot,
  PlayingPosition,
} from '@/football'
import type { PlayerProfileDocument } from '@/football/infrastructure/playerProfiles'

export const COORDINATES: Record<PlayingPosition, [number, number]> = {
  GK: [50, 92],
  CB: [50, 78],
  LB: [12, 75],
  RB: [88, 75],
  LWB: [10, 62],
  RWB: [90, 62],
  DM: [50, 63],
  CM: [50, 49],
  LM: [13, 49],
  RM: [87, 49],
  AM: [50, 35],
  LW: [15, 22],
  RW: [85, 22],
  SS: [50, 22],
  ST: [50, 9],
}

export const AXES = {
  field: {
    pace: ['acceleration', 'sprintSpeed'],
    shooting: ['finishing', 'longShots', 'shotPower'],
    pass: ['shortPassing', 'longPassing', 'crossing'],
    dribble: ['dribbling', 'ballControl', 'firstTouch'],
    defence: ['standingTackle', 'slidingTackle', 'marking', 'defensivePositioning'],
    body: ['strength', 'stamina', 'balance', 'jumping'],
    mind: ['vision', 'decisions', 'anticipation', 'scanning'],
  },
  keeper: {
    reflex: ['gkReflexes', 'reactions'],
    hands: ['gkHandling'],
    positioning: ['gkPositioning'],
    aerial: ['gkAerialReach', 'gkRushingOut'],
    duel: ['gkOneOnOnes'],
    feet: ['gkKicking', 'shortPassing', 'firstTouch'],
    area: ['gkCommandOfArea', 'gkPunching'],
  },
} satisfies Record<string, Record<string, AbilityId[]>>

/** Открывает только запись выбранной даты, учитывая сохранённую копию редактора. */
export const profileAt = (
  db: FootballDatabase,
  snapshot: PlayerSnapshot,
  date: string,
  saved?: PlayerProfileDocument,
) => {
  const player = db.getPlayerById(snapshot.playerId)
  if (!player || db.getPlayerSnapshot(player.id, date)?.id !== snapshot.id) return
  const age = db.getPlayerAgeAtDate(player.id, date)
  const profile = saved
    ? withProfilePositions(saved.profile, snapshot)
    : snapshot.attributeProfile?.primaryPosition
      ? snapshot.attributeProfile
      : resolvePlayerProfile(snapshot, age)
  const primary = profile.primaryPosition
  if (!primary) return
  const state = saved?.currentState ?? createCurrentState()
  const registration = db.getPlayerRegistration(player.id, date)
  const club = db.getPlayerClubAtDate(player.id, date)
  return {
    id: snapshot.id,
    player,
    snapshot,
    age,
    date,
    profile,
    state,
    primary,
    registration,
    club,
    team: club && db.getClubSnapshot(club.id, date),
    season: db.getSeason(snapshot.seasonId)?.displayName,
    assessment: getPositionAssessment(profile, primary, state),
  }
}

export type Profile = NonNullable<ReturnType<typeof profileAt>>
export type Estimate = AttributePresentation
export interface Metric {
  id: string
  group: string
  tone: Interpretation
  estimate: Estimate
  percent?: boolean
}

/** Строит строки для профиля и сравнения без доступа к закрытым чертам личности. */
export const metrics = ({ profile, state, primary }: Profile, mode: AttributeVisibilityMode) => {
  const rows: Metric[] = []
  for (const id of ATTRIBUTE_IDS) {
    const field = ATTRIBUTES[id]
    if (field.applicableTo === 'goalkeeper' && primary !== 'GK') continue
    const estimate = presentAttribute(profile, id, mode)
    if (estimate.kind !== 'hidden')
      rows.push({ id, group: field.category, tone: field.interpretation, estimate })
  }
  for (const id of SPECIAL_SKILL_IDS) {
    const value = profile.specialSkills[id]
    if (value !== undefined)
      rows.push({
        id,
        group: 'specialSkills',
        tone: 'positive',
        estimate: presentRating(value, mode),
      })
  }
  for (const id of STATE_IDS) {
    const tone = ['accumulatedFatigue', 'nervousness', 'frustration'].includes(id)
      ? 'negative'
      : 'positive'
    const estimate =
      mode === 'EXACT'
        ? { kind: 'exact' as const, value: state[id] }
        : presentRating(Math.max(1, state[id]), mode)
    rows.push({ id, group: 'currentState', tone, estimate, percent: mode === 'EXACT' })
  }
  return rows
}

/** Возвращает границы только уже открытой оценки. */
export const bounds = (value: Estimate) => {
  if (value.kind === 'exact') return [value.value, value.value]
  if (value.kind === 'range') return [value.min, value.max]
  return undefined
}

/** Для словесной оценки длина и цвет зависят исключительно от ключа категории. */
export const levelOf = (value: Estimate) => {
  const pair = bounds(value)
  if (pair) return (pair[0] + pair[1]) / 2
  if (value.kind !== 'description') return 0
  const key = value.labelKey.split('.').at(-1)
  if (value.labelKey.includes('.ratingBands.'))
    return RATING_BANDS.find(([, label]) => label === key)?.[0] ?? 0
  const levels = [
    'veryWeak',
    'weak',
    'average',
    'good',
    'veryGood',
    'excellent',
    'exceptional',
    'worldClass',
  ]
  const index = levels.indexOf(key ?? '')
  if (index >= 0) return [15, 37, 52, 65, 75, 82, 87, 95][index]
  const band = ['avoids', 'rarely', 'sometimes', 'often', 'strongly'].indexOf(key ?? '')
  if (band >= 0) return 10 + 20 * band
  const intensity = ['veryLow', 'low', 'medium', 'high', 'veryHigh'].indexOf(key ?? '')
  return intensity < 0 ? 0 : 10 + 20 * intensity
}

/** Усредняет отдельно видимые границы. Словесные категории остаются порядковыми. */
export const radar = (item: Profile, mode: AttributeVisibilityMode) => {
  const axes = item.primary === 'GK' ? AXES.keeper : AXES.field
  return Object.entries<AbilityId[]>(axes).map(([id, fields]) => {
    const estimates = fields.map(field => presentAttribute(item.profile, field, mode))
    const limits = estimates.map(value => bounds(value) ?? [levelOf(value), levelOf(value)])
    /** Ось имеет единую шкалу 0–100 для всех футболистов. */
    const mean = (side: number) => limits.reduce((sum, pair) => sum + pair[side], 0) / limits.length
    return { id, low: mean(0), high: mean(1) }
  })
}

/** Сопоставляет диапазоны без восстановления точного центра. */
export const compareValues = (values: Estimate[], tone: Interpretation) => {
  const pairs = values.map(bounds)
  const equal = values.every(value => JSON.stringify(value) === JSON.stringify(values[0]))
  const [a, b] = values
  const delta =
    values.length === 2 && a.kind === 'exact' && b.kind === 'exact' ? a.value - b.value : undefined
  const best = pairs.map((pair, i) => {
    if (!pair || equal || tone === 'neutral' || pairs.length < 2) return false
    return pairs.every((other, j) => {
      if (i === j) return true
      if (!other) return false
      if (pair[0] === pair[1] && other[0] === other[1] && pair[0] === other[0]) return true
      return tone === 'negative' ? pair[1] < other[0] : pair[0] > other[1]
    })
  })
  return { equal, delta, best }
}

/** Получает оценку выбранной позиции без записи в исходный профиль. */
export const positionInfo = (
  item: Profile,
  position: PlayingPosition,
  mode: AttributeVisibilityMode,
) => {
  const result = getPositionAssessment(item.profile, position, item.state)
  const keys = [...POSITION_ENTRIES[position]].sort((a, b) => b.weight - a.weight).slice(0, 8)
  return {
    position,
    availability:
      mode === 'EXACT' ||
      item.primary === position ||
      item.profile.secondaryPositions?.includes(position)
        ? result.availability
        : undefined,
    familiarity: mode === 'EXACT' ? result.familiarity : undefined,
    estimate: ratingPreview(result.currentRange, mode),
    keys: keys.map(entry => entry.id),
  }
}
