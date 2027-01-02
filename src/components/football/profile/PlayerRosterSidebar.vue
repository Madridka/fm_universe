<script setup lang="ts">
/** Фильтрует выбранную дату и ограничивает количество видимых портретов. */
import { storeToRefs } from 'pinia'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import PlayerAvatar from '@/components/football/profile/PlayerAvatar.vue'
import ScoreValue from '@/components/football/profile/ScoreValue.vue'

import { useDatabaseStore } from '@/stores/football/database'
import { usePlayerAttributesStore } from '@/stores/football/playerAttributes'
import { emptyFilters, usePlayerProfileStore } from '@/stores/football/playerProfile'

import { useCountryNames } from '@/composables/useCountryNames'
import { usePositionLabels } from '@/composables/usePositionLabels'

import { ratingPreview } from '@/components/football/attributes/indicator'
import { RATED_POSITIONS, VISIBILITY_MODES } from '@/football'

import type { ClubRow } from '@/components/football/display'
import type { Profile } from '@/components/football/profile/analysis'
import type { FootballDatabase } from '@/football'

const props = defineProps<{ db: FootballDatabase; clubs: ClubRow[]; current?: Profile }>()
const emit = defineEmits<{ select: [item: Profile] }>()
const { t } = useI18n()
const code = usePositionLabels()
const countries = useCountryNames(props.db)
const { filters, filtered, offset, scroll, storageError } = storeToRefs(usePlayerProfileStore())
const { seasons, seasonId } = storeToRefs(useDatabaseStore())
const { mode } = storeToRefs(usePlayerAttributesStore())
const search = ref<HTMLInputElement>()
const list = ref<HTMLElement>()
const PAGE = 50
const rows = computed(() => filtered.value.slice(offset.value, offset.value + PAGE))
const fields = computed(() =>
  mode.value === 'DESCRIPTIVE'
    ? (['minAge', 'maxAge'] as const)
    : (['minAge', 'maxAge', 'minScore', 'maxScore'] as const),
)

/** Переносит фокус по строкам, подгружая следующую страницу перед переходом. */
const move = async (index: number) => {
  const target = offset.value + index
  if (target < 0 || target >= filtered.value.length) return
  offset.value = Math.floor(target / PAGE) * PAGE
  await nextTick()
  list.value?.querySelectorAll<HTMLButtonElement>('.fm-row')[target - offset.value]?.focus()
}
/** Делает выбранную запись видимой после перехода по ссылке или возврата. */
const reveal = async () => {
  const index = filtered.value.findIndex(row => row.id === props.current?.id)
  if (index < 0) return
  offset.value = Math.floor(index / PAGE) * PAGE
  await nextTick()
  list.value?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' })
}
watch(filtered, () => {
  offset.value = 0
})
watch([filtered, () => props.current?.id], reveal)
onMounted(() => {
  if (list.value) list.value.scrollTop = scroll.value
  void reveal()
})
defineExpose({ focusSearch: () => search.value?.focus() })
</script>
<template>
  <aside class="fm-roster">
    <div class="tw:grid tw:gap-2 tw:p-3">
      <h2>{{ t(filters.club ? 'profile.squad' : 'football.players') }}</h2>
      <input
        ref="search"
        v-model="filters.text"
        type="search"
        :placeholder="t('football.findAPlayer')"
        :aria-label="t('football.findAPlayer')"
        @keydown.down.prevent="move(0)"
        @keydown.enter.prevent="rows[0] && emit('select', rows[0])"
      />
      <label
        >{{ t('football.season') }}
        <select v-model="seasonId">
          <option v-for="s in seasons" :key="s.id" :disabled="!s.points.length" :value="s.id">
            {{ s.displayName }}
          </option>
        </select>
      </label>
      <label
        >{{ t('football.club') }}
        <select v-model="filters.club">
          <option value="">{{ t('football.allClubs') }}</option>
          <option v-for="c in clubs" :key="c.club.id" :value="c.club.id">{{ c.name }}</option>
        </select>
      </label>
      <details>
        <summary>{{ t('profile.filters') }}</summary>
        <label
          >{{ t('football.country') }}
          <select v-model="filters.country">
            <option value="">{{ t('football.allCountries') }}</option>
            <option v-for="[id, name] in countries" :key="id" :value="id">{{ name }}</option>
          </select>
        </label>
        <label
          >{{ t('football.competition') }}
          <select v-model="filters.competition">
            <option value="">{{ t('profile.all') }}</option>
            <option v-for="c in db.data.competitions" :key="c.id" :value="c.id">
              {{ c.name }}
            </option>
          </select>
        </label>
        <label
          >{{ t('player.position') }}
          <select v-model="filters.position">
            <option value="">{{ t('profile.all') }}</option>
            <option v-for="id in RATED_POSITIONS" :key="id" :value="id">{{ code(id) }}</option>
          </select>
        </label>
        <label v-for="field in fields" :key="field"
          >{{ t('profile.' + field) }}
          <input v-model="filters[field]" inputmode="numeric" pattern="[0-9]*" />
        </label>
        <label
          >{{ t('attributeEditor.visibility') }}
          <select v-model="mode">
            <option v-for="id in VISIBILITY_MODES" :key="id" :value="id">
              {{ t('attributes.modes.' + id) }}
            </option>
          </select>
        </label>
        <button @click="filters = emptyFilters()">{{ t('football.reset') }}</button>
      </details>
      <span>{{ t('football.playerCount', filtered.length) }}</span>
      <small v-if="storageError" role="alert">{{ t('profile.storage') }}</small>
    </div>
    <div ref="list" class="tw:overflow-y-auto tw:px-2" @scroll="scroll = list?.scrollTop ?? 0">
      <button v-if="offset" :aria-label="t('controls.previous')" @click="move(-1)">↑</button>
      <button
        v-for="(row, index) in rows"
        :key="row.id"
        class="fm-row"
        :aria-current="row.id === current?.id"
        @click="emit('select', row)"
        @keydown.up.prevent="move(index - 1)"
        @keydown.down.prevent="move(index + 1)"
      >
        <PlayerAvatar :item="row" />
        <span
          >{{ row.player.displayName }}
          <small :title="t('attributes.positions.' + row.primary)">{{ code(row.primary) }}</small>
        </span>
        <ScoreValue :value="ratingPreview(row.assessment.currentRange, mode)" />
      </button>
      <button v-if="filtered.length > offset + PAGE" @click="move(PAGE)">
        {{ t('football.showMore') }}
      </button>
    </div>
  </aside>
</template>
