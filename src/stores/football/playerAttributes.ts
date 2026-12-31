import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'

import {
  ATTRIBUTE_IDS,
  ATTRIBUTES,
  createCurrentState,
  getAttribute,
  getSource,
  isAttributeValue,
  isPercentage,
  isPlayerAttributeProfile,
  isPlayerCurrentState,
  POTENTIAL_IDS,
  setAttribute,
  SPECIAL_SKILL_IDS,
} from '@/football/domain/attributes'
import {
  ARCHETYPES,
  generatePlayerAttributes,
  resolvePlayerProfile,
  withProfilePositions,
} from '@/football/domain/generation'
import { getPositionAssessment, RATED_POSITIONS } from '@/football/domain/ratings'
import {
  loadProfile,
  readProfile,
  removeProfile,
  saveProfile,
  writeProfile,
} from '@/football/infrastructure/playerProfiles'

import type { PlayerSnapshot, PlayerSnapshotId } from '@/football'
import type {
  AttributeCategory,
  AttributeId,
  PlayerAttributeProfile,
  PlayerCurrentState,
  SpecialSkillId,
} from '@/football/domain/attributes'
import type { ArchetypeId } from '@/football/domain/generation'
import type { PlayingPosition } from '@/football/domain/ratings'
import type { AttributeVisibilityMode } from '@/football/domain/scouting'
import type { PlayerProfileDocument } from '@/football/infrastructure/playerProfiles'

type Category = AttributeCategory | 'specialSkills' | 'currentState' | 'potential' | 'positions'
type PotentialField = keyof PlayerAttributeProfile['potential']
type StateField = Exclude<keyof PlayerCurrentState, 'injuryState'>
type Origin = 'database' | 'saved' | 'imported' | 'world' | 'generated'
interface Session {
  snapshot: PlayerSnapshot
  age?: number
  original: PlayerProfileDocument
  applied: PlayerProfileDocument
  draft: PlayerProfileDocument
  stored: boolean
  origin: Origin
  appliedOrigin: Origin
  locks: ReadonlySet<AttributeId>
}

/** Переносит прежние документы, не применяя повторную генерацию или оценки другой эпохи. */
const prepareDocument = (data: PlayerProfileDocument, snapshot: PlayerSnapshot) => ({
  profile: withProfilePositions(data.profile, snapshot),
  currentState: { ...data.currentState },
})

