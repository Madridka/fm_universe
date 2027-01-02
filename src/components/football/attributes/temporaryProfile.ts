import {
  ATTRIBUTE_IDS,
  clonePlayerProfile,
  getAttribute,
  getSource,
  setAttribute,
  STATE_IDS,
} from '@/football/domain/attributes'

import type {
  AttributeId,
  PlayerAttributeProfile,
  PlayerCurrentState,
  StateId,
} from '@/football/domain/attributes'

export interface EditableProfile {
  profile: PlayerAttributeProfile
  state: PlayerCurrentState
}
export type ProfileEdit =
  | { group: 'attribute'; id: AttributeId; value?: number }
  | { group: 'state'; id: StateId; value?: number }

/** Находит только отличающиеся числа, не теряя дробную точность и происхождение исходных данных. */
export const profileChanges = (original: EditableProfile, current: EditableProfile) =>
  [
    ...ATTRIBUTE_IDS.map(id => ({
      group: 'attribute' as const,
      id,
      before: getAttribute(original.profile, id),
      value: getAttribute(current.profile, id),
    })),
    ...STATE_IDS.map(id => ({
      group: 'state' as const,
      id,
      before: original.state[id],
      value: current.state[id],
    })),
  ].filter(row => row.before !== row.value)

/** Применяет изменения к независимой копии. Сброс одного поля возвращает его исходный источник. */
export const editProfile = (
  original: EditableProfile,
  current: EditableProfile,
  edits: ProfileEdit[],
): EditableProfile => {
  const profile = clonePlayerProfile(current.profile)
  const state = { ...current.state }
  for (const change of edits) {
    if (change.group === 'state') {
      state[change.id] = change.value ?? original.state[change.id]
      continue
    }
    const initial = getAttribute(original.profile, change.id)
    const value = change.value ?? initial
    setAttribute(
      profile,
      change.id,
      value,
      value === initial ? getSource(original.profile, change.id) : 'MANUAL',
    )
  }
  return { profile, state }
}
