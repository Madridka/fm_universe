<script setup lang="ts">
/** Связывает исторический срез с вкладками базы, проверкой данных и игровыми мирами. */

import { storeToRefs } from 'pinia'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import ClubTable from '@/components/football/ClubTable.vue'
import DiagnosticNav from '@/components/football/DiagnosticNav.vue'
import FootballImage from '@/components/football/FootballImage.vue'
import PlayerTable from '@/components/football/PlayerTable.vue'
import WorldPanel from '@/components/football/WorldPanel.vue'
import FootballLayout from '@/components/layout/FootballLayout.vue'

import { useDatabaseStore } from '@/stores/football/database'
import { useSettingsStore } from '@/stores/settings'

import { clubsAtDate, displayDate, statusNames } from '@/components/football/display'
import { resolveFootballAsset } from '@/football/integration/assets'
import { translateLabel } from '@/i18n'

import { ui } from '@/config/menuItems'

import type { ClubId, DatabaseSnapshot, ValidationIssue } from '@/football'

import '@/views/football/database.css'

const { t, te, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const clubSearch = ref('')
const country = ref('')

defineEmits<{ help: [] }>()
const settings = useSettingsStore()
const sections = ['overview', 'clubs', 'competitions', 'seasons', 'worlds', 'validation']
const tab = computed({
  get: () => {
    const section = route.query.section
    if (section === 'validation' && !settings.developer.showTools) return 'overview'
    return typeof section === 'string' && sections.includes(section) ? section : 'overview'
  },
  set: (section: string) => {
    void router.push({ query: { section } })
  },
})

const database = useDatabaseStore()
const { db, point, issues, validationRuns, errors, warnings, seasons, season, failed } =
  storeToRefs(database)
const clubId = ref<ClubId>()
const severity = ref<ValidationIssue['severity'] | ''>('')
const levels = {
  get ERROR() {
    return t('football.error')
  },
  get WARNING() {
    return t('football.warning')
  },
  get INFO() {
    return t('football.information')
  },
}
const issueLimit = ref(100)
const filtered = computed(() =>
  issues.value.filter(i => !severity.value || i.severity === severity.value),
)

const clubs = computed(() =>
  point.value && db.value ? clubsAtDate(db.value, point.value.date) : [],
)
const visibleClubs = computed(() => {
  const names = new Set(db.value?.searchClubs(clubSearch.value).map(c => c.id))
  return clubs.value.filter(
    c => names.has(c.club.id) && (!country.value || c.club.countryId === country.value),
  )
})
const tournaments = computed(() => {
  const repository = db.value
  if (!repository || !point.value) return []
  return repository.data.competitions
    .filter(
      c =>
        repository.data.competitionSeasons.some(
          row => row.competitionId === c.id && row.seasonId === point.value?.seasonId,
        ) || clubs.value.some(row => row.snapshot.competitionIds.includes(c.id)),
    )
    .map(c => ({
      ...c,
      logo: resolveFootballAsset('competitions', c.logoAssetId),
      country: repository.data.countries.find(row => row.id === c.countryId),
      teams: clubs.value.filter(row => row.snapshot.competitionIds.includes(c.id)),
    }))
})
const selectedClub = computed(() => clubs.value.find(({ club }) => club.id === clubId.value))
/** Выбирает локализованное описание, сохраняя исходный текст для новых пакетов. */
const describe = (entry: DatabaseSnapshot) => {
  const key = 'profile.dates.' + entry.id.replaceAll('-', '_')
  return te(key) ? t(key) : entry.description
}
/** Считает доступный состав на саму дату, в том числе клубы без известных игроков. */
const coverage = (entry: DatabaseSnapshot) => {
  if (!db.value || locale.value === 'ru') return entry.coverage
  return clubsAtDate(db.value, entry.date)
    .map(
      row =>
        row.name +
        ' · ' +
        (row.squad.length ? t('football.playerCount', row.squad.length) : t('profile.clubOnly')),
    )
    .join(' / ')
}
/** Числа в сводке остаются компактными, а скринридер получает согласованное существительное. */
const totalLabel = (label: string, count: number) => {
  if (label === t('football.clubs')) return t('football.clubCount', count)
  if (label === t('football.seasons')) return t('football.seasonCount', count)
  if (label === t('football.players')) return t('football.playerCount', count)
  return undefined
}
const totals = computed<Record<string, number>>(() => {
  const data = db.value?.data
  if (!data) return {}
  return {
    [t('football.players')]: data.players.length,
    [t('football.clubs')]: data.clubs.length,
    [t('settings.countries')]: data.countries.length,
    [t('settings.competitions')]: data.competitions.length,
    [t('football.seasons')]: data.seasons.length,
    [t('football.squadSnapshots')]: data.startPoints.length,
  }
})

/** Обновляет результаты проверки базы. */
const validate = () => {
  issueLimit.value = 100
  database.validate()
}
/** Загружает данные текущего раздела. */
const load = async () => {
  await database.load()
  if (errors.value && settings.developer.showTools) tab.value = 'validation'
}
/** Переходит к составу выбранного клуба. */
const showClub = (id: ClubId) => {
  clubId.value = id
  tab.value = 'clubs'
}

/** Выбирает исторический срез и открывает клубы. */
const showPoint = (entry: DatabaseSnapshot) => {
  point.value = entry
  tab.value = 'clubs'
}

/** Открывает поиск и передаёт фокус полю. */
const search = () => router.push({ name: 'football-players', query: { search: '1' } })

/** Передаёт нажатие клавиши активному контексту. */
const onKey = (event: KeyboardEvent) => {
  if (event.defaultPrevented || event.isComposing || document.querySelector('dialog[open]')) return
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)
    return
  if (
    event.ctrlKey &&
    !event.altKey &&
    !event.shiftKey &&
    !event.metaKey &&
    event.code === 'KeyK' &&
    point.value
  ) {
    event.preventDefault()
    void search()
  }
  if (
    event.code === 'Escape' &&
    tab.value === 'clubs' &&
    selectedClub.value &&
    !(event.target instanceof HTMLSelectElement)
  ) {
    event.preventDefault()
    clubId.value = undefined
  }
}

