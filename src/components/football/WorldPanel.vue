<script setup lang="ts">
import { computed, onActivated, ref, shallowRef, triggerRef, watch } from 'vue'
import {
  createGameWorld,
  moveWorldPlayer,
  type ClubId,
  type DatabaseSnapshot,
  type FootballDatabase,
  type GameWorld,
  type Season,
  type WorldClubId,
  type WorldId,
  type WorldPlayerId,
} from '../../football'
import { createWorldStorage, type SaveSummary } from '../../football/infrastructure/persistence'
import { displayDate, type ClubRow } from './display'

const props = defineProps<{
  db: FootballDatabase
  season: Season
  point: DatabaseSnapshot
  clubs: ClubRow[]
}>()
const storage = createWorldStorage(props.db)
const saves = shallowRef<SaveSummary[]>([])
const world = shallowRef<GameWorld>()
const changed = ref(false)
const seed = ref(12345)
const clubId = ref<ClubId>()
const startDate = ref('')
const playerId = ref<WorldPlayerId>()
const targetId = ref<WorldClubId>()
const upload = ref<HTMLInputElement>()
const busy = ref(false)
const failed = ref(false)
const status = ref('')

watch(
  () => props.point,
  (point) => {
    clubId.value = props.clubs.find((c) => c.squad.length)?.club.id
    startDate.value =
      point.date >= props.season.startDate && point.date < props.season.endDate
        ? point.date
        : props.season.startDate
  },
  { immediate: true },
)

const currentClub = computed(() => {
  const id = world.value?.players.find((p) => p.id === playerId.value)?.clubId
  return world.value?.clubs.find((c) => c.id === id)
})
const targets = computed(
  () => world.value?.clubs.filter((c) => c.id !== currentClub.value?.id) ?? [],
)
watch(targets, (clubs) => {
  targetId.value = clubs[0]?.id
})

function activate(next: GameWorld, dirty = false) {
  world.value = next
  playerId.value = next.players[0]?.id
  changed.value = dirty
}

async function run(action: () => void | Promise<void>, message = '') {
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
      error instanceof Error && !(error instanceof DOMException)
        ? error.message
        : 'Хранилище недоступно. Можно экспортировать открытый мир в JSON.'
  } finally {
    busy.value = false
  }
}

async function refresh() {
  saves.value = await storage.listSaves()
}
onActivated(() => run(refresh))

function create() {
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
  }, 'Создан независимый мир. Сохраните его, чтобы открыть позже.')
}

function move() {
  const current = world.value
  const player = playerId.value
  const target = targetId.value
  if (!current || !player || !target) return
  run(() => {
    moveWorldPlayer(current, player, target)
    triggerRef(world)
    changed.value = true
  }, 'Клуб изменён только в открытом мире.')
}

function save(current: GameWorld) {
  run(async () => {
    await storage.saveGameWorld(current)
    changed.value = false
    await refresh()
  }, 'Мир сохранён в этом браузере.')
}

function load(id: WorldId) {
  run(async () => {
    activate(await storage.loadGameWorld(id))
  }, 'Мир загружен.')
}

function remove(id: WorldId) {
  if (!window.confirm('Удалить сохранение «' + id + '» из этого браузера?')) return
  run(async () => {
    await storage.deleteSave(id)
    if (world.value?.id === id) changed.value = true
    await refresh()
  }, 'Сохранение удалено.')
}

