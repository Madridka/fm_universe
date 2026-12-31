<script setup lang="ts">
/** Связывает фильтры базы с выбранным срезом и позволяет перейти к другому сезону игрока. */

import { storeToRefs } from 'pinia'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { useDatabaseStore } from '@/stores/football/database'
import { usePlayerAttributesStore } from '@/stores/football/playerAttributes'

import { usePositionLabels } from '@/composables/usePositionLabels'

import { clubsAtDate, displayDate } from '@/components/football/display'
import { normalizePosition } from '@/football/domain/ratings'

import type { ClubId, FootballDatabase, PlayerSnapshot } from '@/football'

const props = defineProps<{ db: FootballDatabase }>()
const { t } = useI18n()
const abbreviation = usePositionLabels()
const route = useRoute()
const router = useRouter()
const { season, seasons, seasonId, point } = storeToRefs(useDatabaseStore())
const editor = usePlayerAttributesStore()
const { session } = storeToRefs(editor)
const clubId = ref<ClubId | ''>('')
const search = ref<HTMLInputElement>()
const query = ref('')
const limit = ref(50)
let requestedId: PlayerSnapshot['id'] | undefined
let initialized = false
const clubs = computed(() => (point.value ? clubsAtDate(props.db, point.value.date) : []))
const snapshots = computed(() => {
  const date = point.value?.date
  if (!date) return []
  const club = clubId.value
  const names = query.value.trim() ? props.db.searchPlayers(query.value) : props.db.data.players
  return names.flatMap(player => {
    if (club && props.db.getPlayerRegistration(player.id, date)?.clubId !== club) return []
    const active = props.db.getPlayerSnapshot(player.id, date)
    const snapshot =
      active ??
      (!club && query.value.trim() ? props.db.getPlayerSnapshots(player.id).at(-1) : undefined)
    return snapshot ? [{ snapshot, name: player.displayName, active: !!active }] : []
  })
})
const history = computed(() => {
  const current = session.value?.snapshot
  return current ? props.db.getPlayerSnapshots(current.playerId) : []
})

/** Показывает актуальное амплуа черновика, для остальных записей использует данные среза. */
const positionOf = (snapshot: PlayerSnapshot) => {
  const current = session.value
  const id = current?.snapshot.id === snapshot.id
    ? current.draft.profile.primaryPosition
    : snapshot.attributeProfile?.primaryPosition ?? normalizePosition(snapshot.primaryPosition)
  return id && abbreviation(id)
}

/** Устанавливает дату по самому срезу, включая состав предыдущего сезона для новой карьеры. */
const select = (snapshot?: PlayerSnapshot, syncRoute = true) => {
  initialized = true
  requestedId = snapshot?.id
  if (snapshot) {
    const entry = props.db.data.startPoints.find(item => item.date === snapshot.effectiveFrom)
    if (entry && entry.id !== point.value?.id) {
      clubId.value = ''
      point.value = entry
    }
  }
  const age = snapshot && props.db.getPlayerAgeAtDate(snapshot.playerId, snapshot.effectiveFrom)
  void editor.select(snapshot, age)
  if (syncRoute && route.query.snapshot !== requestedId) {
    void router.replace({ query: { ...route.query, snapshot: requestedId } })
  }
}

/** Выбирает первый доступный срез при переходе между сезонами или клубами. */
const selectFirst = (syncRoute = true) => {
  query.value = ''
  if (!clubs.value.some(row => row.club.id === clubId.value)) clubId.value = ''
  const rows = snapshots.value
  const current = rows.find(row => row.snapshot.id === session.value?.snapshot.id)
  select(current?.snapshot ?? rows[0]?.snapshot, syncRoute)
}

/** Выбирает запись из истории только среди известных состояний текущего игрока. */
const selectHistory = (event: Event) => {
  const id = (event.target as HTMLSelectElement).value
  const item = history.value.find(snapshot => snapshot.id === id)
  if (item) select(item)
}

/** Открывает поиск по привычной комбинации служебного экрана базы данных. */
const onKey = (event: KeyboardEvent) => {
  if (event.defaultPrevented || event.isComposing || document.querySelector('dialog[open]')) return
  if (event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey && event.code === 'KeyK') {
    event.preventDefault()
    search.value?.focus()
    search.value?.select()
  }
}

watch(snapshots, () => {
  limit.value = 50
})
watch(
  () => route.query.snapshot,
  id => {
    if (route.name !== 'player-attributes' || (initialized && id === requestedId)) return
    query.value = ''
    clubId.value = ''
    const snapshot = id && props.db.data.playerSnapshots.find(item => item.id === id)
    if (snapshot) select(snapshot, false)
    else selectFirst(false)
  },
  { immediate: true },
)
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:gap-2">
    <div class="tw:grid tw:grid-cols-2 tw:gap-2">
      <label>
        {{ t('football.season') }}
        <select v-model="seasonId" @change="selectFirst()">
          <option
            v-for="item in seasons"
            :key="item.id"
            :value="item.id"
            :disabled="!item.points.length"
          >
            {{ item.displayName }}
          </option>
        </select>
      </label>
      <label>
        {{ t('football.snapshotDate') }}
        <select v-model="point" @change="selectFirst()">
          <option v-for="item in season?.points" :key="item.id" :value="item">
            {{ displayDate(item.date) }}
          </option>
        </select>
      </label>
    </div>
    <label>
      {{ t('football.club') }}
      <select v-model="clubId" @change="selectFirst()">
        <option value="">{{ t('football.allClubs') }}</option>
        <option v-for="item in clubs" :key="item.club.id" :value="item.club.id">
          {{ item.name }}
        </option>
      </select>
    </label>
    <input
      ref="search"
      v-model="query"
      type="search"
      :aria-label="t('football.findAPlayer')"
      :placeholder="t('football.findAPlayer')"
      @keydown.enter.prevent="snapshots.length && select(snapshots[0].snapshot)"
    />
    <div class="attribute-scroll roster tw:min-h-0 tw:flex-1 tw:overflow-y-auto">
      <button
        v-for="row in snapshots.slice(0, limit)"
        :key="row.snapshot.id"
        :aria-pressed="row.snapshot.id === session?.snapshot.id"
        @click="select(row.snapshot)"
      >
        <span>{{ row.name }}</span>
        <small v-if="!row.active">{{ displayDate(row.snapshot.effectiveFrom) }}</small>
        <small v-else>{{ positionOf(row.snapshot) }}</small>
      </button>
      <button v-if="snapshots.length > limit" @click="limit += 50">
        {{ t('football.showMore') }}
      </button>
      <p v-if="!snapshots.length">{{ t('football.noPlayersMatchTheseFilters') }}</p>
    </div>
    <label v-if="history.length > 1">
      {{ t('football.historicalRecords') }}
      <select :value="session?.snapshot.id" @change="selectHistory">
        <option v-for="entry in history" :key="entry.id" :value="entry.id">
          {{ displayDate(entry.effectiveFrom) }}
          {{ db.getPlayerClubAtDate(entry.playerId, entry.effectiveFrom)?.name }}
        </option>
      </select>
    </label>
  </div>
</template>

<style scoped>
.roster button {
  width: 100%;
  justify-content: space-between;
  margin-bottom: 3px;
  background: transparent;
  border-color: transparent;
  text-align: left;
  white-space: normal;
}
.roster {
  min-height: 100px;
}
.roster small {
  color: var(--muted);
}
</style>
