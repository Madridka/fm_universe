<script setup lang="ts">
/** Связывает исторический срез с вкладками базы, проверкой данных и игровыми мирами. */

import { storeToRefs } from 'pinia'
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import ClubTable from '@/components/football/ClubTable.vue'
import PlayerTable from '@/components/football/PlayerTable.vue'
import WorldPanel from '@/components/football/WorldPanel.vue'
import PageLayout from '@/components/layout/PageLayout.vue'

import { useDatabaseStore } from '@/stores/football/database'
import { useSettingsStore } from '@/stores/settings'

import { clubsAtDate, displayDate, statusNames } from '@/components/football/display'
import { translateLabel } from '@/i18n'

import { pages, ui } from '@/config/menuItems'

import type { ClubId, DatabaseSnapshot, ValidationIssue } from '@/football'

import '@/views/football/database.css'

const { t } = useI18n()

defineEmits<{ help: [] }>()
const settings = useSettingsStore()
const tabs = {
  get overview() {
    return t('football.overview')
  },
  get players() {
    return t('football.players')
  },
  get clubs() {
    return t('football.clubs')
  },
  get seasons() {
    return t('football.seasons')
  },
  get worlds() {
    return t('football.gameWorlds')
  },
  get validation() {
    return t('football.dataValidation')
  },
}
type Tab = keyof typeof tabs
const tab = ref<Tab>('overview')
const players = ref<InstanceType<typeof PlayerTable>>()

const database = useDatabaseStore()
const { db, point, issues, validationRuns, errors, warnings, seasons, season, seasonId, failed } =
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
const selectedClub = computed(() => clubs.value.find(({ club }) => club.id === clubId.value))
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
  if (errors.value) tab.value = 'validation'
}
/** Циклически переключает вкладку и переносит фокус. */
const moveTab = (step: number) => {
  const keys = Object.keys(tabs) as Tab[]
  tab.value = keys[(keys.indexOf(tab.value) + step + keys.length) % keys.length]
  document.getElementById('tab-' + tab.value)?.focus()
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
const search = async () => {
  tab.value = 'players'
  await nextTick()
  players.value?.focusSearch()
}

/** Передаёт нажатие клавиши активному контексту. */
const onKey = (event: KeyboardEvent) => {
  if (event.defaultPrevented || event.isComposing || document.querySelector('dialog[open]')) return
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
  <PageLayout :title="translateLabel(pages.database)" class="football-db">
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
      <div class="bar tw:mb-4.5 tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-2.5">
        <div
          role="tablist"
          :aria-label="translateLabel(pages.database)"
          @keydown.left.exact.prevent="moveTab(-1)"
          @keydown.right.exact.prevent="moveTab(1)"
        >
          <button
            v-for="(label, name) in tabs"
            :id="'tab-' + name"
            :key="name"
            role="tab"
            :aria-selected="tab === name"
            :tabindex="tab === name ? 0 : -1"
            aria-controls="football-panel"
            @click="tab = name"
          >
            {{ label }}
          </button>
        </div>
        <div class="line tw:my-2.5 tw:flex tw:flex-wrap tw:items-center tw:gap-x-5 tw:gap-y-2.5">
          <RouterLink v-if="point" class="jump" :to="{ name: 'player-attributes' }">
            {{ t('attributeEditor.title') }}
          </RouterLink>
          <button v-if="point" @click="search">
            {{ t('controls.playerSearch') }} <kbd v-if="settings.interface.showHints">Ctrl + K</kbd>
          </button>
          <button aria-haspopup="dialog" @click="$emit('help')">
            {{ translateLabel(ui.help) }} <kbd v-if="settings.interface.showHints">H</kbd>
          </button>
        </div>
      </div>
      <section id="football-panel" role="tabpanel" :aria-labelledby="'tab-' + tab">
        <template v-if="tab === 'overview'">
          <div class="line tw:my-2.5 tw:flex tw:flex-wrap tw:items-center tw:gap-x-5 tw:gap-y-2.5">
            <h2>{{ t('football.databaseContents') }}</h2>
            <span class="subtle"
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
          <div class="line tw:my-2.5 tw:flex tw:flex-wrap tw:items-center tw:gap-x-5 tw:gap-y-2.5">
            <span>{{ t('football.playerSnapshots') }} {{ db.data.playerSnapshots.length }}</span>
            <span>{{ t('football.clubSnapshots') }} {{ db.data.clubSnapshots.length }}</span>
            <span>{{ t('football.registrations') }} {{ db.data.registrations.length }}</span>
            <button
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
            <p>{{ point.description }} · {{ point.coverage }}</p>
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
                  <td>{{ entry.description }}</td>
                  <td>{{ entry.coverage }}</td>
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

        <template v-else-if="tab === 'validation'">
          <div class="line tw:my-2.5 tw:flex tw:flex-wrap tw:items-center tw:gap-x-5 tw:gap-y-2.5">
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
            <button class="primary" @click="validate">{{ t('football.validateDatabase') }}</button>
          </div>
          <div v-if="filtered.length" class="grid-scroll tw:my-3 tw:overflow-auto">
            <table class="tw:w-full tw:text-left tw:text-control">
              <thead>
                <tr>
                  <th>{{ t('football.severity') }}</th>
                  <th>{{ t('football.entity') }}</th>
                  <th>ID</th>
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
                    {{ item.code ? t('validation.' + item.code, item.params ?? {}) : item.message }}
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
          <div class="line tw:my-2.5 tw:flex tw:flex-wrap tw:items-center tw:gap-x-5 tw:gap-y-2.5">
            <label
              >{{ t('football.season') }}
              <select v-model="seasonId">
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
            <label
              >{{ t('football.squadSnapshot') }}
              <select v-model="point">
                <option v-for="entry in season.points" :key="entry.id" :value="entry">
                  {{ displayDate(entry.date) }} · {{ entry.description }}
                </option>
              </select>
            </label>
            <span class="subtle">{{ point.coverage }}</span>
          </div>
          <PlayerTable
            v-if="tab === 'players'"
            ref="players"
            :db="db"
            :point="point"
            :clubs="clubs"
          />
          <template v-else-if="tab === 'clubs'">
            <ClubTable :db="db" :clubs="clubs" :selected-id="clubId" @select="showClub" />
            <template v-if="selectedClub">
              <div
                class="line heading tw:my-2.5 tw:flex tw:flex-wrap tw:items-center tw:gap-x-5 tw:gap-y-2.5"
              >
                <h2>{{ selectedClub.name }} · {{ displayDate(point.date) }}</h2>
                <button @click="clubId = undefined">
                  {{ t('football.closeSquad') }} <kbd v-if="settings.interface.showHints">Esc</kbd>
                </button>
              </div>
              <PlayerTable :db="db" :point="point" :clubs="clubs" :squad="selectedClub.squad" />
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
  </PageLayout>
</template>
