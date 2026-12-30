<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type {
  ClubId,
  CountryId,
  DatabaseSnapshot,
  FootballDatabase,
  PlayerIdentity,
  PlayerRegistration,
} from '../../football'
import { resolvePlayerPhoto } from '../../football/integration/assets'
import { displayDate, statusNames, type ClubRow } from './display'
import FootballImage from './FootballImage.vue'

const props = defineProps<{
  db: FootballDatabase
  point: DatabaseSnapshot
  clubs: ClubRow[]
  squad?: PlayerRegistration[]
}>()

const { db } = props
const countries = new Map(db.data.countries.map((c) => [c.id, c.localizedNames?.ru ?? c.name]))
const search = ref<HTMLInputElement>()
const query = ref('')
const countryId = ref<CountryId | ''>('')
const clubId = ref<ClubId | ''>('')
const details = ref<HTMLDialogElement>()
const selected = ref<PlayerIdentity>()
const results = ref<HTMLTableElement>()
const limit = ref(50)

defineExpose({
  focusSearch() {
    search.value?.focus()
    search.value?.select()
  },
})

function clubName(row: PlayerRegistration | undefined, date: string) {
  if (row?.clubId) {
    const name =
      db.getClubSnapshot(row.clubId, date)?.displayName ?? db.getClubById(row.clubId)?.name
    return row.membershipType === 'LOAN' ? name + ' (аренда)' : name
  }
  if (row?.membershipType === 'FREE_AGENT') return 'Свободный агент'
  if (row?.membershipType === 'RETIRED') return 'Завершил карьеру'
  return '—'
}

function playerAt(player: PlayerIdentity, date: string) {
  const snapshot = db.getPlayerSnapshot(player.id, date)
  const registration = db.getPlayerRegistration(player.id, date)
  const source = snapshot?.sourceMetadata ?? registration?.sourceMetadata ?? db.data.sourceMetadata
  const seasonId = snapshot?.seasonId ?? registration?.seasonId
  return {
    player,
    date,
    season: seasonId && db.getSeason(seasonId)?.displayName,
    age: db.getPlayerAgeAtDate(player.id, date),
    club: clubName(registration, date),
    number: registration?.shirtNumber,
    position: snapshot?.primaryPosition ?? snapshot?.positions.join(', '),
    photo: resolvePlayerPhoto(player, snapshot),
    status: snapshot || registration ? statusNames[source.verificationStatus] : 'Вне среза',
    source,
  }
}

const registrations = computed(
  () => props.squad ?? props.clubs.find((c) => c.club.id === clubId.value)?.squad,
)
const available = computed(() => {
  if (registrations.value) return new Set(registrations.value.map((row) => row.playerId))
  const date = props.point.date
  return new Set(
    db.data.players
      .filter(
        (player) =>
          db.getPlayerSnapshot(player.id, date) || db.getPlayerRegistration(player.id, date),
      )
      .map((player) => player.id),
  )
})
const filtered = computed(() => {
  const allDates = query.value.trim() && !registrations.value
  const names = query.value.trim() ? db.searchPlayers(query.value) : db.data.players
  return names.filter(
    (player) =>
      (allDates || available.value.has(player.id)) &&
      (!countryId.value || player.nationalities.includes(countryId.value)),
  )
})
const rows = computed(() =>
  filtered.value.slice(0, limit.value).map((p) => playerAt(p, props.point.date)),
)
const history = computed(() => {
  const player = selected.value
  if (!player) return []
  const dates = new Set(db.getPlayerCareerHistory(player.id).map((r) => r.validFrom))
  for (const row of db.getPlayerSnapshots(player.id)) dates.add(row.effectiveFrom)
  return [...dates].sort().map((date) => playerAt(player, date))
})

watch(
  () => props.point.id,
  () => {
    if (!props.clubs.some((c) => c.club.id === clubId.value)) clubId.value = ''
  },
)
watch(filtered, () => {
  limit.value = 50
})

function clearFilters() {
  query.value = ''
  clubId.value = ''
  countryId.value = ''
}

function selectResult() {
  if (rows.value.length === 1) void open(rows.value[0].player)
  else results.value?.querySelector('button')?.focus()
}

