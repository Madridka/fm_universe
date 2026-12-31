<script setup lang="ts">
/** Сравнивает независимые срезы поверх профиля, сохраняя исходные фильтры и прокрутку. */
import { storeToRefs } from 'pinia'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import FootballImage from '@/components/football/FootballImage.vue'
import PlayerAvatar from '@/components/football/profile/PlayerAvatar.vue'
import PlayerRadarChart from '@/components/football/profile/PlayerRadarChart.vue'
import ScoreValue from '@/components/football/profile/ScoreValue.vue'

import { usePlayerAttributesStore } from '@/stores/football/playerAttributes'
import { usePlayerProfileStore } from '@/stores/football/playerProfile'

import { usePositionLabels } from '@/composables/usePositionLabels'

import { ratingPreview } from '@/components/football/attributes/indicator'
import { displayDate } from '@/components/football/display'
import { comparisonRows, participants } from '@/components/football/profile/comparison'
import { RATED_POSITIONS } from '@/football'
import { resolveClubCrest } from '@/football/integration/assets'

import type { Profile } from '@/components/football/profile/analysis'
import type { FootballDatabase, PlayingPosition } from '@/football'

const props = defineProps<{ db: FootballDatabase; ids: string[] }>()
const emit = defineEmits<{ change: [ids: string[]]; close: [] }>()
const store = usePlayerProfileStore()
const { mode } = storeToRefs(usePlayerAttributesStore())
const code = usePositionLabels()
const { t, locale } = useI18n()
const dialog = ref<HTMLDialogElement>()
const search = ref<HTMLInputElement>()
const players = computed(() => participants(props.ids).map(id => store.byId(id))
  .filter((p): p is Profile => !!p))
const position = ref<PlayingPosition>(players.value[0]?.primary ?? 'CM')
const hidden = ref<string[]>([])
const differences = ref(false)
const query = ref('')
const season = ref('')
const club = ref('')
const limit = ref(40)
const showInjuries = computed(() => !differences.value ||
  new Set(players.value.map(p => p.state.injuryState)).size > 1)
const slot = ref<number>()
const selecting = computed(() => players.value.length < 2 || slot.value !== undefined)
const candidates = computed(() => {
  const names = new Set(props.db.searchPlayers(query.value).map(p => p.id))
  return props.db.data.playerSnapshots.filter(row =>
    names.has(row.playerId) && !players.value.some(p => p.id === row.id) &&
    (!season.value || row.seasonId === season.value) &&
    (!club.value || props.db.getPlayerRegistration(row.playerId, row.effectiveFrom)?.clubId === club.value))
})
const options = computed(() => candidates.value.slice(0, limit.value).map(row => store.byId(row.id))
  .filter((p): p is Profile => !!p))
const table = computed(() => comparisonRows(players.value, mode.value, position.value))
const groups = computed(() => [...new Set(table.value.map(row => row.group))].map(group => ({
  group, rows: table.value.filter(row => row.group === group && (!differences.value || !row.equal)),
})).filter(section => section.rows.length))
const format = computed(() => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 2, signDisplay: 'exceptZero' }))

