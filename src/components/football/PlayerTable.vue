<script setup lang="ts">
/** Фильтрует футболистов и открывает историю выбранного игрока. */

import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import FootballImage from '@/components/football/FootballImage.vue'

import { useCountryNames } from '@/composables/useCountryNames'
import { usePositionLabels } from '@/composables/usePositionLabels'

import { displayDate, statusNames } from '@/components/football/display'
import { normalizePosition } from '@/football/domain/ratings'
import { resolvePlayerPhoto } from '@/football/integration/assets'
import { translateLabel } from '@/i18n'

import type { ClubRow } from '@/components/football/display'
import type {
  ClubId,
  CountryId,
  DatabaseSnapshot,
  FootballDatabase,
  PlayerIdentity,
  PlayerRegistration,
} from '@/football'

/** Открывает выбранную запись. */
const open = async (player: PlayerIdentity) => {
  selected.value = player
  await nextTick()
  details.value?.showModal()
}

const { t } = useI18n()

const props = defineProps<{
  db: FootballDatabase
  point: DatabaseSnapshot
  clubs: ClubRow[]
  squad?: PlayerRegistration[]
}>()

const { db } = props
const abbreviation = usePositionLabels()
const countries = useCountryNames(db)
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

/** Определяет название клуба с учётом регистрации. */
const clubName = (row: PlayerRegistration | undefined, date: string) => {
  if (row?.clubId) {
    const name =
      db.getClubSnapshot(row.clubId, date)?.displayName ?? db.getClubById(row.clubId)?.name
    return row.membershipType === 'LOAN' && name ? t('football.loan', { name }) : name
  }
  if (row?.membershipType === 'FREE_AGENT') return t('football.freeAgent')
  if (row?.membershipType === 'RETIRED') return t('football.retired')
  return '—'
}

/** Собирает строку игрока на дату с регистрацией и источником. */
const playerAt = (player: PlayerIdentity, date: string) => {
  const snapshot = db.getPlayerSnapshot(player.id, date)
  const position = normalizePosition(snapshot?.primaryPosition)
  const registration = db.getPlayerRegistration(player.id, date)
  const source = snapshot?.sourceMetadata ?? registration?.sourceMetadata ?? db.data.sourceMetadata
  const seasonId = snapshot?.seasonId ?? registration?.seasonId
  return {
    player,
    date,
    snapshotId: snapshot?.id,
    season: seasonId && db.getSeason(seasonId)?.displayName,
    age: db.getPlayerAgeAtDate(player.id, date),
    club: clubName(registration, date),
    number: registration?.shirtNumber,
    position: position ? abbreviation(position) : snapshot?.positions.join(', '),
    photo: resolvePlayerPhoto(player, snapshot),
    status:
      snapshot || registration
        ? translateLabel(statusNames[source.verificationStatus])
        : t('football.outsideSnapshot'),
    source,
  }
}

const registrations = computed(
  () => props.squad ?? props.clubs.find(c => c.club.id === clubId.value)?.squad,
)
const available = computed(() => {
  if (registrations.value) return new Set(registrations.value.map(row => row.playerId))
  const date = props.point.date
  return new Set(
    db.data.players
      .filter(
        player =>
          db.getPlayerSnapshot(player.id, date) || db.getPlayerRegistration(player.id, date),
      )
      .map(player => player.id),
  )
})
/** Текстовый поиск охватывает все даты, пока пользователь не ограничил состав клубом. */
const filtered = computed(() => {
  const allDates = query.value.trim() && !registrations.value
  const names = query.value.trim() ? db.searchPlayers(query.value) : db.data.players
  return names.filter(
    player =>
      (allDates || available.value.has(player.id)) &&
      (!countryId.value || player.nationalities.includes(countryId.value)),
  )
})
const rows = computed(() =>
  filtered.value.slice(0, limit.value).map(p => playerAt(p, props.point.date)),
)
const history = computed(() => {
  const player = selected.value
  if (!player) return []
  const dates = new Set(db.getPlayerCareerHistory(player.id).map(r => r.validFrom))
  for (const row of db.getPlayerSnapshots(player.id)) dates.add(row.effectiveFrom)
  return [...dates].sort().map(date => playerAt(player, date))
})

watch(
  () => props.point.id,
  () => {
    if (!props.clubs.some(c => c.club.id === clubId.value)) clubId.value = ''
  },
)
watch(filtered, () => {
  limit.value = 50
})

/** Сбрасывает поиск и фильтры. */
const clearFilters = () => {
  query.value = ''
  clubId.value = ''
  countryId.value = ''
}