async function open(player: PlayerIdentity) {
  selected.value = player
  await nextTick()
  details.value?.showModal()
}
</script>

<template>
  <div v-if="!props.squad" class="line">
    <label
      >Имя
      <input
        ref="search"
        v-model="query"
        type="search"
        placeholder="Найти игрока"
        @keydown.enter.prevent="selectResult"
      />
    </label>
    <label
      >Клуб
      <select v-model="clubId">
        <option value="">Все клубы</option>
        <option v-for="club in clubs" :key="club.club.id" :value="club.club.id">
          {{ club.name }}
        </option>
      </select>
    </label>
    <label
      >Страна
      <select v-model="countryId">
        <option value="">Все страны</option>
        <option v-for="[id, name] in countries" :key="id" :value="id">{{ name }}</option>
      </select>
    </label>
    <button v-if="query || clubId || countryId" @click="clearFilters">Сбросить</button>
    <span class="subtle" role="status">Найдено · {{ filtered.length }}</span>
  </div>
  <div v-if="rows.length" class="grid-scroll">
    <table ref="results" aria-label="Футболисты">
      <thead>
        <tr>
          <th>Футболист</th>
          <th>Возраст</th>
          <th>Страна</th>
          <th>Позиция</th>
          <th>Клуб</th>
          <th>Номер</th>
          <th>Данные</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.player.id" class="selectable" @click="open(row.player)">
          <td>
            <button class="record" aria-haspopup="dialog">
              <FootballImage :asset="row.photo" />{{ row.player.displayName }}
            </button>
          </td>
          <td>{{ row.age ?? '—' }}</td>
          <td>{{ row.player.nationalities.map((id) => countries.get(id)).join(', ') || '—' }}</td>
          <td>{{ row.position || '—' }}</td>
          <td>{{ row.club }}</td>
          <td>{{ row.number ?? '—' }}</td>
          <td :title="row.source.notes">{{ row.status }}</td>
        </tr>
      </tbody>
    </table>
  </div>
  <p v-else>По выбранным условиям футболистов нет.</p>
  <button v-if="limit < filtered.length" @click="limit += 50">Показать ещё</button>
  <p v-if="query && !clubId">
    Поиск по всей базе. Пометка «Вне среза» означает, что на выбранную дату данных нет.
  </p>
  <p v-else-if="rows.length">
    Выберите футболиста, чтобы посмотреть его историю. Прочерк означает, что данных нет.
  </p>
  <dialog
    ref="details"
    aria-labelledby="player-name"
    @click.self="details?.close()"
    @close="selected = undefined"
  >
    <article v-if="selected">
      <div class="line">
        <h2 id="player-name">{{ selected.displayName }}</h2>
        <button autofocus @click="details?.close()">Закрыть</button>
      </div>
      <p>
        {{ selected.fullName }} · Дата рождения {{ displayDate(selected.birthDate) }}
        <template v-if="selected.birthPlace"> · {{ selected.birthPlace }}</template>
      </p>
      <p v-if="selected.sourceMetadata?.notes">{{ selected.sourceMetadata.notes }}</p>
      <h3>Исторические состояния</h3>
      <div class="grid-scroll">
        <table>
          <thead>
            <tr>
              <th>Дата</th>
              <th>Сезон</th>
              <th>Клуб</th>
              <th>Возраст</th>
              <th>Позиция</th>
              <th>Номер</th>
              <th>Источник</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in history"
              :key="row.date"
              :class="{ selected: row.date === point.date }"
            >
              <td>{{ displayDate(row.date) }}</td>
              <td>{{ row.season }}</td>
              <td>{{ row.club }}</td>
              <td>{{ row.age ?? '—' }}</td>
              <td>{{ row.position || '—' }}</td>
              <td>{{ row.number ?? '—' }}</td>
              <td :title="row.source.notes">
                <a
                  v-if="row.source.sourceUrl"
                  :href="row.source.sourceUrl"
                  target="_blank"
                  rel="noreferrer"
                  >{{ row.source.sourceName }} ↗</a
                >
                <span v-else>{{ row.source.sourceName }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </article>
  </dialog>
</template>