/** Заменяет выбранную колонку или добавляет новую до установленного лимита. */
const choose = (item: Profile) => {
  const ids = players.value.map(p => p.id)
  if (ids.includes(item.id)) return
  ids[slot.value ?? ids.length] = item.id
  emit('change', participants(ids))
  slot.value = undefined
  query.value = ''
  season.value = ''
  club.value = ''
  hidden.value = hidden.value.filter(id => ids.some(key => key === id))
}
/** Сначала закрывает выбор дополнительной колонки. */
const close = () => {
  if (slot.value !== undefined && players.value.length >= 2) slot.value = undefined
  else emit('close')
}
onMounted(() => {
  dialog.value?.showModal()
  search.value?.focus()
})
defineExpose({ focusSearch: () => search.value?.focus() })
</script>
<template>
  <dialog ref="dialog" class="fm-comparison" :class="{ choosing: selecting }"
    :aria-label="t('profile.compare')" @cancel.prevent="close">
    <div class="tw:mb-3 tw:flex tw:items-center tw:gap-3">
      <h2>{{ t(selecting ? 'profile.pick' : 'profile.comparison') }}</h2>
      <button class="tw:ml-auto" @click="close">{{ t('profile.back') }}</button>
    </div>
    <template v-if="selecting">
      <p v-if="players.length === 1">{{ players[0].player.displayName }} · {{ displayDate(players[0].date) }}</p>
      <div class="tw:flex tw:flex-wrap tw:gap-2">
        <input ref="search" v-model="query" type="search" :placeholder="t('football.findAPlayer')" :aria-label="t('football.findAPlayer')" />
        <select v-model="season" :aria-label="t('football.season')">
          <option value="">{{ t('football.seasons') }}</option>
          <option v-for="s in db.data.seasons" :key="s.id" :value="s.id">{{ s.displayName }}</option>
        </select>
        <select v-model="club" :aria-label="t('football.club')">
          <option value="">{{ t('football.allClubs') }}</option>
          <option v-for="c in db.data.clubs" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
      </div>
      <button v-for="p in options" :key="p.id" class="fm-row" @click="choose(p)">
        <PlayerAvatar :item="p" />
        <span>{{ p.player.displayName }} · {{ p.season }}
          <small>{{ p.team?.displayName ?? p.club?.name }} · {{ displayDate(p.date) }} · {{ code(p.primary) }}</small>
        </span>
        <ScoreValue :value="ratingPreview(p.assessment.currentRange, mode)" />
      </button>
      <button v-if="limit < candidates.length" @click="limit += 40">{{ t('football.showMore') }}</button>
      <p v-if="!options.length">{{ t('football.noPlayersMatchTheseFilters') }}</p>
    </template>
    <div v-else class="fm-compare-grid">
      <div class="tw:overflow-auto">
        <table>
          <thead>
            <tr>
              <th>
                <label>{{ t('player.position') }}
                  <select v-model="position">
                    <option v-for="id in RATED_POSITIONS" :key="id" :value="id">{{ code(id) }}</option>
                  </select>
                </label>
                <label class="tw:my-2 tw:block"><input v-model="differences" type="checkbox" /> {{ t('profile.differences') }}</label>
                <button v-if="players.length < 4" @click="slot = players.length">{{ t('profile.add') }}</button>
              </th>
              <th v-for="(p, i) in players" :key="p.id">
                <PlayerAvatar class="tw:mx-auto" :item="p" />
                <div :style="{ color: 'var(--series-' + i + ')' }">{{ p.player.displayName }}</div>
                <small v-if="p.club"><FootballImage :asset="resolveClubCrest(p.club, p.team)" crest />
                  {{ p.team?.displayName ?? p.club.name }}</small>
                <div>{{ p.season }} · {{ displayDate(p.date) }}</div>
                <span v-if="p.age !== undefined">{{ t('profile.years', p.age) }} · </span>
                {{ code(p.primary) }} <ScoreValue :value="ratingPreview(p.assessment.currentRange, mode)" />
                <div>
                  <button @click="slot = i">{{ t('profile.replace') }}</button>
                  <button :aria-label="t('profile.remove')" @click="emit('change', players.filter(row => row.id !== p.id).map(row => row.id))">×</button>
                </div>
              </th>
              <th v-if="players.length === 2">{{ t('profile.delta') }}</th>
            </tr>
          </thead>
          <tbody v-for="section in groups" :key="section.group">
            <tr><th :colspan="players.length + (players.length === 2 ? 2 : 1)">{{ t('attributes.categories.' + section.group) }}</th></tr>
            <tr v-for="row in section.rows" :key="row.id">
              <td>{{ row.group === 'positions' ? t('attributes.positions.' + row.id) : t('attributes.labels.' + row.id) }}
                <span v-if="row.equal">=</span>
                <span v-else-if="!row.best.some(Boolean) && row.tone !== 'neutral' && row.values.some(v => v.kind === 'range')" :title="t('profile.overlap')">≈</span>
              </td>
              <td v-for="(v, i) in row.values" :key="i" :class="{ best: row.best[i] }">
                <span v-if="v.kind === 'hidden'">—</span>
                <ScoreValue v-else :value="v" :tone="row.tone" :percent="row.percent" />
              </td>
              <td v-if="players.length === 2">{{ row.delta === undefined ? '—' : format.format(row.delta) }}</td>
            </tr>
          </tbody>
          <tbody v-if="showInjuries">
            <tr>
              <td>{{ t('attributes.labels.injuryState') }}</td>
              <td v-for="p in players" :key="p.id">{{ t('attributes.injuries.' + p.state.injuryState) }}</td>
              <td v-if="players.length === 2">—</td>
            </tr>
          </tbody>
        </table>
      </div>
      <aside class="tw:overflow-auto">
        <label v-for="(p, i) in players" :key="p.id" class="tw:block" :style="{ color: 'var(--series-' + i + ')' }">
          <input v-model="hidden" type="checkbox" :value="p.id" /> {{ t('profile.hide') }} {{ p.player.displayName }} · {{ displayDate(p.date) }}
        </label>
        <PlayerRadarChart :players="players" :hidden="hidden" />
      </aside>
    </div>
  </dialog>
</template>
<style scoped>
.fm-comparison { width: 94vw; max-height: 94vh; color: inherit; background: var(--fm-bg); border: 1px solid var(--line); border-radius: 8px; }
.fm-comparison::backdrop { background: #01070de0; }
.choosing { width: min(660px, 85vw); max-height: 76vh; }
.fm-compare-grid { display: grid; grid-template-columns: minmax(0, 1fr) 24%; gap: 16px; height: 80vh; }
table { width: 100%; border-spacing: 0; text-align: center; }
th, td { padding: 4px; border-bottom: 1px solid var(--line); }
thead { position: sticky; top: 0; background: var(--surface); }
tbody th, td:first-child { text-align: left; }
tbody th { background: var(--fm-raised); }
.best { background: #b9f52121; box-shadow: inset 3px 0 var(--accent); }
</style>
