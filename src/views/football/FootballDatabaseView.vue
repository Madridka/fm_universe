<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import PageLayout from '../../components/layout/PageLayout.vue'
import ClubTable from '../../components/football/ClubTable.vue'
import PlayerTable from '../../components/football/PlayerTable.vue'
import WorldPanel from '../../components/football/WorldPanel.vue'
import { clubsAtDate, displayDate, statusNames } from '../../components/football/display'
import { pages, ui } from '../../config/menuItems'
import {
  loadFootballDatabase,
  validateDatabase,
  type ClubId,
  type DatabaseSnapshot,
  type FootballDatabase,
  type SeasonId,
  type ValidationIssue,
} from '../../football'
import { useSettingsStore } from '../../stores/settings'
import './database.css'

defineEmits<{ help: [] }>()
const settings = useSettingsStore()
const tabs = {
  overview: 'Обзор',
  players: 'Футболисты',
  clubs: 'Клубы',
  seasons: 'Сезоны',
  worlds: 'Игровые миры',
  validation: 'Проверка данных',
}
type Tab = keyof typeof tabs
const tab = ref<Tab>('overview')
const players = ref<InstanceType<typeof PlayerTable>>()
const db = shallowRef<FootballDatabase>()
const error = ref('')
const point = shallowRef<DatabaseSnapshot>()
const clubId = ref<ClubId>()
const issues = shallowRef<ValidationIssue[]>([])
const severity = ref<ValidationIssue['severity'] | ''>('')
const levels = { ERROR: 'Ошибка', WARNING: 'Предупреждение', INFO: 'Сведения' }
const validationRuns = ref(0)
const issueLimit = ref(100)
const errors = computed(() => issues.value.filter((i) => i.severity === 'ERROR').length)
const warnings = computed(() => issues.value.filter((i) => i.severity === 'WARNING').length)
const filtered = computed(() =>
  issues.value.filter((i) => !severity.value || i.severity === severity.value),
)

const seasons = computed(() =>
  (db.value?.getAvailableSeasons() ?? [])
    .map((season) => ({
      ...season,
      points: db.value!.getAvailableStartPoints(season.id),
    }))
    .sort((a, b) => b.startDate.localeCompare(a.startDate)),
)
const season = computed(() => seasons.value.find((s) => s.id === point.value?.seasonId))
const seasonId = computed({
  get: () => season.value?.id,
  set: (id: SeasonId | undefined) => {
    point.value = seasons.value.find((s) => s.id === id)?.points[0]
  },
})
const clubs = computed(() =>
  point.value && db.value ? clubsAtDate(db.value, point.value.date) : [],
)
const selectedClub = computed(() => clubs.value.find(({ club }) => club.id === clubId.value))
const totals = computed(() => {
  const data = db.value!.data
  return {
    Футболисты: data.players.length,
    Клубы: data.clubs.length,
    Страны: data.countries.length,
    Соревнования: data.competitions.length,
    Сезоны: data.seasons.length,
    'Срезы составов': data.startPoints.length,
  }
})

function validate() {
  issueLimit.value = 100
  issues.value = validateDatabase(db.value!.data)
  validationRuns.value++
}

async function load() {
  error.value = ''
  try {
    db.value = await loadFootballDatabase()
    validate()
    if (errors.value) tab.value = 'validation'
    else point.value = seasons.value.find((s) => s.points.length)?.points[0]
  } catch {
    db.value = undefined
    error.value = 'Не удалось загрузить футбольную базу.'
  }
}

function moveTab(step: number) {
  const keys = Object.keys(tabs) as Tab[]
  tab.value = keys[(keys.indexOf(tab.value) + step + keys.length) % keys.length]
  document.getElementById('tab-' + tab.value)?.focus()
}

function showClub(id: ClubId) {
  clubId.value = id
  tab.value = 'clubs'
}

function showPoint(entry: DatabaseSnapshot) {
  point.value = entry
  tab.value = 'clubs'
}

async function search() {
  tab.value = 'players'
  await nextTick()
  players.value?.focusSearch()
}