/** Открывает единственный результат или фокусирует список. */
const selectResult = () => {
  if (rows.value.length === 1) void open(rows.value[0].player)
  else results.value?.querySelector('button')?.focus()
}
</script>

<template>
  <div
    v-if="!props.squad"
    class="line tw:my-2.5 tw:flex tw:flex-wrap tw:items-center tw:gap-x-5 tw:gap-y-2.5"
  >
    <label
      >{{ t('player.firstName') }}
      <input
        ref="search"
        v-model="query"
        type="search"
        :placeholder="t('football.findAPlayer')"
        @keydown.enter.prevent="selectResult"
      />
    </label>
    <label
      >{{ t('football.club') }}
      <select v-model="clubId">
        <option value="">{{ t('football.allClubs') }}</option>
        <option v-for="club in clubs" :key="club.club.id" :value="club.club.id">
          {{ club.name }}
        </option>
      </select>
    </label>
    <label
      >{{ t('football.country') }}
      <select v-model="countryId">
        <option value="">{{ t('football.allCountries') }}</option>
        <option v-for="[id, name] in countries" :key="id" :value="id">{{ name }}</option>
      </select>
    </label>
    <button v-if="query || clubId || countryId" @click="clearFilters">
      {{ t('football.reset') }}
    </button>
    <span class="subtle" role="status">{{ t('football.playerCount', filtered.length) }}</span>
  </div>
  <div v-if="rows.length" class="grid-scroll tw:my-3 tw:overflow-auto">
    <table
      class="tw:w-full tw:text-left tw:text-control"
      ref="results"
      :aria-label="t('football.players')"
    >
      <thead>
        <tr>
          <th>{{ t('football.player') }}</th>
          <th>{{ t('football.age') }}</th>
          <th>{{ t('football.country') }}</th>
          <th>{{ t('player.position') }}</th>
          <th>{{ t('football.club') }}</th>
          <th>{{ t('player.number') }}</th>
          <th>{{ t('football.data') }}</th>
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
          <td>{{ row.player.nationalities.map(id => countries.get(id)).join(', ') || '—' }}</td>
          <td>{{ row.position || '—' }}</td>
          <td>{{ row.club }}</td>
          <td>{{ row.number ?? '—' }}</td>
          <td :title="row.source.notes">{{ row.status }}</td>
        </tr>
      </tbody>
    </table>
  </div>
  <p v-else>{{ t('football.noPlayersMatchTheseFilters') }}</p>
  <button v-if="limit < filtered.length" @click="limit += 50">{{ t('football.showMore') }}</button>
  <p v-if="query && !clubId">
    {{ t('football.searchCoversTheEntireDatabaseOutside') }}
  </p>
  <p v-else-if="rows.length">
    {{ t('football.selectAPlayerToViewTheir') }}
  </p>
  <dialog
    ref="details"
    aria-labelledby="player-name"
    @click.self="details?.close()"
    @close="selected = undefined"
  >
    <article v-if="selected">
      <div class="line tw:my-2.5 tw:flex tw:flex-wrap tw:items-center tw:gap-x-5 tw:gap-y-2.5">
        <h2 id="player-name">{{ selected.displayName }}</h2>
        <button autofocus @click="details?.close()">{{ t('editor.close') }}</button>
      </div>
      <p>
        {{ selected.fullName }} {{ t('football.dateOfBirth') }}
        {{ displayDate(selected.birthDate) }}
        <template v-if="selected.birthPlace"> · {{ selected.birthPlace }}</template>
      </p>
      <p v-if="selected.sourceMetadata?.notes">{{ selected.sourceMetadata.notes }}</p>
      <h3>{{ t('football.historicalRecords') }}</h3>
      <div class="grid-scroll tw:my-3 tw:overflow-auto">
        <table class="tw:w-full tw:text-left tw:text-control">
          <thead>
            <tr>
              <th>{{ t('football.date') }}</th>
              <th>{{ t('football.season') }}</th>
              <th>{{ t('football.club') }}</th>
              <th>{{ t('football.age') }}</th>
              <th>{{ t('player.position') }}</th>
              <th>{{ t('player.number') }}</th>
              <th>{{ t('football.source') }}</th>
              <th>{{ t('attributeEditor.title') }}</th>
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
              <td>
                <RouterLink
                  v-if="row.snapshotId"
                  :to="{ name: 'player-attributes', query: { snapshot: row.snapshotId } }"
                >
                  {{ t('football.open') }}
                </RouterLink>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </article>
  </dialog>
</template>