function download(current: GameWorld) {
  run(() => {
    const blob = new Blob([storage.exportGameWorld(current)], { type: 'application/json' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = current.id + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }, 'Файл JSON подготовлен для скачивания.')
}

function importFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  run(async () => {
    const next = await storage.importGameWorld(await file.text())
    activate(next)
    await refresh()
  }, 'Создана и открыта независимая копия мира.')
}
</script>

<template>
  <fieldset :disabled="busy" :aria-busy="busy">
    <form class="line" @submit.prevent="create">
      <label
        >Клуб
        <select v-model="clubId" required>
          <option v-for="item in clubs" :key="item.club.id" :value="item.club.id">
            {{ item.name }}
          </option>
        </select>
      </label>
      <label
        >Дата старта <input v-model="startDate" type="date" :min="season.startDate" required
      /></label>
      <label
        >Seed <input v-model.number="seed" type="number" min="0" max="4294967295" step="1" required
      /></label>
      <button class="primary" :disabled="!clubId">Создать мир</button>
    </form>
    <p v-if="status" :role="failed ? 'alert' : 'status'">{{ status }}</p>
    <template v-if="world">
      <div class="line heading">
        <h2>Открытый мир</h2>
        <span class="subtle">{{ world.id }}</span>
        <span v-if="changed" class="warning">Не сохранён</span>
        <button class="primary" @click="save(world)">Сохранить</button>
        <button @click="download(world)">Экспорт JSON</button>
      </div>
      <p>
        <template v-if="world.selectedClubId"
          >{{ db.getClubById(world.selectedClubId)?.name }} ·
        </template>
        {{ db.getSeason(world.currentSeasonId)?.displayName ?? world.currentSeasonId }} · Срез
        {{ displayDate(world.snapshotDate) }} · Игровая дата {{ displayDate(world.currentDate) }} ·
        Seed {{ world.seed }}
      </p>
      <form class="line" @submit.prevent="move">
        <label
          >Футболист
          <select v-model="playerId">
            <option v-for="player in world.players" :key="player.id" :value="player.id">
              {{ player.displayName }}
            </option>
          </select>
        </label>
        <span
          >Клуб в мире · <strong>{{ currentClub?.displayName ?? '—' }}</strong></span
        >
        <template v-if="targets.length">
          <label
            >Новый клуб
            <select v-model="targetId">
              <option v-for="club in targets" :key="club.id" :value="club.id">
                {{ club.displayName }}
              </option>
            </select>
          </label>
          <button :disabled="!targetId || !playerId">Изменить клуб</button>
        </template>
        <span v-else class="subtle">Для смены клуба нужен мир с двумя клубами.</span>
      </form>
    </template>
    <p v-else>
      Дата старта может отличаться от даты среза. Реальные переходы после среза не применяются.
    </p>
    <div class="line heading">
      <h2>Сохранения · {{ saves.length }}</h2>
      <button @click="run(refresh)">Обновить список</button>
      <button @click="upload?.click()">Импорт JSON</button>
      <input ref="upload" hidden type="file" accept=".json,application/json" @change="importFile" />
    </div>
    <div v-if="saves.length" class="grid-scroll">
      <table>
        <thead>
          <tr>
            <th>Мир</th>
            <th>Клуб</th>
            <th>Сезон</th>
            <th>Игровая дата</th>
            <th>Seed</th>
            <th>Сохранён</th>
            <th>Действия</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in saves" :key="item.id" :class="{ selected: world?.id === item.id }">
            <td>{{ item.id }}</td>
            <td>{{ item.selectedClubId ? db.getClubById(item.selectedClubId)?.name : '—' }}</td>
            <td>{{ db.getSeason(item.seasonId)?.displayName ?? item.seasonId }}</td>
            <td>{{ displayDate(item.currentDate) }}</td>
            <td>{{ item.seed }}</td>
            <td>{{ new Date(item.savedAt).toLocaleString('ru-RU') }}</td>
            <td class="actions">
              <button class="jump" @click="load(item.id)">Загрузить</button>
              <button class="jump danger" @click="remove(item.id)">Удалить</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else>Импорт создаёт новое сохранение. Исходные миры остаются без изменений.</p>
  </fieldset>
</template>

<style scoped>
fieldset {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: none;
}
input[type='number'] {
  width: 130px;
}
.actions {
  white-space: nowrap;
}
.actions button + button {
  margin-left: 14px;
}
</style>
