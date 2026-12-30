import {
  competitionTypes,
  containsDate,
  isCalendarDate,
  positions,
  startPointTypes,
  type FootballData,
  type PlayerId,
  type SeasonId,
  type SourceMetadata,
} from '../domain'
import { groupBy } from './indexes'

export interface ValidationIssue {
  severity: 'ERROR' | 'WARNING' | 'INFO'
  entity: string
  id: string
  field: string
  message: string
}

type Row = { id: string; sourceMetadata?: SourceMetadata }
type Table = {
  [K in keyof FootballData]: FootballData[K] extends readonly Row[] ? K : never
}[keyof FootballData]

const required: Record<Table, string[]> = {
  countries: ['name', 'continent'],
  clubs: ['name', 'abbreviation', 'countryId'],
  players: ['firstName', 'lastName', 'displayName', 'fullName', 'nationalities'],
  competitions: ['name', 'type'],
  seasons: ['displayName', 'startDate', 'endDate', 'calendarType', 'availableDataSnapshots'],
  competitionSeasons: ['competitionId', 'seasonId'],
  startPoints: ['seasonId', 'type', 'date', 'description', 'coverage', 'sourceMetadata'],
  playerSnapshots: ['seasonId', 'playerId', 'effectiveFrom', 'positions'],
  clubSnapshots: ['seasonId', 'clubId', 'effectiveFrom', 'competitionIds'],
  registrations: ['seasonId', 'playerId', 'validFrom', 'membershipType'],
}
const tables = Object.keys(required) as Table[]
const arrays = new Set(['nationalities', 'availableDataSnapshots', 'positions', 'competitionIds'])
const text = (x: unknown) => typeof x === 'string' && x.trim().length > 0

interface Interval {
  row: Row
  start: string
  end: string
}

