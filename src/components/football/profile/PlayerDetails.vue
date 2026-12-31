<script setup lang="ts">
/** Связывает вкладки профиля, исторические версии и выбор позиции на поле. */
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import FootballImage from '@/components/football/FootballImage.vue'
import PlayerAttributeGroup from '@/components/football/profile/PlayerAttributeGroup.vue'
import PlayerPositionMap from '@/components/football/profile/PlayerPositionMap.vue'
import PlayerProfileHeader from '@/components/football/profile/PlayerProfileHeader.vue'
import PlayerRadarChart from '@/components/football/profile/PlayerRadarChart.vue'
import ScoreValue from '@/components/football/profile/ScoreValue.vue'

import { usePlayerAttributesStore } from '@/stores/football/playerAttributes'
import { TABS, usePlayerProfileStore } from '@/stores/football/playerProfile'

import { usePositionLabels } from '@/composables/usePositionLabels'

import { ratingPreview } from '@/components/football/attributes/indicator'
import { displayDate } from '@/components/football/display'
import { levelOf, metrics, positionInfo } from '@/components/football/profile/analysis'
import { RATED_POSITIONS } from '@/football'
import { resolveClubCrest } from '@/football/integration/assets'

import type { Profile } from '@/components/football/profile/analysis'
import type { FootballDatabase, PlayingPosition } from '@/football'

const props = defineProps<{ item: Profile; db: FootballDatabase }>()
defineEmits<{ select: [item: Profile]; compare: [other?: Profile] }>()
const { t } = useI18n()
const code = usePositionLabels()
const store = usePlayerProfileStore()
const { tab, position } = storeToRefs(store)
const { mode } = storeToRefs(usePlayerAttributesStore())
const rows = computed(() => metrics(props.item, mode.value))
const keeper = computed(() => props.item.primary === 'GK')
const groups = computed(() => [keeper.value ? 'goalkeeper' : 'technical', 'physical', 'mental'])
const positions = computed(() => RATED_POSITIONS.map(id => positionInfo(props.item, id, mode.value)))
const active = computed(() => position.value ?? props.item.primary)
const available = computed(() => positions.value.filter(p =>
  p.position === props.item.primary || p.position === active.value ||
  (p.availability && p.availability !== 'UNFAMILIAR' && (p.familiarity ?? 100) >= 30),
).sort((a, b) => Number(b.position === props.item.primary) - Number(a.position === props.item.primary)))
const selected = computed(() => positions.value.find(p => p.position === active.value))
const important = computed(() => {
  const keys: readonly string[] = selected.value?.keys ?? []
  return rows.value.filter(r => keys.includes(r.id))
    .sort((a, b) => levelOf(b.estimate) - levelOf(a.estimate))
})
const history = computed(() => props.db.getPlayerSnapshots(props.item.player.id)
  .map(row => store.byId(row.id)).filter((row): row is Profile => !!row))
