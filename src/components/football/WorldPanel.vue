<script setup lang="ts">
/** Управляет созданием, сохранением и переносом игровых миров. */

import { storeToRefs } from 'pinia'
import { computed, onActivated, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { useGameWorldStore } from '@/stores/football/gameWorld'

import { displayDate } from '@/components/football/display'
import { createGameWorld } from '@/football'
import { FootballError } from '@/football/domain/errors'
import { createWorldStorage } from '@/football/infrastructure/persistence'

import type { ClubRow } from '@/components/football/display'
import type {
  ClubId,
  DatabaseSnapshot,
  FootballDatabase,
  GameWorld,
  Season,
  WorldClubId,
  WorldId,
} from '@/football'

const { t, locale } = useI18n()

const props = defineProps<{
  db: FootballDatabase
  season: Season
  point: DatabaseSnapshot
  clubs: ClubRow[]
}>()
const storage = createWorldStorage(props.db)

const session = useGameWorldStore()
const { world, saves, changed, playerId } = storeToRefs(session)
const { activate } = session
const seed = ref(12345)
const clubId = ref<ClubId>()
const startDate = ref('')
const targetId = ref<WorldClubId>()
const upload = ref<HTMLInputElement>()
const busy = ref(false)
const failed = ref(false)
const status = ref('')

watch(
  () => props.point,
  point => {
    clubId.value = props.clubs.find(c => c.squad.length)?.club.id
    startDate.value =
      point.date >= props.season.startDate && point.date < props.season.endDate
        ? point.date
        : props.season.startDate
  },
  { immediate: true },
)

const currentClub = computed(() => {
  const id = world.value?.players.find(p => p.id === playerId.value)?.clubId
  return world.value?.clubs.find(c => c.id === id)
})
const targets = computed(() => world.value?.clubs.filter(c => c.id !== currentClub.value?.id) ?? [])
watch(targets, clubs => {
  targetId.value = clubs[0]?.id
})

/** Выполняет операцию с обработкой результата. */
const run = async (action: () => void | Promise<void>, message = '') => {
  if (busy.value) return
  busy.value = true
  failed.value = false
  status.value = ''
  try {
    await action()
    status.value = message
  } catch (error) {
    failed.value = true
    status.value =
      error instanceof FootballError
        ? t('errors.' + error.code, error.params)
        : t('world.storageUnavailableYouCanExportThe')
  } finally {
    busy.value = false
  }
}

/** Обновляет список доступных записей. */
const refresh = async () => {
  await session.refresh(storage)
}
onActivated(() => run(refresh))

/** Создаёт экземпляр по выбранным параметрам. */
const create = () => {
  run(() => {
    activate(
      createGameWorld(props.db, {
        mode: 'career',
        seasonId: props.season.id,
        databaseSnapshotId: props.point.id,
        startDate: startDate.value,
        selectedClubId: clubId.value,
        seed: seed.value,
      }),
      true,
    )
  }, t('world.independentWorldCreatedSaveItTo'))
}

/** Перемещает выбранный объект. */
const move = () => {
  const current = world.value
  const player = playerId.value
  const target = targetId.value
  if (!current || !player || !target) return
  run(() => {
    session.movePlayer(player, target)
  }, t('world.clubChangedInThisWorldOnly'))
}

/** Записывает текущее состояние. */
const save = (current: GameWorld) => {
  run(async () => {
    await storage.saveGameWorld(current)
    changed.value = false
    await refresh()
  }, t('world.worldSavedInThisBrowser'))
}

/** Загружает данные текущего раздела. */
const load = (id: WorldId) => {
  run(async () => {
    activate(await storage.loadGameWorld(id))
  }, t('world.worldLoaded'))
}

/** Удаляет выбранную запись. */
const remove = (id: WorldId) => {
  if (!window.confirm(t('common.deleteSave', { id }))) return
  run(async () => {
    await storage.deleteSave(id)
    if (world.value?.id === id) changed.value = true
    await refresh()
  }, t('world.saveDeleted'))
}

/** Подготавливает файл к скачиванию. */
const download = (current: GameWorld) => {
  run(() => {
    const blob = new Blob([storage.exportGameWorld(current)], { type: 'application/json' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = current.id + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }, t('world.jsonFileReadyToDownload'))
}

/** Загружает выбранный файл. */
const importFile = (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  run(async () => {
    const next = await storage.importGameWorld(await file.text())
    activate(next)
    await refresh()
  }, t('world.anIndependentCopyOfTheWorld'))
}
</script>

<template>
  <fieldset class="tw:m-0 tw:min-w-0 tw:p-0" :disabled="busy" :aria-busy="busy">
    <form
      class="line tw:my-2.5 tw:flex tw:flex-wrap tw:items-center tw:gap-x-5 tw:gap-y-2.5"
      @submit.prevent="create"
    >
      <label
        >{{ t('football.club') }}
        <select v-model="clubId" required>
          <option v-for="item in clubs" :key="item.club.id" :value="item.club.id">
            {{ item.name }}
          </option>
        </select>
      </label>
      <label
        >{{ t('world.startDate') }}
        <input v-model="startDate" type="date" :min="season.startDate" required
      /></label>
      <label
        >{{ t('attributeEditor.seed') }} <input v-model.number="seed" type="number" min="0" max="4294967295" step="1" required
      /></label>
      <button class="primary" :disabled="!clubId">{{ t('world.createWorld') }}</button>
    </form>
    <p v-if="status" :role="failed ? 'alert' : 'status'">{{ status }}</p>
    <template v-if="world">
      <div
        class="line heading tw:my-2.5 tw:flex tw:flex-wrap tw:items-center tw:gap-x-5 tw:gap-y-2.5"
      >
        <h2>{{ t('world.openWorld') }}</h2>
        <span class="subtle">{{ world.id }}</span>
        <span v-if="changed" class="warning">{{ t('world.unsaved') }}</span>
        <button class="primary" @click="save(world)">{{ t('world.save') }}</button>
        <button @click="download(world)">{{ t('laboratory.exportJson') }}</button>
      </div>
      <p>
        <template v-if="world.selectedClubId"
          >{{ db.getClubById(world.selectedClubId)?.name }} ·
        </template>
        {{ db.getSeason(world.currentSeasonId)?.displayName ?? world.currentSeasonId }}
        {{ t('world.snapshot') }} {{ displayDate(world.snapshotDate) }} {{ t('world.gameDate') }}
        {{ displayDate(world.currentDate) }} · {{ t('attributeEditor.seed') }} {{ world.seed }}
      </p>
      <form
        class="line tw:my-2.5 tw:flex tw:flex-wrap tw:items-center tw:gap-x-5 tw:gap-y-2.5"
        @submit.prevent="move"
      >
        <label
          >{{ t('football.player') }}
          <select v-model="playerId">
            <option v-for="player in world.players" :key="player.id" :value="player.id">
              {{ player.displayName }}
            </option>
          </select>
        </label>
        <span
          >{{ t('world.clubInWorld') }} <strong>{{ currentClub?.displayName ?? '—' }}</strong></span
        >
        <template v-if="targets.length">
          <label
            >{{ t('world.newClub') }}
            <select v-model="targetId">
              <option v-for="club in targets" :key="club.id" :value="club.id">
                {{ club.displayName }}
              </option>
            </select>
          </label>
          <button :disabled="!targetId || !playerId">{{ t('world.changeClub') }}</button>
        </template>
        <span v-else class="subtle">{{ t('world.changingClubsRequiresAtLeastTwo') }}</span>
      </form>
    </template>
    <p v-else>
      {{ t('world.theStartDateMayDifferFrom') }}
    </p>
    <div
      class="line heading tw:my-2.5 tw:flex tw:flex-wrap tw:items-center tw:gap-x-5 tw:gap-y-2.5"
    >
      <h2>{{ t('world.saves') }} {{ saves.length }}</h2>
      <button @click="run(refresh)">{{ t('world.refreshList') }}</button>
      <button @click="upload?.click()">{{ t('world.importJson') }}</button>
      <input ref="upload" hidden type="file" accept=".json,application/json" @change="importFile" />
    </div>
    <div v-if="saves.length" class="grid-scroll tw:my-3 tw:overflow-auto">
      <table class="tw:w-full tw:text-left tw:text-control">
        <thead>
          <tr>
            <th>{{ t('world.world') }}</th>
            <th>{{ t('football.club') }}</th>
            <th>{{ t('football.season') }}</th>
            <th>{{ t('world.gameDateAlt') }}</th>
            <th>{{ t('attributeEditor.seed') }}</th>
            <th>{{ t('world.saved') }}</th>
            <th>{{ t('world.actions') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in saves" :key="item.id" :class="{ selected: world?.id === item.id }">
            <td>{{ item.id }}</td>
            <td>{{ item.selectedClubId ? db.getClubById(item.selectedClubId)?.name : '—' }}</td>
            <td>{{ db.getSeason(item.seasonId)?.displayName ?? item.seasonId }}</td>
            <td>{{ displayDate(item.currentDate) }}</td>
            <td>{{ item.seed }}</td>
            <td>{{ new Date(item.savedAt).toLocaleString(locale) }}</td>
            <td class="actions tw:whitespace-nowrap">
              <button class="jump" @click="load(item.id)">{{ t('world.load') }}</button>
              <button class="jump danger" @click="remove(item.id)">{{ t('world.delete') }}</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else>{{ t('world.importCreatesANewSaveExisting') }}</p>
  </fieldset>
</template>

<style scoped>
fieldset {
  border: none;
}
input[type='number'] {
  width: 130px;
}

.actions button + button {
  margin-left: 14px;
}
</style>
