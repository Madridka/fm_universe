<script setup lang="ts">
/** Связывает маршрут экземпляра с датой, выбором в списке и сравнением. */
import { storeToRefs } from 'pinia'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import PlayerComparison from '@/components/football/profile/PlayerComparison.vue'
import PlayerDetails from '@/components/football/profile/PlayerDetails.vue'
import PlayerRosterSidebar from '@/components/football/profile/PlayerRosterSidebar.vue'
import FootballLayout from '@/components/layout/FootballLayout.vue'

import { useDatabaseStore } from '@/stores/football/database'
import { emptyFilters, usePlayerProfileStore } from '@/stores/football/playerProfile'

import { clubsAtDate } from '@/components/football/display'

import type { Profile } from '@/components/football/profile/analysis'

defineEmits<{ help: [] }>()
const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const database = useDatabaseStore()
const store = usePlayerProfileStore()
const { point, db, failed } = storeToRefs(database)
const { filtered, filters, ready, position } = storeToRefs(store)
const sidebar = ref<InstanceType<typeof PlayerRosterSidebar>>()
const comparison = ref<InstanceType<typeof PlayerComparison>>()
const loaded = ref(false)
const invalid = ref(false)
const clubs = computed(() => db.value && point.value ? clubsAtDate(db.value, point.value.date) : [])
const current = computed(() => {
  if (!loaded.value || invalid.value) return
  return filtered.value.find(p => p.player.id === route.params.playerId) ?? filtered.value[0]
})
const ids = computed(() => typeof route.query.compare === 'string' ? route.query.compare.split(',') : [])
const comparing = computed(() => ids.value.length > 0 && !!current.value)

/** Записывает в ссылку и срез игрока, и точку базы для однозначного возврата. */
const select = (item: Profile, replace = false) => {
  const snapshot = item.id
  const target = point.value?.date === item.date
    ? point.value : db.value?.data.startPoints.find(p => p.date === item.date)
  const location = {
    name: 'football-players', params: { playerId: item.player.id },
    query: { snapshot, point: target?.id, compare: replace ? route.query.compare : undefined },
  }
  if (replace) void router.replace(location)
  else void router.push(location)
}

/** Обрабатывает прямой адрес и переход по истории, не подменяя неверный ID другим игроком. */
const restore = () => {
  if (!loaded.value || !db.value || route.name !== 'football-players') return
  const { snapshot, point: pointId, club } = route.query
  const id = route.params.playerId
  const repository = db.value
  const version = repository.data.playerSnapshots.find(p => p.id === snapshot)
  const target = repository.data.startPoints.find(p => p.id === (pointId ?? snapshot)) ??
    repository.data.startPoints.find(p => p.date === version?.effectiveFrom)
  invalid.value = !!((snapshot && !version && target?.id !== snapshot) ||
    (version && id && version.playerId !== id) || (pointId && target?.id !== pointId))
  if (invalid.value) return
  if (target) point.value = target
  if (typeof club === 'string') filters.value = { ...emptyFilters(), club }
  if (!id && !version) return
  const player = repository.data.players.find(p => p.id === (id || version?.playerId))
  if (!player) { invalid.value = true; return }
  if (!target && (!point.value || !repository.getPlayerSnapshot(player.id, point.value.date))) {
    const latest = repository.getPlayerSnapshots(player.id).at(-1)
    point.value = repository.data.startPoints.find(p => p.date === latest?.effectiveFrom) ?? point.value
  }
  const row = point.value && repository.getPlayerSnapshot(player.id, point.value.date)
  invalid.value = !row || (!!version && row.id !== version.id)
  if (invalid.value) return
  if (!filtered.value.some(p => p.id === row?.id)) filters.value = emptyFilters()
  if (!id && row) {
    const entry = filtered.value.find(p => p.id === row.id)
    if (entry) select(entry, true)
  }
}

/** Создаёт отдельную запись истории браузера только при открытии сравнения. */
const compare = (other?: Profile) => {
  if (!current.value) return
  const selected = [current.value.id, other?.id].filter(Boolean).join(',')
  void router.push({ query: { ...route.query, compare: selected }, state: { fromProfile: true } })
}
/** Возвращает исходный адрес или удаляет параметр на прямой ссылке. */
const close = () => {
  if (router.options.history.state.fromProfile) router.back()
  else void router.replace({ query: { ...route.query, compare: undefined } })
}

/** Переводит фокус в поиск активной области. */
const search = () => {
  if (comparing.value) comparison.value?.focusSearch()
  else sidebar.value?.focusSearch()
}
/** Не перехватывает сочетания при редактировании текста. */
const onKey = (event: KeyboardEvent) => {
  if (event.defaultPrevented || event.isComposing || event.target instanceof HTMLInputElement ||
    event.target instanceof HTMLSelectElement || document.querySelector('dialog[open]')) return
  if (event.ctrlKey && event.code === 'KeyK' && !event.altKey && !event.shiftKey && !event.metaKey) {
    event.preventDefault()
    search()
  }
}
watch([
  () => route.params.playerId,
  () => route.query.snapshot,
  () => route.query.point,
  () => route.query.club,
], restore)
watch(point, () => {
  if (!loaded.value) return
  if (!clubs.value.some(c => c.club.id === filters.value.club)) filters.value.club = ''
})
watch(() => current.value?.id, () => { position.value = undefined })
watch([current, point, loaded], () => {
  if (route.name !== 'football-players' || !loaded.value || invalid.value) return
  const item = current.value
  if (!item && point.value && route.query.point !== point.value.id) {
    void router.replace({ name: 'football-players', params: { playerId: '' }, query: { point: point.value.id } })
  }
  if (item && (route.params.playerId !== item.player.id || route.query.snapshot !== item.id ||
    route.query.point !== point.value?.id)) select(item, true)
}, { flush: 'post' })

/** Перед первым выбором дожидается локальных копий и применения параметров URL. */
const load = async () => {
  await database.load()
  if (!db.value) return
  await store.refresh()
  loaded.value = true
  restore()
  if (route.query.search) {
    await nextTick()
    search()
  }
}
onMounted(() => {
  document.addEventListener('keydown', onKey)
  void load()
})
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>
<template>
  <FootballLayout active="players" workspace @help="$emit('help')" @search="search">
    <template #left>
      <PlayerRosterSidebar v-if="db && loaded && ready" ref="sidebar" :db="db" :clubs="clubs"
        :current="current" @select="select" />
    </template>
    <button v-if="failed" @click="load">{{ t('football.couldNotLoadTheFootballDatabase') }}</button>
    <p v-else-if="!db || !loaded || !ready">{{ t('football.loadingFootballDatabase') }}</p>
    <PlayerDetails v-else-if="current" :db="db" :item="current" @select="select" @compare="compare" />
    <div v-else class="tw:p-4">
      <p>{{ t(invalid ? 'profile.invalid' : 'football.noPlayersMatchTheseFilters') }}</p>
      <button @click="filters = emptyFilters(); invalid = false">{{ t('football.reset') }}</button>
    </div>
    <template #dialogs>
      <PlayerComparison v-if="db && comparing" ref="comparison" :ids="ids" :db="db" @close="close"
        @change="router.replace({ query: { ...route.query, compare: $event.join(',') } })" />
    </template>
  </FootballLayout>
</template>