const styleGroups = {
  possession: ['holdBall', 'dribbleFrequency', 'oneTouchPlay', 'tempoPreference'],
  passing: ['riskTaking', 'switchPlay', 'throughBalls', 'crossFrequency'],
  attack: ['forwardRuns', 'longShotFrequency', 'shootingFrequency', 'cutInside'],
  movement: ['roaming', 'dropDeep', 'stayWide', 'coverTeammates'],
  pressure: ['pressingFrequency', 'tackleIntensity'],
}
const stateGroups = {
  fitness: ['energy', 'accumulatedFatigue', 'matchSharpness', 'physicalCondition', 'recentForm'],
  mental: ['morale', 'confidence', 'motivation', 'nervousness', 'frustration'],
  team: ['tacticalFamiliarity', 'roleFamiliarity', 'managerTrust'],
}
/** Переносит выбор маркера в детали, сохраняя исходное амплуа. */
const selectPosition = (id: PlayingPosition) => {
  position.value = id
  tab.value = 'positions'
}
</script>
<template>
  <article class="fm-center">
    <PlayerProfileHeader :key="item.id" :item="item" :db="db" @compare="$emit('compare')" />
    <nav class="fm-tabs">
      <button v-for="key in TABS" :key="key" :aria-pressed="key === tab" @click="tab = key">
        {{ t('profile.' + key) }}
      </button>
    </nav>
    <div class="fm-body">
      <template v-if="tab === 'abilities'">
        <div class="fm-columns">
          <PlayerAttributeGroup v-for="group in groups" :key="group"
            :title="t('attributes.categories.' + group)" :rows="rows.filter(r => r.group === group)" />
        </div>
        <div class="fm-columns two">
          <PlayerAttributeGroup :title="t('profile.state')" :injury="item.state.injuryState"
            :rows="rows.filter(r => r.group === 'currentState').slice(0, 6)" />
          <PlayerAttributeGroup :title="t('attributes.categories.specialSkills')"
            :rows="rows.filter(r => r.group === 'specialSkills').sort((a, b) => levelOf(b.estimate) - levelOf(a.estimate))" />
        </div>
        <details v-if="keeper">
          <summary>{{ t('attributes.categories.technical') }}</summary>
          <PlayerAttributeGroup :title="t('attributes.categories.technical')" :rows="rows.filter(r => r.group === 'technical')" />
        </details>
      </template>
      <div v-else-if="tab === 'style'" class="fm-columns two">
        <PlayerAttributeGroup v-for="(ids, key) in styleGroups" :key="key"
          :title="t('profile.' + key)" :rows="rows.filter(r => ids.includes(r.id))" />
      </div>
      <template v-else-if="tab === 'positions' && selected">
        <div class="tw:flex tw:flex-wrap tw:gap-2">
          <button v-for="p in positions" :key="p.position" :aria-pressed="active === p.position"
            :title="t('attributes.positions.' + p.position)" @click="selectPosition(p.position)">
            {{ code(p.position) }} <ScoreValue :value="p.estimate" />
          </button>
        </div>
        <h2>{{ t('attributes.positions.' + active) }}
          <span v-if="selected.availability"> · {{ t('attributeEditor.availability.' + selected.availability) }}</span></h2>
        <div v-if="selected.familiarity !== undefined">{{ t('attributeEditor.familiarity') }} · {{ Math.round(selected.familiarity) }}%</div>
        <div class="fm-columns two">
          <PlayerAttributeGroup :title="t('profile.strong')" :rows="important.slice(0, 4)" />
          <PlayerAttributeGroup :title="t('profile.weak')" :rows="important.slice(4)" />
        </div>
      </template>
      <template v-else-if="tab === 'state'">
        <div class="fm-columns">
          <PlayerAttributeGroup v-for="(ids, key) in stateGroups" :key="key" :title="t('profile.' + key)"
            :injury="key === 'fitness' ? item.state.injuryState : undefined" :rows="rows.filter(r => ids.includes(r.id))" />
        </div>
        <div v-if="mode === 'EXACT'" class="fm-panel tw:p-3">
          {{ t('attributeEditor.baseRange') }} <ScoreValue :value="ratingPreview(item.assessment.performanceRange, mode)" />
          · {{ t('attributeEditor.currentRange') }} <ScoreValue :value="ratingPreview(item.assessment.currentRange, mode)" />
          <p v-if="item.assessment.reasons.length">{{ t('profile.reasons') }}
            {{ item.assessment.reasons.map(id => t('attributes.labels.' + id)).join(', ') }}</p>
        </div>
      </template>
      <template v-else>
        <div v-if="mode === 'EXACT'" class="fm-panel tw:p-3">
          {{ t('profile.forecast') }}
          <ScoreValue :value="{ kind: 'range', min: item.profile.potential.estimatedMin, max: item.profile.potential.estimatedMax }" />
        </div>
        <div v-for="row in history" :key="row.id" class="fm-history">
          <button :aria-pressed="row.id === item.id" @click="$emit('select', row)">
            {{ row.season }} · {{ displayDate(row.date) }}
          </button>
          <span v-if="row.club"><FootballImage :asset="resolveClubCrest(row.club, row.team)" crest />
            {{ row.team?.displayName ?? row.club.name }}</span>
          <span v-if="row.age !== undefined">{{ t('profile.years', row.age) }}</span>
          {{ code(row.primary) }}
          <span v-if="row.registration?.shirtNumber">№ {{ row.registration.shirtNumber }}</span>
          <ScoreValue :value="ratingPreview(row.assessment.currentRange, mode)" />
          <button v-if="row.id !== item.id" @click="$emit('compare', row)">{{ t('profile.compareCurrent') }}</button>
        </div>
      </template>
    </div>
  </article>
  <aside class="fm-analysis">
    <PlayerPositionMap :items="available" :selected="active" @select="selectPosition" />
    <PlayerRadarChart :players="[item]" />
  </aside>
</template>
