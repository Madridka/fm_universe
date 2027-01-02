import { storeToRefs } from 'pinia'
import { computed, markRaw, ref, shallowRef, toRaw, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { useDatabaseStore } from '@/stores/football/database'
import { useSettingsStore } from '@/stores/settings'

import { usePositionLabels } from '@/composables/usePositionLabels'

import { editProfile, profileChanges } from '@/components/football/attributes/temporaryProfile'
import { displayDate } from '@/components/football/display'
import { withProfilePositions } from '@/football/domain/generation'
import { playerNames } from '@/football/domain/playerNames'
import { loadProfile } from '@/football/infrastructure/playerProfiles'
import { owner } from '@/football/simulation/model'
import { applyConditions, participant, substitute } from '@/football/simulation/scenarios'

import type {
  EditableProfile,
  ProfileEdit,
} from '@/components/football/attributes/temporaryProfile'
import type { PlayerSnapshot } from '@/football/domain/history'
import type { Episode, Participant } from '@/football/simulation/model'
import type { ReplacementPolicy } from '@/football/simulation/scenarios'
import type { Ref } from 'vue'

/** Отделяет неизменяемые исторические профили и копии редактора от временных правок каждого слота. */
export const useScenarioProfiles = (draft: Ref<Episode>) => {
  const { t } = useI18n()
  const code = usePositionLabels()
  const { db, point, seasons } = storeToRefs(useDatabaseStore())
  const { developer } = storeToRefs(useSettingsStore())
  const policy = ref<ReplacementPolicy>('preserve')
  const snapshots = computed(() => db.value?.data.playerSnapshots ?? [])
  const originals = shallowRef(new Map<number, EditableProfile>())
  const copies = new Map<string, NonNullable<Awaited<ReturnType<typeof loadProfile>>>>()
  const comparison = ref<string[]>([])
  const atDate = computed(() =>
    snapshots.value.filter(
      s => point.value && db.value?.getPlayerSnapshot(s.playerId, point.value.date)?.id === s.id,
    ),
  )
  const available = computed(() =>
    developer.value.globalSnapshots ? atDate.value : snapshots.value,
  )
  const mixed = computed(() =>
    draft.value.players.some(p => p.snapshot && !atDate.value.some(s => s.id === p.snapshot)),
  )
  const incompatible = computed(() => developer.value.globalSnapshots && mixed.value)
  const edits = computed(() => {
    const player = owner(draft.value)
    return profileChanges(originals.value.get(player.id) ?? player, player)
  })
  /** Показывает только срезы, совместимые с настройкой поиска. Назначения на поле не подменяются. */
  const refreshComparison = () => {
    comparison.value = comparison.value.filter(id => available.value.some(s => s.id === id))
  }
  watch(available, refreshComparison)

  /** Загружает пользовательские документы по точным ID без записи в хранилище. */
  const loadCopies = async () => {
    const ids = ['player-luka-modric', 'player-toni-kroos', 'player-casemiro']
    comparison.value = ids.flatMap(id =>
      available.value
        .filter(s => s.playerId === id && s.effectiveFrom === '2018-05-26')
        .map(s => s.id),
    )
    const outcomes = await Promise.allSettled(
      snapshots.value.map(async s => {
        const copy = await loadProfile(s.id)
        if (copy) copies.set(s.id, copy)
      }),
    )
    return outcomes.every(result => result.status === 'fulfilled')
  }

  /** Формирует подпись исключительно по дате и сезону самого профиля. */
  const label = (s: PlayerSnapshot) => {
    const name = db.value?.getPlayerById(s.playerId)?.displayName
    const club = db.value?.getPlayerClubAtDate(s.playerId, s.effectiveFrom)?.name
    const season = seasons.value.find(row => row.id === s.seasonId)?.displayName
    return [name, season, displayDate(s.effectiveFrom), club].filter(Boolean).join(' · ')
  }
  /** Показывает тестовую метку для слотов без исторической записи. */
  const identity = (p: Participant) => {
    const s = snapshots.value.find(q => q.id === p.snapshot)
    return s ? label(s) : t('decision.test') + ' ' + p.id + ' · ' + code(p.position)
  }
  /** Собирает подписи по номеру слота, включая позиции тестовых футболистов. */
  const labels = (kind: 'short' | 'commentary'): Record<number, string> =>
    Object.fromEntries(
      draft.value.players.map(p => {
        const s = snapshots.value.find(q => q.id === p.snapshot)
        const info = s && db.value?.getPlayerById(s.playerId)
        return [p.id, info ? playerNames(info)[kind] : code(p.position) + ' ' + p.id]
      }),
    )
  const names = computed(() => labels('short'))
  const commentary = computed(() => labels('commentary'))

  /** Оставляет тяжёлые данные вне глубокого обхода Vue. Правка заменяет ссылку целиком. */
  const baseline = (p: Participant) => ({
    profile: markRaw(toRaw(p.profile)),
    state: markRaw(toRaw(p.state)),
  })
  /** Обновляет исходные значения при открытии расстановки, добавлении или замене участника. */
  const remember = (players: Participant[]) => {
    originals.value = new Map(players.map(p => [p.id, baseline(p)]))
  }
  /** Восстанавливает точное число и его источник либо исходный набор целиком. */
  const edit = (p: Participant, change?: ProfileEdit) => {
    const initial = originals.value.get(p.id)
    if (!initial) return
    const next = change ? editProfile(initial, p, [change]) : initial
    Object.assign(p, { profile: markRaw(next.profile), state: markRaw(next.state) })
  }
  /** Подставляет профиль локальной копии только для указанного среза. */
  const replace = (
    p: Participant,
    id: string | undefined,
    mode: ReplacementPolicy,
    scenarioId: string,
  ) => {
    const snapshot = snapshots.value.find(s => s.id === id)
    if (snapshot) {
      const copy = copies.get(snapshot.id)
      substitute(p, snapshot, mode, scenarioId, copy?.currentState)
      if (copy) p.profile = withProfilePositions(copy.profile, snapshot)
    } else {
      const test = participant(p.id, [p.team, p.position, p.x, p.y])
      Object.assign(p, {
        snapshot: undefined,
        state: mode === 'preserve' ? p.state : test.state,
        profile: test.profile,
        foot: test.foot,
        history: [],
        memory: [],
        pressure: 0,
        reaction: 0,
        lastScan: test.lastScan,
        action: undefined,
      })
      if (mode === 'scenario') applyConditions(p, scenarioId)
    }
  }
  /** Закрепляет новый источник правок только у заменённого участника. */
  const rememberSlot = (p: Participant) => {
    originals.value = new Map(originals.value).set(p.id, baseline(p))
  }
  /** Меняет один профиль по выбранной политике, сохраняя игровую геометрию. */
  const changeSnapshot = (p: Participant, id: string) => {
    replace(p, id, policy.value, draft.value.id)
    rememberSlot(p)
  }
  /** Применяет один набор временных правок владельца ко всем сравниваемым срезам. */
  const variant = (e: Episode, id: string) => {
    const p = owner(e)
    const state = p.state
    replace(p, id, e.id === 'repeat' ? 'scenario' : 'preserve', e.id)
    p.state = state
    Object.assign(p, editProfile(p, p, edits.value))
    return e
  }
  return {
    snapshots,
    available,
    comparison,
    mixed,
    incompatible,
    policy,
    originals,
    edits,
    names,
    commentary,
    label,
    identity,
    loadCopies,
    remember,
    rememberSlot,
    replace,
    changeSnapshot,
    edit,
    variant,
  }
}
