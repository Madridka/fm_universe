import type { GameWorld, SeasonId, WorldClubId, WorldId, WorldPlayerId } from '../domain'
import { checkDate } from '../domain'

// Техническая уникальность не участвует в выборе игроков или их исходных параметров.
let sequence = 0
export function newWorldId(): WorldId {
  return `world-${Date.now().toString(36)}-${(++sequence).toString(36)}-${Math.random().toString(36).slice(2)}`
}

export function moveWorldPlayer(world: GameWorld, playerId: WorldPlayerId, clubId: WorldClubId) {
  const player = world.players.find((p) => p.id === playerId)
  if (!player || !world.clubs.some((c) => c.id === clubId))
    throw new Error('Игрок или клуб отсутствует в этом мире.')
  if (player.clubId === clubId) return
  player.clubId = clubId
  // Номер в новом клубе пока неизвестен.
  delete player.shirtNumber
}

// Здесь намеренно нет ни репозитория, ни загрузчика исторических составов.
export function advanceWorldDate(
  world: GameWorld,
  date: string,
  seasonId: SeasonId = world.currentSeasonId,
) {
  checkDate(date)
  if (date < world.currentDate) throw new Error('Нельзя перевести игровой мир в прошлое.')
  if (!/^season-[\w-]+$/.test(seasonId)) throw new Error('Неверный идентификатор сезона.')
  world.currentDate = date
  world.currentSeasonId = seasonId
}
