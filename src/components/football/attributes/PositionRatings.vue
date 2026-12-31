<script setup lang="ts">
/** Группирует позиции и раскрывает расчёт только при разрешённом доступе к точным оценкам. */

import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import ScoreValue from '@/components/football/profile/ScoreValue.vue'

import { usePlayerAttributesStore } from '@/stores/football/playerAttributes'

import { usePositionLabels } from '@/composables/usePositionLabels'
import { useRatingDisplay } from '@/composables/useRatingDisplay'

import { attributeColor, ratingPreview } from '@/components/football/attributes/indicator'
import { ATTRIBUTES, createCurrentState } from '@/football/domain/attributes'
import { getRatingBreakdown, RATING_GROUPS, RATING_VERSION } from '@/football/domain/ratings'

import type { PositionAvailability } from '@/football/domain/ratings'

const POSITION_ORDER: PositionAvailability[] = ['PRIMARY', 'SECONDARY', 'RELATED', 'UNFAMILIAR']
const NEUTRAL = createCurrentState()
const { t } = useI18n()
const abbreviation = usePositionLabels()
const { mode } = storeToRefs(usePlayerAttributesStore())
const { position, canEdit, selected, session, assessments } = storeToRefs(usePlayerAttributesStore())
const { format, summary, label, range } = useRatingDisplay()
const showAll = ref(false)
const sections = computed(() =>
  POSITION_ORDER.filter(group => showAll.value || group !== 'UNFAMILIAR')
    .map(group => ({ group, rows: assessments.value.filter(item => item.availability === group) }))
    .filter(section => section.rows.length),
)
const profile = computed(() => session.value?.draft.profile)
const archetype = computed(() => profile.value?.archetype ?? profile.value?.generation?.archetype)
const details = computed(() => {
  const data = session.value?.draft
  if (!canEdit.value || !selected.value || !data) return
  return getRatingBreakdown(data.profile, selected.value.position, data.currentState)
})
const causes = computed(() => {
  const state = session.value?.draft.currentState
  if (!details.value || !state) return []
  return details.value.reasons.map(id => {
    if (id === 'injuryState') return t('attributes.injuries.' + state.injuryState)
    const key = state[id] < NEUTRAL[id] ? 'belowNeutral' : 'aboveNeutral'
    return t('attributeEditor.' + key, { name: t('attributes.labels.' + id) })
  })
})
</script>

