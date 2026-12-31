import type { ClubIdentity, ClubSnapshot, PlayerIdentity, PlayerSnapshot } from '@/football/domain'

type Folder = 'players' | 'clubs' | 'competitions' | 'countries' | 'stadiums'
export type FootballAssets = Readonly<Record<string, `${Folder}/${string}`>>

// Только доступные локально изображения из public/assets/football.
export const footballAssets: FootballAssets = {}

/** Находит локальный ресурс футбольной базы. */
export const resolveFootballAsset = (
  folder: Folder,
  id: string | undefined,
  assets = footballAssets,
) => {
  if (!id || !Object.hasOwn(assets, id)) return
  const path = assets[id]
  if (!path.startsWith(`${folder}/`) || !/^(?:[\w-]+\/)+[\w-]+\.(?:webp|png|jpe?g)$/i.test(path))
    return
  return `assets/football/${path}`
}

/** Определяет фотографию игрока с учётом среза. */
export const resolvePlayerPhoto = (
  player: Pick<PlayerIdentity, 'displayName' | 'photoAssetId'>,
  snapshot?: Pick<PlayerSnapshot, 'photoAssetId'>,
  assets = footballAssets,
) => {
  const words = player.displayName.trim().normalize('NFC').split(/\s+/u)
  const initials = words.length > 1 ? [words[0], words[words.length - 1]] : words
  return {
    path: resolveFootballAsset('players', snapshot?.photoAssetId, assets) ??
      resolveFootballAsset('players', player.photoAssetId, assets),
    fallback:
      initials
        .map(word => Array.from(word)[0])
        .join('')
        .toUpperCase() || '?',
  }
}

/** Выбирает эмблему клуба на дату. */
export const resolveClubCrest = (
  club: Pick<ClubIdentity, 'abbreviation' | 'crestAssetId'>,
  snapshot?: Pick<ClubSnapshot, 'crestAssetId'>,
  assets = footballAssets,
) => {
  return {
    path: resolveFootballAsset('clubs', snapshot?.crestAssetId ?? club.crestAssetId, assets),
    fallback: club.abbreviation,
  }
}
