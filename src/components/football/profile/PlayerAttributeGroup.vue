<script setup lang="ts">
/** Плотная таблица доступных наблюдений с описаниями из справочника. */
import { useI18n } from 'vue-i18n'

import ScoreValue from '@/components/football/profile/ScoreValue.vue'

import type { Metric } from '@/components/football/profile/analysis'

defineProps<{ title: string; rows: Metric[]; injury?: string }>()
const { t } = useI18n()
</script>
<template>
  <section class="fm-panel">
    <h3>{{ title }}</h3>
    <div v-for="row in rows" :key="row.id" class="fm-stat" :title="t('attributes.descriptions.' + row.id)">
      <span>
        <svg v-if="row.group === 'specialSkills' || row.group === 'currentState'" width="15" height="15"
          viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
          <path v-if="row.group === 'specialSkills'" d="M11 1L3 12H9L8 19L17 7H11Z" />
          <path v-else d="M1 10H6L9 3L12 17L15 10H19" />
        </svg>
        {{ t('attributes.labels.' + row.id) }}
      </span>
      <ScoreValue :value="row.estimate" :tone="row.tone" :percent="row.percent" bar />
    </div>
    <div v-if="injury" class="fm-stat">
      {{ t('attributes.labels.injuryState') }}
      <b>{{ t('attributes.injuries.' + injury) }}</b>
    </div>
    <p v-if="!rows.length">{{ t('profile.none') }}</p>
  </section>
</template>
