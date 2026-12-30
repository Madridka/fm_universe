<script setup lang="ts">
/** Объясняет позиционный рейтинг и вклад отдельных способностей для выбранной позиции. */

import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { usePlayerAttributesStore } from '@/stores/football/playerAttributes'

import { attributeColor } from '@/components/football/attributes/indicator'
import { ATTRIBUTES } from '@/football/domain/attributes'
import { getRatingBreakdown, RATED_POSITIONS } from '@/football/domain/ratings'

import type { PlayerAttributeProfile } from '@/football/domain/attributes'
import type { RatedPosition } from '@/football/domain/ratings'

const props = defineProps<{
  profile: PlayerAttributeProfile
  primary: RatedPosition
  ratings: Record<RatedPosition, number>
}>()
const { t, locale } = useI18n()
const { position, canEdit } = storeToRefs(usePlayerAttributesStore())
const details = computed(() => getRatingBreakdown(props.profile, position.value))
const format = computed(() => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 2 }))
const generation = computed(() => props.profile.generation)
</script>

<template>
  <aside class="attribute-panel attribute-scroll tw:overflow-y-auto">
    <div class="tw:flex tw:items-center tw:justify-between tw:gap-2">
      <h2>{{ t('attributeEditor.ratings') }}</h2>
      <span class="tw:text-muted">{{ t('attributeEditor.primary', { code: primary }) }}</span>
    </div>
    <div class="ratings">
      <button
        v-for="code in RATED_POSITIONS"
        :key="code"
        :aria-pressed="position === code"
        :title="t('attributes.positions.' + code)"
        :aria-label="t('attributes.positions.' + code) + ' ' + Math.round(ratings[code])"
        @click="position = code"
      >
        {{ code }}
        <strong :style="{ color: attributeColor(ratings[code]) }">
          {{ Math.round(ratings[code]) }}
        </strong>
      </button>
    </div>
    <div class="tw:flex tw:items-center tw:justify-between tw:gap-2">
      <h3>{{ t('attributes.positions.' + position) }}</h3>
      <strong class="tw:text-lg tw:text-accent">
        {{ t('attributeEditor.ovr', { value: format.format(details.rating) }) }}
      </strong>
    </div>
    <p v-if="!canEdit">{{ t('attributeEditor.privateFields') }}</p>
    <template v-else>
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
        <tbody>
          <tr v-for="entry in details.entries" :key="entry.id">
            <td :title="t(ATTRIBUTES[entry.id].descriptionKey)">
              {{ t(ATTRIBUTES[entry.id].labelKey) }}
            </td>
            <td>{{ format.format(entry.value) }}</td>
            <td>{{ format.format(entry.weight) }}</td>
            <td>{{ format.format(entry.contribution) }}</td>
          </tr>
        </tbody>
      </table>
      <dl class="tw:mb-0 tw:grid tw:grid-cols-[auto_1fr] tw:gap-x-2 tw:gap-y-1">
        <dt>{{ t('football.source') }}</dt>
        <dd>{{ t('attributes.sources.' + profile.source) }}</dd>
        <template v-if="generation">
          <dt>{{ t('attributeEditor.archetype') }}</dt>
          <dd>{{ t('attributes.archetypes.' + generation.archetype) }}</dd>
          <dt>{{ t('attributeEditor.generator') }}</dt>
          <dd>{{ generation.generatorVersion }}</dd>
          <dt>{{ t('attributeEditor.seed') }}</dt>
          <dd>{{ generation.seed }}</dd>
        </template>
      </dl>
    </template>
  </aside>
</template>

<style scoped>
.ratings {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 4px;
  margin: 10px 0 14px;
}
.ratings button {
  justify-content: center;
  font-size: 11px;
  gap: 4px;
  padding: 5px 2px;
}
.ratings button strong {
  font-size: 14px;
}
.attribute-panel th,
.attribute-panel td {
  height: 28px;
  padding: 3px 4px;
  font-size: 12px;
}
.attribute-panel :is(th, td):not(:first-child) {
  text-align: right;
}
.attribute-panel dt {
  color: var(--muted);
}
.attribute-panel dd {
  font-size: inherit;
  text-align: right;
}
</style>