export function validateDatabase(data: FootballData): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const ids = new Map<Table, Set<string>>()
  const owner = new Map<Row, string>()
  function report(
    row: Row,
    field: string,
    message: string,
    severity: ValidationIssue['severity'] = 'ERROR',
  ) {
    issues.push({
      severity,
      entity: owner.get(row) ?? 'database',
      id: row.id || '—',
      field,
      message,
    })
  }
  function ref(row: Row, field: string, table: Table, id?: string) {
    if (id !== undefined && !ids.get(table)?.has(id))
      report(row, field, `Нет записи «${id}» в ${table}.`)
  }
  function date(row: Row, field: string, value?: string) {
    if (value !== undefined && !isCalendarDate(value))
      report(row, field, 'Ожидается существующая дата ГГГГ-ММ-ДД.')
  }
  function checkSource(row: Row) {
    const source = row.sourceMetadata
    if (!source) return
    if (
      !text(source.sourceName) ||
      !['VERIFIED', 'PARTIAL', 'UNVERIFIED', 'TEST_FIXTURE'].includes(source.verificationStatus)
    ) {
      report(row, 'sourceMetadata', 'Проверьте название источника и статус проверки.')
    }
    date(row, 'sourceMetadata.effectiveDate', source.effectiveDate)
    date(row, 'sourceMetadata.retrievedAt', source.retrievedAt)
  }
  const root = { id: data.contentVersion, sourceMetadata: data.sourceMetadata }
  if (data.schemaVersion !== 1 || !text(data.contentVersion))
    report(root, 'schemaVersion', 'Неизвестная схема или отсутствует версия содержимого.')
  if (!data.sourceMetadata) report(root, 'sourceMetadata', 'Нет данных об источнике.')
  checkSource(root)
  const allIds = new Set<string>()
  for (const table of tables) {
    const seen = new Set<string>()
    ids.set(table, seen)
    if (!Array.isArray(data[table])) {
      report(root, table, 'Отсутствует таблица данных.')
      continue
    }
    for (const row of data[table]) {
      if (!row || typeof row !== 'object') {
        report(root, table, 'Вместо записи получено пустое или некорректное значение.')
        continue
      }
      owner.set(row, table)
      if (!text(row.id)) report(row, 'id', 'Нет идентификатора.')
      else if (allIds.has(row.id)) report(row, 'id', 'Повторяющийся идентификатор.')
      seen.add(row.id)
      allIds.add(row.id)
      for (const field of required[table]) {
        const value: unknown = Reflect.get(row, field)
        const valid = arrays.has(field)
          ? Array.isArray(value)
          : field === 'sourceMetadata'
            ? !!value
            : text(value)
        if (!valid) report(row, field, 'Нет обязательного значения или неверный тип.')
      }
      checkSource(row)
    }
  }
  // Нельзя безопасно обходить ссылки, если отсутствуют целые таблицы или записи.
  if (
    tables.some((t) => !Array.isArray(data[t]) || data[t].some((r) => !r || typeof r !== 'object'))
  )
    return issues
  const seasons = new Map(data.seasons.map((s) => [s.id, s]))
  const players = new Map(data.players.map((p) => [p.id, p]))
  const points = new Map(data.startPoints.map((p) => [p.id, p]))
  const seasonsByCompetition = groupBy(
    data.competitionSeasons,
    (s) => `${s.competitionId}/${s.seasonId}`,
  )
  for (const p of data.players) {
    date(p, 'birthDate', p.birthDate)
    ref(p, 'birthCountryId', 'countries', p.birthCountryId)
    ref(p, 'internationalAssociationId', 'countries', p.internationalAssociationId)
    if (Array.isArray(p.nationalities))
      for (const id of p.nationalities) ref(p, 'nationalities', 'countries', id)
    if (!p.photoAssetId) report(p, 'photoAssetId', 'Вместо фотографии будут инициалы.', 'INFO')
    if (!p.birthDate) report(p, 'birthDate', 'Неизвестна дата рождения.', 'WARNING')
  }
  for (const c of data.clubs) {
    ref(c, 'countryId', 'countries', c.countryId)
    ref(c, 'associationId', 'countries', c.associationId)
    if (!c.crestAssetId) report(c, 'crestAssetId', 'Вместо эмблемы будет аббревиатура.', 'INFO')
  }
  for (const c of data.competitions) {
    ref(c, 'countryId', 'countries', c.countryId)
    if (!competitionTypes.includes(c.type)) report(c, 'type', 'Неизвестный тип соревнования.')
  }
  for (const s of data.seasons) {
    if (!['CROSS_YEAR', 'CALENDAR_YEAR'].includes(s.calendarType))
      report(s, 'calendarType', 'Неизвестный тип календаря.')
    date(s, 'startDate', s.startDate)
    date(s, 'endDate', s.endDate)
    if (s.startDate >= s.endDate) report(s, 'endDate', 'Конец сезона должен быть позже начала.')
    if (Array.isArray(s.availableDataSnapshots)) {
      for (const id of s.availableDataSnapshots) {
        ref(s, 'availableDataSnapshots', 'startPoints', id)
        if (points.has(id) && points.get(id)?.seasonId !== s.id)
          report(s, 'availableDataSnapshots', `Срез «${id}» относится к другому сезону.`)
      }
    }
  }
  for (const item of data.competitionSeasons) {
    ref(item, 'seasonId', 'seasons', item.seasonId)
    ref(item, 'competitionId', 'competitions', item.competitionId)
    date(item, 'startDate', item.startDate)
    date(item, 'endDate', item.endDate)
    if (item.startDate && item.endDate && item.startDate >= item.endDate)
      report(item, 'endDate', 'Пустой или обратный период соревнования.')
    if ((seasonsByCompetition.get(`${item.competitionId}/${item.seasonId}`)?.length ?? 0) > 1)
      report(item, 'seasonId', 'Уже есть правила этого соревнования для сезона.')
  }
  for (const point of data.startPoints) {
    if (!startPointTypes.includes(point.type)) report(point, 'type', 'Неизвестный тип среза.')
    ref(point, 'seasonId', 'seasons', point.seasonId)
    date(point, 'date', point.date)
    const season = seasons.get(point.seasonId)
    if (
      season &&
      Array.isArray(season.availableDataSnapshots) &&
      !season.availableDataSnapshots.includes(point.id)
    )
      report(point, 'seasonId', 'Срез не указан в сезоне.')
    if (
      season &&
      !containsDate(point.date, season.startDate, season.endDate) &&
      !['PREVIOUS_SEASON_END', 'PRE_SEASON'].includes(point.type)
    )
      report(point, 'date', 'Срез вне сезона.')
    if (point.sourceMetadata?.verificationStatus === 'PARTIAL')
      report(point, 'coverage', point.coverage, 'INFO')
  }

  function interval(
    row: Row & { seasonId: SeasonId },
    start: string,
    end?: string,
    registration = false,
  ) {
    const [from, to] = registration ? ['validFrom', 'validTo'] : ['effectiveFrom', 'effectiveTo']
    ref(row, 'seasonId', 'seasons', row.seasonId)
    date(row, from, start)
    date(row, to, end)
    const season = seasons.get(row.seasonId)
    if (!season || !isCalendarDate(start)) return
    const until = end ?? season.endDate
    if (!isCalendarDate(until)) return
    if (start >= until) report(row, to, 'Пустой или обратный интервал.')
    if (start < season.startDate || until > season.endDate)
      report(row, from, 'Интервал выходит за границы сезона.')
    return { row, start, end: until }
  }
  const groups = new Map<string, Interval[]>()
  function track(key: string, span: Interval) {
    const list = groups.get(key)
    if (list) list.push(span)
    else groups.set(key, [span])
  }
  function checkCompetitions(
    row: Row & { seasonId: SeasonId; competitionIds?: readonly string[] },
  ) {
    if (!Array.isArray(row.competitionIds)) return
    for (const id of row.competitionIds) {
      ref(row, 'competitionIds', 'competitions', id)
      if (!seasonsByCompetition.has(`${id}/${row.seasonId}`))
        report(row, 'competitionIds', `Нет сезона соревнования «${id}».`)
    }
  }
  function checkBirth(row: Row & { playerId: PlayerId }, start: string, field: string) {
    ref(row, 'playerId', 'players', row.playerId)
    const birth = players.get(row.playerId)?.birthDate
    if (birth && birth > start) report(row, field, 'Дата раньше рождения игрока.')
  }
  for (const p of data.playerSnapshots) {
    checkBirth(p, p.effectiveFrom, 'effectiveFrom')
    for (const field of ['heightCm', 'weightKg'] as const) {
      const value = p[field]
      if (value !== undefined && (!Number.isFinite(value) || value <= 0))
        report(p, field, 'Ожидается положительное число.')
    }
    if (
      Array.isArray(p.positions) &&
      (p.positions.some((pos) => !positions.includes(pos)) ||
        (p.primaryPosition && !p.positions.includes(p.primaryPosition)))
    )
      report(p, 'positions', 'Проверьте список позиций и основную позицию.')
    const span = interval(p, p.effectiveFrom, p.effectiveTo)
    if (span) track(p.playerId, span)
  }
  for (const c of data.clubSnapshots) {
    ref(c, 'clubId', 'clubs', c.clubId)
    checkCompetitions(c)
    const span = interval(c, c.effectiveFrom, c.effectiveTo)
    if (span) track(c.clubId, span)
  }
  const registrations: Interval[] = []
  for (const r of data.registrations) {
    checkBirth(r, r.validFrom, 'validFrom')
    ref(r, 'clubId', 'clubs', r.clubId)
    ref(r, 'contractClubId', 'clubs', r.contractClubId)
    checkCompetitions(r)
    if (!['LOAN', 'PERMANENT', 'FREE_AGENT', 'RETIRED', 'REGISTERED'].includes(r.membershipType))
      report(r, 'membershipType', 'Неизвестный тип регистрации.')
    if (r.squadType !== undefined && !['FIRST_TEAM', 'YOUTH'].includes(r.squadType))
      report(r, 'squadType', 'Неизвестный тип команды.')
    const unattached = ['FREE_AGENT', 'RETIRED'].includes(r.membershipType)
    if (unattached === !!r.clubId || (unattached && !!r.contractClubId))
      report(r, 'clubId', 'Клуб не согласован с типом регистрации.')
    if (r.membershipType === 'LOAN' && r.clubId && r.clubId === r.contractClubId)
      report(r, 'contractClubId', 'Аренда в собственный клуб.')
    const number = r.shirtNumber
    if (
      number !== undefined &&
      (!Number.isInteger(number) || number < 1 || number > 99 || unattached)
    )
      report(r, 'shirtNumber', 'Номер от 1 до 99 допустим только в клубе.')
    const span = interval(r, r.validFrom, r.validTo, true)
    if (!span) continue
    registrations.push(span)
    track('registration/' + r.playerId, span)
    if (r.clubId && number !== undefined)
      track(`shirt/${r.clubId}/${r.squadType ?? 'FIRST_TEAM'}/${number}`, span)
  }
  for (const [group, list] of groups) {
    list.sort((a, b) => a.start.localeCompare(b.start))
    let previous: Interval | undefined
    for (const current of list) {
      if (previous && previous.end > current.start) {
        const field = group.startsWith('shirt/')
          ? 'shirtNumber'
          : group.startsWith('registration/')
            ? 'validFrom'
            : 'effectiveFrom'
        report(current.row, field, `Пересечение с «${previous.row.id}».`)
      }
      if (!previous || current.end > previous.end) previous = current
    }
  }
  function covered(id: string, span: Interval) {
    let cursor = span.start
    for (const state of groups.get(id) ?? []) {
      if (state.start > cursor) return false
      if (state.end > cursor) cursor = state.end
      if (cursor >= span.end) return true
    }
    return false
  }
  for (const span of registrations) {
    const r = span.row as FootballData['registrations'][number]
    if (!covered(r.playerId, span))
      report(r, 'playerId', 'Нет состояния игрока на весь период регистрации.')
    if (r.clubId && !covered(r.clubId, span))
      report(r, 'clubId', 'Нет состояния клуба на весь период регистрации.')
  }
  for (const point of data.startPoints) {
    if (!registrations.some((s) => containsDate(point.date, s.start, s.end)))
      report(point, 'date', 'В срезе отсутствуют регистрации.', 'WARNING')
  }
  return issues
}
