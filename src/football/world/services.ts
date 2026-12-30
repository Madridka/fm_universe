import { checkDate } from '@/football/domain'
import { FootballError } from '@/football/domain/errors'

import type { GameWorld, SeasonId, WorldClubId, WorldId, WorldPlayerId } from '@/football/domain'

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