<template>
  <aside v-if="selected && profile" class="attribute-panel attribute-scroll tw:overflow-y-auto">
    <div class="tw:mb-1 tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-1">
      <h2>{{ t('attributeEditor.ratings') }}</h2>
      <label>
        <input v-model="showAll" type="checkbox" />
        {{ t('attributeEditor.showAll') }}
      </label>
    </div>
    <div v-for="section in sections" :key="section.group" class="tw:mb-1">
      <small class="tw:text-muted">{{ t('attributeEditor.availability.' + section.group) }}</small>
      <div class="ratings tw:flex tw:flex-wrap tw:gap-1">
        <button
          v-for="item in section.rows"
          :key="item.position"
          :aria-pressed="selected.position === item.position"
          :title="t('attributes.positions.' + item.position)"
          @click="position = item.position"
        >
          {{ abbreviation(item.position) }}
          <strong v-if="canEdit" :style="{ color: attributeColor(item.positionalRating) }">
            {{ Math.round(item.positionalRating) }}
          </strong>
          <ScoreValue v-else :value="ratingPreview(item.performanceRange, mode)" />
        </button>
      </div>
    </div>
    <div class="tw:mt-3 tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-1">
      <h3>{{ abbreviation(selected.position) }} · {{ t('attributes.positions.' + selected.position) }}</h3>
      <strong v-if="details" class="tw:text-lg tw:text-accent">
        {{ t('attributeEditor.ovr', { value: format.format(details.positionalRating) }) }}
      </strong>
    </div>
    <p v-if="selected.needsWarning" class="warning" role="status">
      {{ t('attributeEditor.unfamiliarWarning') }}
    </p>
    <p v-if="!details">{{ label }} · {{ summary(selected.performanceRange) }}</p>
    <template v-else>
      <dl class="facts">
        <dt>{{ t('attributeEditor.abilityRating') }}</dt>
        <dd>{{ format.format(details.abilityRating) }}</dd>
        <dt>{{ t('attributeEditor.familiarity') }}</dt>
        <dd>{{ format.format(details.familiarity) }}</dd>
        <dt>{{ t('attributeEditor.penalty') }}</dt>
        <dd>{{ format.format(-details.familiarityPenalty || 0) }}</dd>
        <dt>{{ t('attributeEditor.positionalRating') }}</dt>
        <dd>{{ format.format(details.positionalRating) }}</dd>
        <dt :title="t('attributeEditor.rangeHint')">{{ t('attributeEditor.baseRange') }}</dt>
        <dd>{{ range(details.performanceRange) }}</dd>
        <dt>{{ t('attributeEditor.conditionShift') }}</dt>
        <dd>{{ format.format(details.shift) }}</dd>
        <dt>{{ t('attributeEditor.currentRange') }}</dt>
        <dd class="tw:font-semibold">{{ range(details.currentRange) }}</dd>
        <dt :title="t('attributeEditor.scoutingHint')">{{ t('attributeEditor.scouting') }}</dt>
        <dd>{{ summary(details.performanceRange, true) }}</dd>
      </dl>
      <p class="tw:text-xs" aria-live="polite">
        {{ t('attributeEditor.reasons') }} ·
        {{ causes.join(' · ') || t('attributeEditor.neutral') }}
      </p>
      <details>
        <summary class="tw:cursor-pointer tw:text-accent">
          {{ t('attributeEditor.breakdown') }}
        </summary>
        <p>{{ t('attributeEditor.formula', { total: format.format(details.totalWeight) }) }}</p>
        <table class="tw:w-full tw:text-left">
          <thead>
            <tr>
              <th>{{ t('attributeEditor.ability') }}</th>
              <th>{{ t('attributeEditor.value') }}</th>
              <th>{{ t('attributeEditor.weight') }}</th>
              <th>{{ t('attributeEditor.contribution') }}</th>
            </tr>
          </thead>
          <tbody v-for="group in RATING_GROUPS" :key="group">
            <tr>
              <th scope="rowgroup" colspan="4">{{ t('attributeEditor.groups.' + group) }}</th>
            </tr>
            <tr v-for="entry in details.entries.filter(row => row.group === group)" :key="entry.id">
              <td :title="t(ATTRIBUTES[entry.id].descriptionKey)">
                {{ t(ATTRIBUTES[entry.id].labelKey) }}
              </td>
              <td>{{ format.format(entry.value) }}</td>
              <td>{{ format.format(entry.weight) }}</td>
              <td>{{ format.format(entry.contribution) }}</td>
            </tr>
          </tbody>
        </table>
        <p>
          {{
            t('attributeEditor.adjustment', {
              ability: format.format(details.abilityRating),
              penalty: format.format(details.familiarityPenalty),
              rating: format.format(details.positionalRating),
            })
          }}
        </p>
      </details>
      <dl class="facts tw:text-xs">
        <dt>{{ t('attributeEditor.version') }}</dt>
        <dd>{{ profile.version }}</dd>
        <dt>{{ t('attributeEditor.ratingVersion') }}</dt>
        <dd>{{ RATING_VERSION }}</dd>
        <template v-if="archetype">
          <dt>{{ t('attributeEditor.archetype') }}</dt>
          <dd>{{ t('attributes.archetypes.' + archetype) }}</dd>
        </template>
        <template v-if="profile.generation">
          <dt>{{ t('attributeEditor.generator') }}</dt>
          <dd>{{ profile.generation.generatorVersion }}</dd>
          <dt>{{ t('attributeEditor.seed') }}</dt>
          <dd>{{ profile.generation.seed }}</dd>
        </template>
      </dl>
    </template>
  </aside>
</template>

<style scoped>
.ratings button {
  justify-content: center;
  font-size: 11px;
  gap: 5px;
  padding: 3px 6px;
}
.ratings button strong {
  font-size: 13px;
}
.attribute-panel th,
.attribute-panel td {
  height: 28px;
  padding: 3px 4px;
  font-size: 12px;
}
.attribute-panel th[scope='rowgroup'] {
  position: static;
  color: var(--accent);
}
.attribute-panel :is(th, td):not(:first-child) {
  text-align: right;
}
.facts {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 3px 8px;
  border-top: 1px solid var(--line);
  padding-top: 8px;
  margin: 8px 0 0;
}
.facts dt {
  color: var(--muted);
}
.facts dd {
  font-size: inherit;
  text-align: right;
}
</style>