/** Редактирует независимые копии по срезам, оставляя расчёты и проверку данных ядру. */
export const usePlayerAttributesStore = defineStore('playerAttributes', () => {
  const session = shallowRef<Session>()
  const category = ref<Category>('technical')
  const position = ref<PlayingPosition>()
  const mode = ref<AttributeVisibilityMode>('EXACT')
  const developer = ref(true)
  const busy = ref(false)
  const message = ref('')
  const failed = ref(false)
  const canEdit = computed(() => developer.value && mode.value === 'EXACT')
  const assessments = computed(() => {
    const data = session.value?.draft
    if (!data) return []
    return RATED_POSITIONS.map(code => getPositionAssessment(data.profile, code, data.currentState))
  })
  const primary = computed(() => assessments.value.find(item => item.availability === 'PRIMARY'))
  const selected = computed(
    () => assessments.value.find(item => item.position === position.value) ?? primary.value,
  )
  const changed = computed(() => {
    const current = session.value
    if (!current || current.draft === current.applied) return false
    return JSON.stringify(current.draft) !== JSON.stringify(current.applied)
  })
  const valid = computed(() => {
    const data = session.value?.draft
    return !!data && isPlayerAttributeProfile(data.profile) && isPlayerCurrentState(data.currentState)
  })
  // Сохраняем в памяти только сеансы с пользовательскими изменениями или блокировками.
  const changes = new Map<PlayerSnapshotId, Session>()
  let request = 0

  /** Хранит ключ сообщения, чтобы смена языка обновляла также уже показанные статусы. */
  const notify = (key = '', error = false) => {
    message.value = key
    failed.value = error
  }

  /** Загружает один исторический срез и отбрасывает запоздалый ответ для другого игрока. */
  const select = async (snapshot?: PlayerSnapshot, age?: number) => {
    if (snapshot && session.value?.snapshot.id === snapshot.id) return
    const token = ++request
    session.value = undefined
    busy.value = false
    notify()
    if (!snapshot) return
    position.value = undefined
    const cached = changes.get(snapshot.id)
    if (cached) {
      session.value = cached
      return
    }
    busy.value = true
    try {
      const original = {
        profile: resolvePlayerProfile(snapshot, age),
        currentState: createCurrentState(),
      }
      let saved: PlayerProfileDocument | undefined
      try {
        saved = await loadProfile(snapshot.id)
      } catch (error) {
        if (token === request)
          notify(
            error instanceof TypeError || error instanceof SyntaxError
              ? 'invalidProfile'
              : 'storageError',
            true,
          )
      }
      if (token !== request) return
      const applied = saved ? prepareDocument(saved, snapshot) : original
      const origin = saved ? 'saved' : 'database'
      session.value = {
        snapshot,
        age,
        original,
        applied,
        draft: applied,
        stored: !!saved,
        origin,
        appliedOrigin: origin,
        locks: new Set(),
      }
      if (saved) notify('loaded')
    } catch {
      if (token === request) notify('invalidProfile', true)
    } finally {
      if (token === request) busy.value = false
    }
  }

  /** Заменяет ссылку на изменённый сеанс для неглубокой реактивности Pinia. */
  const update = (patch: Partial<Session>) => {
    const current = session.value
    if (!current) return
    const next = { ...current, ...patch }
    if (next.draft.profile.primaryPosition !== current.draft.profile.primaryPosition)
      position.value = undefined
    if (
      !next.stored &&
      next.draft === next.original &&
      next.applied === next.original &&
      !next.locks.size
    )
      changes.delete(current.snapshot.id)
    else changes.set(current.snapshot.id, next)
    session.value = next
    notify()
  }

  /** Не позволяет изменениям черновика затронуть историю или точку отмены. */
  const edit = (mutate: (data: PlayerProfileDocument, original: PlayerProfileDocument) => void) => {
    const current = session.value
    if (!current || !canEdit.value || busy.value) return
    const draft = structuredClone(current.draft)
    mutate(draft, current.original)
    update({ draft })
  }

  /** Восстанавливает из исходного среза также индивидуальное происхождение значения. */
  const changeAttribute = (id: AttributeId, value?: number) => {
    if (value !== undefined && !isAttributeValue(value)) return
    edit(({ profile }, original) => {
      if (value === undefined) {
        setAttribute(profile, id, getAttribute(original.profile, id), getSource(original.profile, id))
      } else setAttribute(profile, id, value, 'MANUAL')
    })
  }

  /** Отдельно меняет владение слабой ногой без изменения биографических данных. */
  const changeWeakFoot = (value?: number) => {
    if (value !== undefined && !isAttributeValue(value)) return
    edit(({ profile }, original) => {
      profile.weakFootAbility = value ?? original.profile.weakFootAbility
      profile.sources.weakFootAbility =
        value === undefined ? getSource(original.profile, 'weakFootAbility') : 'MANUAL'
    })
  }

  /** Пустое значение удаляет навык из разреженной коллекции. */
  const changeSkill = (id: SpecialSkillId, value?: number, reset = false) => {
    if (value !== undefined && !isAttributeValue(value)) return
    edit(({ profile }, original) => {
      const next = reset ? original.profile.specialSkills[id] : value
      if (next === undefined) {
        delete profile.specialSkills[id]
        delete profile.sources[id]
      } else {
        profile.specialSkills[id] = next
        profile.sources[id] = reset ? getSource(original.profile, id) : 'MANUAL'
      }
    })
  }

  /** Меняет показатель состояния, где ноль означает полное отсутствие признака. */
  const changeState = (id: StateField, value?: number) => {
    if (value !== undefined && !isPercentage(value)) return
    edit(({ currentState }, original) => {
      currentState[id] = value ?? original.currentState[id]
    })
  }

  /** Выбирает статус травмы из справочника состояний. */
  const changeInjury = (value?: PlayerCurrentState['injuryState']) => {
    edit(({ currentState }, original) => {
      currentState.injuryState = value ?? original.currentState.injuryState
    })
  }

  /** Назначает основную позицию, освобождает её из списка дополнительных и задаёт знакомство 100. */
  const setPrimary = (code: PlayingPosition) => {
    edit(({ profile }) => {
      profile.primaryPosition = code
      profile.secondaryPositions = profile.secondaryPositions?.filter(item => item !== code) ?? []
      profile.positionFamiliarity = { ...profile.positionFamiliarity, [code]: 100 }
    })
  }

  /** Переключает индивидуальную дополнительную позицию, не приписывая лишнего опыта. */
  const toggleSecondary = (code: PlayingPosition) => {
    if (session.value?.draft.profile.primaryPosition === code) return
    edit(({ profile }) => {
      const list = profile.secondaryPositions ?? []
      profile.secondaryPositions = list.includes(code)
        ? list.filter(item => item !== code)
        : [...list, code]
    })
  }

  /** Меняет только опыт выбранной позиции. При сбросе восстанавливает и отсутствие записи. */
  const changeFamiliarity = (code: PlayingPosition, value?: number) => {
    if (value !== undefined && !isPercentage(value)) return
    edit(({ profile }, original) => {
      const next = value ?? original.profile.positionFamiliarity?.[code]
      const values = { ...profile.positionFamiliarity }
      if (next === undefined) delete values[code]
      else values[code] = next
      profile.positionFamiliarity = values
    })
  }

  /** Возвращает нейтральное состояние, не меняя профиль, его потенциал и стабильность. */
  const neutralize = () => {
    edit(data => {
      data.currentState = createCurrentState()
    })
  }

  /** Разрешает промежуточную правку границ прогноза, блокируя применение неверного интервала. */
  const changePotential = (id: PotentialField, value?: number) => {
    const check = id === 'confidence' ? isPercentage : isAttributeValue
    if (value !== undefined && !check(value)) return
    edit(({ profile }, original) => {
      profile.potential[id] = value ?? original.profile.potential[id]
      const restored = POTENTIAL_IDS.every(
        key => profile.potential[key] === original.profile.potential[key],
      )
      profile.sources.potential = restored ? getSource(original.profile, 'potential') : 'MANUAL'
    })
  }

  /** Сбрасывает только активную категорию, сохраняя остальные изменения. */
  const resetCategory = () => {
    edit((data, original) => {
      const { profile } = data
      const base = original.profile
      const group = category.value
      if (group === 'positions') {
        profile.primaryPosition = base.primaryPosition
        profile.secondaryPositions = [...(base.secondaryPositions ?? [])]
        profile.positionFamiliarity = { ...base.positionFamiliarity }
        position.value = undefined
      } else if (group === 'currentState') data.currentState = structuredClone(original.currentState)
      else if (group === 'potential') {
        profile.potential = { ...base.potential }
        profile.sources.potential = getSource(base, 'potential')
      } else if (group === 'specialSkills') {
        for (const id of SPECIAL_SKILL_IDS) {
          delete profile.sources[id]
          if (base.specialSkills[id] !== undefined) profile.sources[id] = getSource(base, id)
        }
        profile.specialSkills = { ...base.specialSkills }
      } else {
        for (const id of ATTRIBUTE_IDS) {
          if (ATTRIBUTES[id].category === group)
            setAttribute(profile, id, getAttribute(base, id), getSource(base, id))
        }
        if (group === 'physical') {
          profile.weakFootAbility = base.weakFootAbility
          profile.sources.weakFootAbility = getSource(base, 'weakFootAbility')
        }
      }
    })
  }

  /** Закрепляет или освобождает значение для следующей генерации. */
  const toggleLock = (id: AttributeId) => {
    if (!session.value || !canEdit.value || busy.value) return
    const locks = new Set(session.value.locks)
    if (locks.has(id)) locks.delete(id)
    else locks.add(id)
    update({ locks })
  }

  /** Использует текущий срез для возраста, позиции и телосложения, сохраняет состояние. */
  const generate = (archetype: ArchetypeId, seed: number, targetRating: number) => {
    const current = session.value
    if (!current || busy.value || !canEdit.value) return
    const { snapshot, age, draft, locks } = current
    const overrides: Partial<Record<AttributeId, number>> = {}
    for (const id of locks) overrides[id] = getAttribute(draft.profile, id)
    try {
      const result = generatePlayerAttributes({
        playerId: snapshot.playerId,
        kind: 'LABORATORY',
        position: draft.profile.primaryPosition ?? ARCHETYPES[archetype].position,
        age,
        heightCm: snapshot.heightCm,
        weightKg: snapshot.weightKg,
        archetype,
        seed,
        targetRating,
        overrides,
      })
      for (const id of locks) {
        const value = getAttribute(draft.profile, id)
        setAttribute(result.profile, id, value, getSource(draft.profile, id))
      }
      if (draft.profile.primaryPosition) {
        result.profile.secondaryPositions = [...(draft.profile.secondaryPositions ?? [])]
        result.profile.positionFamiliarity = { ...draft.profile.positionFamiliarity }
      }
      update({ draft: { ...draft, profile: result.profile }, origin: 'generated' })
      notify(result.warning ?? 'generated', !!result.warning)
    } catch {
      notify('generationError', true)
    }
  }

  /** Возвращает весь черновик к историческому образцу без записи на диск. */
  const reset = () => {
    if (session.value && canEdit.value && !busy.value)
      update({ draft: session.value.original, locks: new Set(), origin: 'database' })
  }

  /** Подставляет актуальный исходный профиль в черновик, не трогая состояние и сохранения. */
  const refreshOriginal = () => {
    const current = session.value
    if (!current || !canEdit.value || busy.value) return
    const draft = { ...current.draft, profile: current.original.profile }
    update({ draft, locks: new Set(), origin: 'database' })
    notify('refreshed')
  }

  /** Отбрасывает неприменённые изменения текущего среза. */
  const cancel = () => {
    if (!session.value || !canEdit.value || busy.value) return
    update({ draft: session.value.applied, origin: session.value.appliedOrigin })
  }

  /** Делает текущую копию новой точкой отмены внутри этого сеанса. */
  const apply = () => {
    if (!session.value || !canEdit.value || busy.value || !valid.value) return
    update({ applied: session.value.draft, appliedOrigin: session.value.origin })
    notify('applied')
  }

  /** Копирует выбранный экземпляр мира в черновик, не меняя локальный профиль и сам мир. */
  const copyFromWorld = (data: PlayerProfileDocument) => {
    if (!session.value || busy.value || !canEdit.value) return
    if (!isPlayerAttributeProfile(data.profile) || !isPlayerCurrentState(data.currentState)) {
      notify('invalidProfile', true)
      return
    }
    const draft = prepareDocument(data, session.value.snapshot)
    update({ draft, locks: new Set(), origin: 'world' })
    notify('worldCopied')
  }

  /** Записывает копию или удаляет её только после завершения транзакции IndexedDB. */
  const persist = async (remove = false) => {
    const current = session.value
    if (!current || busy.value || !canEdit.value || (!remove && !valid.value)) return
    const id = current.snapshot.id
    const token = request
    busy.value = true
    try {
      if (remove) await removeProfile(id)
      else await saveProfile(id, current.draft)
      const draft = remove ? current.original : current.draft
      const locks = remove ? new Set<AttributeId>() : current.locks
      const origin = remove ? 'database' : 'saved'
      const next: Session = {
        ...current,
        stored: !remove,
        draft,
        applied: draft,
        locks,
        origin,
        appliedOrigin: origin,
      }
      if (locks.size) changes.set(id, next)
      else changes.delete(id)
      if (token !== request) return
      if (remove) position.value = undefined
      session.value = next
      notify(remove ? 'removed' : 'saved')
    } catch {
      if (token === request) notify('storageError', true)
    } finally {
      if (token === request) busy.value = false
    }
  }

  /** Принимает документ в черновик только после полной проверки JSON и схемы. */
  const importJson = async (file: Blob) => {
    if (!session.value || busy.value || !canEdit.value) return
    const token = request
    busy.value = true
    try {
      const imported = readProfile(await file.text())
      if (token !== request || !session.value || !canEdit.value) return
      const draft = prepareDocument(imported, session.value.snapshot)
      update({ draft, locks: new Set(), origin: 'imported' })
      notify('imported')
    } catch {
      if (token === request) notify('invalidProfile', true)
    } finally {
      if (token === request) busy.value = false
    }
  }

  /** Возвращает проверенный JSON текущей копии без обращения к хранилищу. */
  const exportJson = () => {
    if (!session.value || !canEdit.value || !valid.value) return
    return writeProfile(session.value.draft)
  }

  return {
    session,
    category,
    position,
    assessments,
    primary,
    selected,
    mode,
    developer,
    busy,
    message,
    failed,
    canEdit,
    changed,
    valid,
    notify,
    select,
    changeAttribute,
    changeWeakFoot,
    changeSkill,
    changeState,
    changeInjury,
    neutralize,
    setPrimary,
    toggleSecondary,
    changeFamiliarity,
    changePotential,
    resetCategory,
    toggleLock,
    generate,
    reset,
    refreshOriginal,
    cancel,
    apply,
    copyFromWorld,
    persist,
    importJson,
    exportJson,
  }
})