function onKey(event: KeyboardEvent) {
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
  <PageLayout :title="pages.database" class="football-db">
    <div v-if="error" role="alert" class="line">
      {{ error }} <button @click="load">{{ ui.retry }}</button>
    </div>
    <p v-else-if="!db" role="status">Загрузка футбольной базы…</p>
    <template v-else>
      <div class="bar">
        <div
          role="tablist"
          :aria-label="pages.database"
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
        <div class="line">
          <button v-if="point" @click="search">
            Поиск игрока <kbd v-if="settings.interface.showHints">Ctrl + K</kbd>
          </button>
          <button aria-haspopup="dialog" @click="$emit('help')">
            {{ ui.help }} <kbd v-if="settings.interface.showHints">H</kbd>
          </button>
        </div>
      </div>
      <section id="football-panel" role="tabpanel" :aria-labelledby="'tab-' + tab">
        <template v-if="tab === 'overview'">
          <div class="line">
            <h2>Состав базы</h2>
            <span class="subtle"
              >Версия {{ db.data.contentVersion }} · Схема {{ db.data.schemaVersion }}</span
            >
          </div>
          <dl class="metrics">
            <div v-for="(count, label) in totals" :key="label">
              <dt>{{ label }}</dt>
              <dd>{{ count }}</dd>
            </div>
          </dl>
          <div class="line">
            <span>Состояний игроков · {{ db.data.playerSnapshots.length }}</span>
            <span>Состояний клубов · {{ db.data.clubSnapshots.length }}</span>
            <span>Регистраций · {{ db.data.registrations.length }}</span>
            <button
              class="jump"
              :class="{ warning: errors || warnings }"
              @click="tab = 'validation'"
            >
              Ошибок {{ errors }} · Предупреждений {{ warnings }} →
            </button>
          </div>
          <template v-if="point">
            <div class="line heading">
              <h2>Клубы на {{ displayDate(point.date) }}</h2>
              <button class="jump" @click="tab = 'seasons'">Выбрать другой срез →</button>
            </div>
            <p>{{ point.description }} · {{ point.coverage }}</p>
            <ClubTable :db="db" :clubs="clubs" @select="showClub" />
            <div class="line">
              <span class="subtle">Выберите клуб, чтобы открыть его состав на эту дату.</span>
              <button class="primary" @click="tab = 'worlds'">К созданию мира →</button>
            </div>
          </template>
        </template>

        <div v-else-if="tab === 'seasons'" class="grid-scroll">
          <table>
            <thead>
              <tr>
                <th>Сезон</th>
                <th>Дата среза</th>
                <th>Состояние</th>
                <th>Покрытие</th>
                <th>Данные</th>
                <th>Составы</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="item in seasons" :key="item.id">
                <tr v-if="!item.points.length">
                  <td>{{ item.displayName }}</td>
                  <td colspan="5">Срезов нет</td>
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
                  <td>{{ statusNames[entry.sourceMetadata.verificationStatus] }}</td>
                  <td>
                    <button class="jump" :disabled="!!errors" @click="showPoint(entry)">
                      Открыть →
                    </button>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>

        <template v-else-if="tab === 'validation'">
          <div class="line">
            <label
              >Уровень
              <select v-model="severity" @change="issueLimit = 100">
                <option value="">Все уровни</option>
                <option v-for="(label, code) in levels" :key="code" :value="code">
                  {{ code }} · {{ label }}
                </option>
              </select>
            </label>
            <span role="status"
              >Проверка № {{ validationRuns }} · Ошибок {{ errors }} · Предупреждений
              {{ warnings }} · Строк {{ filtered.length }}</span
            >
            <button class="primary" @click="validate">Проверить базу</button>
          </div>
          <div v-if="filtered.length" class="grid-scroll">
            <table>
              <thead>
                <tr>
                  <th>Уровень</th>
                  <th>Сущность</th>
                  <th>ID</th>
                  <th>Поле</th>
                  <th>Описание</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(item, index) in filtered.slice(0, issueLimit)" :key="index">
                  <td :class="item.severity">{{ levels[item.severity] }}</td>
                  <td>{{ item.entity }}</td>
                  <td>{{ item.id }}</td>
                  <td>{{ item.field }}</td>
                  <td>{{ item.message }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else>Нет сообщений выбранного уровня.</p>
          <button v-if="filtered.length > issueLimit" @click="issueLimit += 100">
            Показать ещё
          </button>
        </template>

        <template v-else-if="point && season">
          <div class="line">
            <label
              >Сезон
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
              >Срез составов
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
              <div class="line heading">
                <h2>{{ selectedClub.name }} · {{ displayDate(point.date) }}</h2>
                <button @click="clubId = undefined">
                  Закрыть состав <kbd v-if="settings.interface.showHints">Esc</kbd>
                </button>
              </div>
              <PlayerTable :db="db" :point="point" :clubs="clubs" :squad="selectedClub.squad" />
            </template>
            <p v-else-if="clubs.length">Выберите клуб, чтобы увидеть его состав.</p>
          </template>
        </template>
        <p v-else>
          {{
            errors
              ? 'В базе есть ошибки. Подробности на вкладке «Проверка данных».'
              : 'Нет доступных исторических срезов.'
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
