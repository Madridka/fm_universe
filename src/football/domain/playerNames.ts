import type { PlayerIdentity } from '@/football/domain/identity'

/** Выбирает заданное игровое имя, сохраняя составную фамилию и отдельное имя для комментария. */
export const playerNames = (player: PlayerIdentity) => {
  const full = player.fullName.trim() || [player.firstName, player.lastName].join(' ').trim()
  const display = player.displayName.trim() || player.preferredName?.trim() || full
  const short =
    player.shortName?.trim() ||
    player.preferredName?.trim() ||
    (display.includes(player.lastName) && player.lastName.trim()) ||
    display
  return { full, display, short, commentary: player.commentaryName?.trim() || short }
}