onMounted(() => {
  void load()
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <FootballLayout :active="tab" @help="$emit('help')" @search="search">
    <div class="football-db">
      <div
        v-if="failed"
        role="alert"
        class="line tw:my-2.5 tw:flex tw:flex-wrap tw:items-center tw:gap-x-5 tw:gap-y-2.5"
      >
        {{ t('football.couldNotLoadTheFootballDatabase') }}
        <button @click="load">{{ translateLabel(ui.retry) }}</button>
      </div>
      <p v-else-if="!db" role="status">{{ t('football.loadingFootballDatabase') }}</p>
      <template v-else>
        <section id="football-panel">
          <template v-if="tab === 'overview'">
            <div
              class="line tw:my-2.5 tw:flex tw:flex-wrap tw:items-center tw:gap-x-5 tw:gap-y-2.5"
            >
              <h2>{{ t('football.databaseContents') }}</h2>
              <span v-if="settings.developer.showTools" class="subtle"
                >{{ t('football.version') }} {{ db.data.contentVersion }} {{ t('football.schema') }}
                {{ db.data.schemaVersion }}</span
              >
            </div>
            <dl class="metrics">
              <div v-for="(count, label) in totals" :key="label">
                <dt>{{ label }}</dt>
                <dd :aria-label="totalLabel(String(label), count)">{{ count }}</dd>
              </div>
            </dl>
            <div
              class="line tw:my-2.5 tw:flex tw:flex-wrap tw:items-center tw:gap-x-5 tw:gap-y-2.5"
            >
              <span>{{ t('football.playerSnapshots') }} {{ db.data.playerSnapshots.length }}</span>
              <span>{{ t('football.clubSnapshots') }} {{ db.data.clubSnapshots.length }}</span>
              <span>{{ t('football.registrations') }} {{ db.data.registrations.length }}</span>
              <button
                v-if="settings.developer.showTools"
                class="jump"
                :class="{ warning: errors || warnings }"
                @click="tab = 'validation'"
              >
                {{ t('football.validationSummary', { errors, warnings }) }}
              </button>
            </div>
            <template v-if="point">
              <div
                class="line heading tw:my-2.5 tw:flex tw:flex-wrap tw:items-center tw:gap-x-5 tw:gap-y-2.5"
              >
                <h2>{{ t('football.clubsAt', { date: displayDate(point.date) }) }}</h2>
                <button class="jump" @click="tab = 'seasons'">
                  {{ t('football.chooseAnotherSnapshot') }}
                </button>
              </div>
              <p>{{ describe(point) }} · {{ coverage(point) }}</p>
              <ClubTable :db="db" :clubs="clubs" @select="showClub" />
              <div
                class="line tw:my-2.5 tw:flex tw:flex-wrap tw:items-center tw:gap-x-5 tw:gap-y-2.5"
              >
                <span class="subtle">{{ t('football.selectAClubToOpenIts') }}</span>
                <button class="primary" @click="tab = 'worlds'">
                  {{ t('football.createAWorld') }}
                </button>
              </div>
            </template>
          </template>

          <div v-else-if="tab === 'seasons'" class="grid-scroll tw:my-3 tw:overflow-auto">
            <table class="tw:w-full tw:text-left tw:text-control">
              <thead>
                <tr>
                  <th>{{ t('football.season') }}</th>
                  <th>{{ t('football.snapshotDate') }}</th>
                  <th>{{ t('animation.state') }}</th>
                  <th>{{ t('football.coverage') }}</th>
                  <th>{{ t('football.data') }}</th>
                  <th>{{ t('football.squads') }}</th>
                </tr>
              </thead>
              <tbody>
                <template v-for="item in seasons" :key="item.id">
                  <tr v-if="!item.points.length">
                    <td>{{ item.displayName }}</td>
                    <td colspan="5">{{ t('football.noSnapshots') }}</td>
                  </tr>
                  <tr
                    v-for="entry in item.points"
                    :key="entry.id"
                    :class="{ selected: entry.id === point?.id }"
                  >
                    <td>{{ item.displayName }}</td>
                    <td>{{ displayDate(entry.date) }}</td>
                    <td>{{ describe(entry) }}</td>
                    <td>{{ coverage(entry) }}</td>
                    <td>
                      {{ translateLabel(statusNames[entry.sourceMetadata.verificationStatus]) }}
                    </td>
                    <td>
                      <button class="jump" :disabled="!!errors" @click="showPoint(entry)">
                        {{ t('football.open') }}
                      </button>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>

          <template v-else-if="tab === 'validation' && settings.developer.showTools">
            <DiagnosticNav active="validation" class="tw:mb-4" />
            <details>
              <summary>{{ t('football.source') }}</summary>
              <PlayerTable v-if="point" :db="db" :clubs="clubs" :point="point" />
            </details>
            <div
              class="line tw:my-2.5 tw:flex tw:flex-wrap tw:items-center tw:gap-x-5 tw:gap-y-2.5"
            >
              <label
                >{{ t('football.severity') }}
                <select v-model="severity" @change="issueLimit = 100">
                  <option value="">{{ t('football.allLevels') }}</option>
                  <option v-for="(label, code) in levels" :key="code" :value="code">
                    {{ code }} · {{ label }}
                  </option>
                </select>
              </label>
              <span role="status"
                >{{ t('football.validationNo') }} {{ validationRuns }} {{ t('football.errorsAlt') }}
                {{ errors }} {{ t('football.warnings') }} {{ warnings }} {{ t('football.rows') }}
                {{ filtered.length }}</span
              >
              <button class="primary" @click="validate">
                {{ t('football.validateDatabase') }}
              </button>
            </div>
            <div v-if="filtered.length" class="grid-scroll tw:my-3 tw:overflow-auto">
              <table class="tw:w-full tw:text-left tw:text-control">
                <thead>
                  <tr>
                    <th>{{ t('football.severity') }}</th>
                    <th>{{ t('football.entity') }}</th>
                    <th>{{ t('profile.id') }}</th>
                    <th>{{ t('football.field') }}</th>
                    <th>{{ t('football.description') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(item, index) in filtered.slice(0, issueLimit)" :key="index">
                    <td :class="item.severity">{{ levels[item.severity] }}</td>
                    <td>{{ item.entity }}</td>
                    <td>{{ item.id }}</td>
                    <td>{{ item.field }}</td>
                    <td>
                      {{
                        item.code ? t('validation.' + item.code, item.params ?? {}) : item.message
                      }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-else>{{ t('football.noMessagesAtThisLevel') }}</p>
            <button v-if="filtered.length > issueLimit" @click="issueLimit += 100">
              {{ t('football.showMore') }}
            </button>
          </template>

          <template v-else-if="point && season">
            <h2>{{ season.displayName }} · {{ displayDate(point.date) }}</h2>
            <template v-if="tab === 'competitions'">
              <section v-for="c in tournaments" :key="c.id" class="fm-panel tw:my-3 tw:p-3">
                <h3>
                  <FootballImage v-if="c.logo" :asset="{ path: c.logo, fallback: '' }" crest />
                  {{ c.localizedNames?.[locale] ?? c.name }} · {{ t('profile.types.' + c.type) }}
                  {{ c.country?.localizedNames?.[locale] ?? c.country?.name }}
                </h3>
                <button
                  v-for="team in c.teams"
                  :key="team.club.id"
                  class="jump tw:mr-3"
                  @click="showClub(team.club.id)"
                >
                  {{ team.name }}
                </button>
                <p v-if="!c.teams.length">{{ t('football.noClubDataForThisDate') }}</p>
              </section>
            </template>
            <template v-else-if="tab === 'clubs'">
              <div class="line tw:my-3 tw:flex tw:gap-2">
                <input
                  v-model="clubSearch"
                  type="search"
                  :placeholder="t('profile.clubSearch')"
                  :aria-label="t('profile.clubSearch')"
                />
                <select v-model="country" :aria-label="t('football.country')">
                  <option value="">{{ t('football.allCountries') }}</option>
                  <option v-for="c in db.data.countries" :key="c.id" :value="c.id">
                    {{ c.localizedNames?.[locale] ?? c.name }}
                  </option>
                </select>
              </div>
              <ClubTable :db="db" :clubs="visibleClubs" :selected-id="clubId" @select="showClub" />
              <template v-if="selectedClub">
                <div
                  class="line heading tw:my-2.5 tw:flex tw:flex-wrap tw:items-center tw:gap-x-5 tw:gap-y-2.5"
                >
                  <h2>{{ selectedClub.name }} · {{ displayDate(point.date) }}</h2>
                  <button @click="clubId = undefined">
                    {{ t('football.closeSquad') }}
                    <kbd v-if="settings.interface.showHints">Esc</kbd>
                  </button>
                </div>
                <div v-for="row in selectedClub.squad" :key="row.id">
                  <RouterLink
                    class="jump"
                    :to="{
                      name: 'football-players',
                      params: { playerId: row.playerId },
                      query: { club: selectedClub.club.id, point: point.id },
                    }"
                  >
                    {{ row.shirtNumber }} {{ db.getPlayerById(row.playerId)?.displayName }}
                  </RouterLink>
                </div>
              </template>
              <p v-else-if="clubs.length">{{ t('football.selectAClubToViewIts') }}</p>
            </template>
          </template>
          <p v-else>
            {{
              errors
                ? t('football.theDatabaseContainsErrorsSeeData')
                : t('football.noHistoricalSnapshotsAvailable')
            }}
          </p>

          <KeepAlive>
            <WorldPanel
              v-if="tab === 'worlds' && point && season"
              :db="db"
              :season="season"
              :point="point"
              :clubs="clubs"
            />
          </KeepAlive>
        </section>
      </template>
    </div>
  </FootballLayout>
</template>
