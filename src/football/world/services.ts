import { checkDate } from '@/football/domain'
import {
  isPercentage,
  isPlayerAttributeProfile,
  isPlayerCurrentState,
} from '@/football/domain/attributes'
import { FootballError } from '@/football/domain/errors'
import { withProfilePositions } from '@/football/domain/generation'

import type { GameWorld, SeasonId, WorldClubId, WorldId, WorldPlayerId } from '@/football/domain'
import type { PlayerAttributeProfile, PlayerCurrentState } from '@/football/domain/attributes'

// Техническая уникальность не участвует в выборе игроков или их исходных параметров.
let sequence = 0
/** Создаёт независимый идентификатор мира. */
export const newWorldId = (): WorldId => {
  return `world-${Date.now().toString(36)}-${(++sequence).toString(36)}-${Math.random().toString(36).slice(2)}`
}

/** Меняет клуб игрока только в открытом мире. */
export const moveWorldPlayer = (world: GameWorld, playerId: WorldPlayerId, clubId: WorldClubId) => {
  const player = world.players.find(p => p.id === playerId)
  if (!player || !world.clubs.some(c => c.id === clubId))
    throw new FootballError('unknownMember', 'Игрок или клуб отсутствует в этом мире.', {})
  if (player.clubId === clubId) return
  player.clubId = clubId
  // Номер в новом клубе пока неизвестен.
  delete player.shirtNumber
}

/** Применяет проверенную копию профиля и текущего состояния только к выбранному экземпляру. */
export const replaceWorldPlayerProfile = (
  world: GameWorld,
  playerId: WorldPlayerId,
  profile: PlayerAttributeProfile,
  state: PlayerCurrentState,
) => {
  const player = world.players.find(p => p.id === playerId)
  if (!player)
    throw new FootballError('unknownMember', 'Игрок или клуб отсутствует в этом мире.', {})
  if (!isPlayerAttributeProfile(profile) || !isPlayerCurrentState(state))
    throw new FootballError('invalidAttributes', 'Некорректный профиль характеристик игрока.', {})
  const next = withProfilePositions(profile, {
    id: player.playerSnapshotId,
    positions: [player.primaryPosition],
    primaryPosition: player.primaryPosition,
    attributeProfile: player.attributeProfile,
  })
  player.attributeProfile = next
  player.primaryPosition = next.primaryPosition
  player.currentState = { ...state }
}

/** Возвращает сыгранность в процентах. Неизвестная пара не имеет оценки. */
export const getPlayerChemistry = (world: GameWorld, a: WorldPlayerId, b: WorldPlayerId) => {
  const [firstId, secondId] = a < b ? [a, b] : [b, a]
  return world.chemistry.find(link => link.firstId === firstId && link.secondId === secondId)?.value
}

/** Добавляет или обновляет единственную запись для неупорядоченной пары в данном мире. */
export const setPlayerChemistry = (
  world: GameWorld,
  a: WorldPlayerId,
  b: WorldPlayerId,
  value: number,
) => {
  if (!world.players.some(p => p.id === a) || !world.players.some(p => p.id === b))
    throw new FootballError('unknownMember', 'Игрок или клуб отсутствует в этом мире.', {})
  if (a === b || !isPercentage(value))
    throw new FootballError('invalidChemistry', 'Проверьте пару игроков и значение сыгранности.', {})
  const [firstId, secondId] = a < b ? [a, b] : [b, a]
  const link = world.chemistry.find(row => row.firstId === firstId && row.secondId === secondId)
  if (link) link.value = value
  else world.chemistry.push({ firstId, secondId, value })
}

// Здесь намеренно нет ни репозитория, ни загрузчика исторических составов.
/** Переводит мир на допустимую дату без отката истории. */
export const advanceWorldDate = (
  world: GameWorld,
  date: string,
  seasonId: SeasonId = world.currentSeasonId,
) => {
  checkDate(date)
  if (date < world.currentDate)
    throw new FootballError('pastDate', 'Нельзя перевести игровой мир в прошлое.', {})
  if (!/^season-[\w-]+$/.test(seasonId))
    throw new FootballError('invalidSeason', 'Неверный идентификатор сезона.', {})
  world.currentDate = date
  world.currentSeasonId = seasonId
}
