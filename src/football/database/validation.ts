import { groupBy } from '@/football/database/indexes'
import {
  competitionTypes,
  containsDate,
  isCalendarDate,
  positions,
  startPointTypes,
} from '@/football/domain'
import { isPlayerAttributeEstimates, isPlayerAttributeProfile } from '@/football/domain/attributes'
import {
  getPositionGroup,
  normalizePosition,
  RATED_POSITIONS,
} from '@/football/domain/ratings/positions'

import type { FootballData, PlayerId, SeasonId, SourceMetadata } from '@/football/domain'

/** Описание проблемы для интерфейса и автономного валидатора базы. */
export interface ValidationIssue {
  code?: string
  params?: Record<string, string>
  severity: 'ERROR' | 'WARNING' | 'INFO'
  entity: string
  id: string
  field: string
  message: string
}

/** Оставляет диагностический текст для CLI и передаёт интерфейсу код с параметрами. */
const diagnostic = (code: string, message: string, params: Record<string, string>) => ({
  code,
  message,
  params,
})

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
/** Отличает непустую строку от пропуска или пробельного значения. */
const text = (x: unknown) => typeof x === 'string' && x.trim().length > 0

interface Interval {
  row: Row
  start: string
  end: string
}

/** Проверяет целостность справочников и временных связей. */
export const validateDatabase = (data: FootballData): ValidationIssue[] => {
  const issues: ValidationIssue[] = []
  const ids = new Map<Table, Set<string>>()
  const owner = new Map<Row, string>()
  /** Регистрирует проблему у исходной записи с указанием поля и уровня. */
  const report = (
    row: Row,
    field: string,
    message: string | ReturnType<typeof diagnostic>,
    severity: ValidationIssue['severity'] = 'ERROR',
  ) => {
    issues.push({
      severity,
      entity: owner.get(row) ?? 'database',
      id: row.id || '—',
      field,
      ...(typeof message === 'string' ? { message } : message),
    })
  }
  /** Определяет ссылку на сущность. */
  const ref = (row: Row, field: string, table: Table, id?: string) => {
    if (id !== undefined && !ids.get(table)?.has(id))
      report(
        row,
        field,
        diagnostic('missingReference', `Нет записи «${id}» в ${table}.`, { id, table }),
      )
  }
  /** Регистрирует ошибку формата перед сравнением календарных дат. */
  const date = (row: Row, field: string, value?: string) => {
    if (value !== undefined && !isCalendarDate(value))
      report(row, field, diagnostic('invalidDate', 'Ожидается существующая дата ГГГГ-ММ-ДД.', {}))
  }
  /** Проверяет происхождение записи. */
  const checkSource = (row: Row) => {
    const source = row.sourceMetadata
    if (!source) return
    if (
      !text(source.sourceName) ||
      !['VERIFIED', 'PARTIAL', 'UNVERIFIED', 'TEST_FIXTURE'].includes(source.verificationStatus)
    ) {
      report(
        row,
        'sourceMetadata',
        diagnostic('invalidSource', 'Проверьте название источника и статус проверки.', {}),
      )
    }
    date(row, 'sourceMetadata.effectiveDate', source.effectiveDate)
    date(row, 'sourceMetadata.retrievedAt', source.retrievedAt)
  }
  const root = { id: data.contentVersion, sourceMetadata: data.sourceMetadata }
  if (data.schemaVersion !== 1 || !text(data.contentVersion))
    report(
      root,
      'schemaVersion',
      diagnostic('invalidVersion', 'Неизвестная схема или отсутствует версия содержимого.', {}),
    )
  if (!data.sourceMetadata)
    report(root, 'sourceMetadata', diagnostic('missingSource', 'Нет данных об источнике.', {}))
  checkSource(root)
  const allIds = new Set<string>()
  for (const table of tables) {
    const seen = new Set<string>()
    ids.set(table, seen)
    if (!Array.isArray(data[table])) {
      report(root, table, diagnostic('missingTable', 'Отсутствует таблица данных.', {}))
      continue
    }
    for (const row of data[table]) {
      if (!row || typeof row !== 'object') {
        report(
          root,
          table,
          diagnostic(
            'invalidRecord',
            'Вместо записи получено пустое или некорректное значение.',
            {},
          ),
        )
        continue
      }
      owner.set(row, table)
      if (!text(row.id)) report(row, 'id', diagnostic('missingId', 'Нет идентификатора.', {}))
      else if (allIds.has(row.id))
        report(row, 'id', diagnostic('duplicateId', 'Повторяющийся идентификатор.', {}))
      seen.add(row.id)
      allIds.add(row.id)
      for (const field of required[table]) {
        const value: unknown = Reflect.get(row, field)
        const valid = arrays.has(field)
          ? Array.isArray(value)
          : field === 'sourceMetadata'
            ? !!value
            : text(value)
        if (!valid)
          report(
            row,
            field,
            diagnostic('invalidField', 'Нет обязательного значения или неверный тип.', {}),
          )
      }
      checkSource(row)
    }
  }
  // Нельзя безопасно обходить ссылки, если отсутствуют целые таблицы или записи.
  if (tables.some(t => !Array.isArray(data[t]) || data[t].some(r => !r || typeof r !== 'object')))
    return issues
  const seasons = new Map(data.seasons.map(s => [s.id, s]))
  const players = new Map(data.players.map(p => [p.id, p]))
  const points = new Map(data.startPoints.map(p => [p.id, p]))
  const seasonsByCompetition = groupBy(
    data.competitionSeasons,
    s => `${s.competitionId}/${s.seasonId}`,
  )
  for (const p of data.players) {
    date(p, 'birthDate', p.birthDate)
    ref(p, 'birthCountryId', 'countries', p.birthCountryId)
    ref(p, 'internationalAssociationId', 'countries', p.internationalAssociationId)
    if (Array.isArray(p.nationalities))
      for (const id of p.nationalities) ref(p, 'nationalities', 'countries', id)
    if (!p.photoAssetId)
      report(
        p,
        'photoAssetId',
        diagnostic('photoFallback', 'Вместо фотографии будут инициалы.', {}),
        'INFO',
      )
    if (!p.birthDate)
      report(p, 'birthDate', diagnostic('unknownBirth', 'Неизвестна дата рождения.', {}), 'WARNING')
  }
  for (const c of data.clubs) {
    ref(c, 'countryId', 'countries', c.countryId)
    ref(c, 'associationId', 'countries', c.associationId)
    if (!c.crestAssetId)
      report(
        c,
        'crestAssetId',
        diagnostic('crestFallback', 'Вместо эмблемы будет аббревиатура.', {}),
        'INFO',
      )
  }
  for (const c of data.competitions) {
    ref(c, 'countryId', 'countries', c.countryId)
    if (!competitionTypes.includes(c.type))
      report(c, 'type', diagnostic('competitionType', 'Неизвестный тип соревнования.', {}))
  }
  for (const s of data.seasons) {
    if (!['CROSS_YEAR', 'CALENDAR_YEAR'].includes(s.calendarType))
      report(s, 'calendarType', diagnostic('calendarType', 'Неизвестный тип календаря.', {}))
    date(s, 'startDate', s.startDate)
    date(s, 'endDate', s.endDate)
    if (s.startDate >= s.endDate)
      report(s, 'endDate', diagnostic('seasonEnd', 'Конец сезона должен быть позже начала.', {}))
    if (Array.isArray(s.availableDataSnapshots)) {
      for (const id of s.availableDataSnapshots) {
        ref(s, 'availableDataSnapshots', 'startPoints', id)
        if (points.has(id) && points.get(id)?.seasonId !== s.id)
          report(
            s,
            'availableDataSnapshots',
            diagnostic('wrongSeason', `Срез «${id}» относится к другому сезону.`, { id }),
          )
      }
    }
  }
  for (const item of data.competitionSeasons) {
    ref(item, 'seasonId', 'seasons', item.seasonId)
    ref(item, 'competitionId', 'competitions', item.competitionId)
    date(item, 'startDate', item.startDate)
    date(item, 'endDate', item.endDate)
    if (item.startDate && item.endDate && item.startDate >= item.endDate)
      report(
        item,
        'endDate',
        diagnostic('competitionPeriod', 'Пустой или обратный период соревнования.', {}),
      )
    if ((seasonsByCompetition.get(`${item.competitionId}/${item.seasonId}`)?.length ?? 0) > 1)
      report(
        item,
        'seasonId',
        diagnostic('duplicateRules', 'Уже есть правила этого соревнования для сезона.', {}),
      )
  }
  for (const point of data.startPoints) {
    if (!startPointTypes.includes(point.type))
      report(point, 'type', diagnostic('snapshotType', 'Неизвестный тип среза.', {}))
    ref(point, 'seasonId', 'seasons', point.seasonId)
    date(point, 'date', point.date)
    const season = seasons.get(point.seasonId)
    if (
      season &&
      Array.isArray(season.availableDataSnapshots) &&
      !season.availableDataSnapshots.includes(point.id)
    )
      report(point, 'seasonId', diagnostic('missingSnapshot', 'Срез не указан в сезоне.', {}))
    if (
      season &&
      !containsDate(point.date, season.startDate, season.endDate) &&
      !['PREVIOUS_SEASON_END', 'PRE_SEASON'].includes(point.type)
    )
      report(point, 'date', diagnostic('outsideSeason', 'Срез вне сезона.', {}))
    if (point.sourceMetadata?.verificationStatus === 'PARTIAL')
      report(point, 'coverage', point.coverage, 'INFO')
  }

  /** Определяет временной интервал. */
  const interval = (
    row: Row & { seasonId: SeasonId },
    start: string,
    end?: string,
    registration = false,
  ) => {
    const [from, to] = registration ? ['validFrom', 'validTo'] : ['effectiveFrom', 'effectiveTo']
    ref(row, 'seasonId', 'seasons', row.seasonId)
    date(row, from, start)
    date(row, to, end)
    const season = seasons.get(row.seasonId)
    if (!season || !isCalendarDate(start)) return
    const until = end ?? season.endDate
    if (!isCalendarDate(until)) return
    if (start >= until)
      report(row, to, diagnostic('invalidInterval', 'Пустой или обратный интервал.', {}))
    if (start < season.startDate || until > season.endDate)
      report(row, from, diagnostic('outsideInterval', 'Интервал выходит за границы сезона.', {}))
    return { row, start, end: until }
  }
  const groups = new Map<string, Interval[]>()
  /** Группирует интервалы одной сущности для поиска пересечений. */
  const track = (key: string, span: Interval) => {
    const list = groups.get(key)
    if (list) list.push(span)
    else groups.set(key, [span])
  }
  /** Проверяет ссылки на соревнования. */
  const checkCompetitions = (
    row: Row & { seasonId: SeasonId; competitionIds?: readonly string[] },
  ) => {
    if (!Array.isArray(row.competitionIds)) return
    for (const id of row.competitionIds) {
      ref(row, 'competitionIds', 'competitions', id)
      if (!seasonsByCompetition.has(`${id}/${row.seasonId}`))
        report(
          row,
          'competitionIds',
          diagnostic('missingCompetition', `Нет сезона соревнования «${id}».`, { id }),
        )
    }
  }
  /** Проверяет дату рождения. */
  const checkBirth = (row: Row & { playerId: PlayerId }, start: string, field: string) => {
    ref(row, 'playerId', 'players', row.playerId)
    const birth = players.get(row.playerId)?.birthDate
    if (birth && birth > start)
      report(row, field, diagnostic('beforeBirth', 'Дата раньше рождения игрока.', {}))
  }
  for (const p of data.playerSnapshots) {
    checkBirth(p, p.effectiveFrom, 'effectiveFrom')
    for (const field of ['heightCm', 'weightKg', 'measuredTopSpeedKmh'] as const) {
      const value = p[field]
      if (value !== undefined && (!Number.isFinite(value) || value <= 0))
        report(p, field, diagnostic('positive', 'Ожидается положительное число.', {}))
    }
    if (
      p.attributeEstimates !== undefined &&
      (!isPlayerAttributeEstimates(p.attributeEstimates) ||
        (p.attributeEstimates.baseProfile !== undefined &&
          p.attributeEstimates.baseProfile.playerId !== p.playerId))
    )
      report(
        p,
        'attributeEstimates',
        diagnostic('invalidAttributes', 'Некорректный профиль характеристик игрока.', {}),
      )
    if (p.attributeProfile !== undefined && !isPlayerAttributeProfile(p.attributeProfile))
      report(
        p,
        'attributeProfile',
        diagnostic('invalidAttributes', 'Некорректный профиль характеристик игрока.', {}),
      )
    const specific = normalizePosition(p.primaryPosition)
    const fromProfile = normalizePosition(p.attributeProfile?.primaryPosition)
    const main = specific ?? fromProfile
    if (
      Array.isArray(p.positions) &&
      (p.positions.some(pos => !positions.includes(pos)) ||
        new Set(p.positions).size !== p.positions.length ||
        (p.primaryPosition !== undefined && !p.positions.includes(p.primaryPosition)) ||
        (specific && fromProfile && specific !== fromProfile) ||
        (p.positionGroup !== undefined &&
          (!RATED_POSITIONS.some(pos => getPositionGroup(pos) === p.positionGroup) ||
            (main && getPositionGroup(main) !== p.positionGroup))))
    )
      report(
        p,
        'positions',
        diagnostic('positions', 'Проверьте список позиций и основную позицию.', {}),
      )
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
      report(r, 'membershipType', diagnostic('membership', 'Неизвестный тип регистрации.', {}))
    if (r.squadType !== undefined && !['FIRST_TEAM', 'YOUTH'].includes(r.squadType))
      report(r, 'squadType', diagnostic('squad', 'Неизвестный тип команды.', {}))
    const unattached = ['FREE_AGENT', 'RETIRED'].includes(r.membershipType)
    if (unattached === !!r.clubId || (unattached && !!r.contractClubId))
      report(r, 'clubId', diagnostic('club', 'Клуб не согласован с типом регистрации.', {}))
    if (r.membershipType === 'LOAN' && r.clubId && r.clubId === r.contractClubId)
      report(r, 'contractClubId', diagnostic('loan', 'Аренда в собственный клуб.', {}))
    const number = r.shirtNumber
    if (
      number !== undefined &&
      (!Number.isInteger(number) || number < 1 || number > 99 || unattached)
    )
      report(
        r,
        'shirtNumber',
        diagnostic('number', 'Номер от 1 до 99 допустим только в клубе.', {}),
      )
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
        report(
          current.row,
          field,
          diagnostic('overlap', `Пересечение с «${previous.row.id}».`, { id: previous.row.id }),
        )
      }
      if (!previous || current.end > previous.end) previous = current
    }
  }
  /** Проверяет непрерывное покрытие регистрации историческими состояниями. */
  const covered = (id: string, span: Interval) => {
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
      report(
        r,
        'playerId',
        diagnostic('playerPeriod', 'Нет состояния игрока на весь период регистрации.', {}),
      )
    if (r.clubId && !covered(r.clubId, span))
      report(
        r,
        'clubId',
        diagnostic('clubPeriod', 'Нет состояния клуба на весь период регистрации.', {}),
      )
  }
  for (const point of data.startPoints) {
    if (!registrations.some(s => containsDate(point.date, s.start, s.end)))
      report(
        point,
        'date',
        diagnostic('emptySnapshot', 'В срезе отсутствуют регистрации.', {}),
        'WARNING',
      )
  }
  return issues
}
