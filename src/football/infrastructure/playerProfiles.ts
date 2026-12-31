import { isPlayerAttributeProfile, isPlayerCurrentState } from '@/football/domain/attributes'
import { runStorageTransaction } from '@/football/infrastructure/persistence/indexedDb'

import type { PlayerSnapshotId } from '@/football/domain'
import type { PlayerAttributeProfile, PlayerCurrentState } from '@/football/domain/attributes'

/** Переносимый документ редактора не содержит ссылок на клуб, личность или игровой мир. */
export interface PlayerProfileDocument {
  profile: PlayerAttributeProfile
  currentState: PlayerCurrentState
}

/** Отклоняет подмену версии, неполные профили и неизвестные поля до записи в хранилище. */
const checkedDocument = (input: unknown): PlayerProfileDocument => {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).length !== 2 ||
    !('profile' in input) ||
    !('currentState' in input) ||
    !isPlayerAttributeProfile(input.profile) ||
    !isPlayerCurrentState(input.currentState)
  )
    throw new TypeError('invalidProfile')
  return { profile: input.profile, currentState: input.currentState }
}

/** Читает документы обеих версий. Недостающие позиции дополняются при выборе среза. */
export const readProfile = (json: string) => {
  const input: unknown = JSON.parse(json)
  return checkedDocument(input)
}

/** Сохраняет дробную точность и сведения об источниках без вычисленных рейтингов. */
export const writeProfile = (document: PlayerProfileDocument) =>
  JSON.stringify(checkedDocument(document), null, 2)

/** Возвращает пользовательскую копию только для указанного исторического среза. */
export const loadProfile = async (id: PlayerSnapshotId) => {
  const json: unknown = await runStorageTransaction(['playerProfiles'], 'readonly', tx =>
    tx.objectStore('playerProfiles').get(id),
  )
  if (json === undefined) return
  if (typeof json !== 'string') throw new TypeError('invalidProfile')
  return readProfile(json)
}

/** Валидирует копию до открытия транзакции и заменяет одну запись по ID среза. */
export const saveProfile = async (id: PlayerSnapshotId, document: PlayerProfileDocument) => {
  const json = writeProfile(document)
  await runStorageTransaction(['playerProfiles'], 'readwrite', tx =>
    tx.objectStore('playerProfiles').put(json, id),
  )
}

/** Удаляет только пользовательскую копию, не затрагивая сохранённые миры. */
export const removeProfile = async (id: PlayerSnapshotId) => {
  await runStorageTransaction(['playerProfiles'], 'readwrite', tx =>
    tx.objectStore('playerProfiles').delete(id),
  )
}
