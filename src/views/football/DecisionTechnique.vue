<script setup lang="ts">
/** Показывает профиль вычисления кандидата и фактические ошибки только для исполненного удара по мячу. */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import DecisionHint from '@/views/football/DecisionHint.vue'

import type { Report } from '@/football/simulation/engine'

const props = defineProps<{ option: Report['decision']['chosen']; report: Report }>()
const { t, locale } = useI18n()
const formatter = computed(
  () => new Intl.NumberFormat(locale.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
)
const chosen = computed(
  () => props.report.decided && props.option.id === props.report.decision.chosen.id,
)
const kicked = computed(() => chosen.value && props.option.kick && props.report.execution.released)
/** Переводит показатель в локальное отображение без округления исходного массива. */
const fmt = (n: number) => formatter.value.format(n)
</script>
<template>
  <h3>{{ t('decision.profileType') }} · {{ t('decision.label.' + option.profile) }}</h3>
  <div v-for="row in option.weights" :key="row.id" class="metric">
    <DecisionHint :text="t('attributes.descriptions.' + row.id)">{{
      t('attributes.labels.' + row.id)
    }}</DecisionHint>
    <b>{{ fmt(row.value) }} × {{ fmt(row.weight) }} = {{ fmt(row.contribution) }}</b>
  </div>
  <div class="metric">
    <b>{{ t('decision.label.quality') }}</b>
    <b class="tw:text-lime-300">{{ fmt(option.quality * 100) }}</b>
  </div>
  <div v-if="option.technique" class="metric">
    <DecisionHint :text="t('attributes.descriptions.' + option.technique)">{{
      t('attributes.labels.' + option.technique)
    }}</DecisionHint>
    <b>{{ fmt(option.skill * 100) }}</b>
  </div>
  <details>
    <summary>{{ t('decision.label.difficulty') }} · {{ fmt(option.difficulty) }}</summary>
    <div v-for="(value, key) in option.adjustments" :key="key" class="metric">
      {{ t('decision.adjustment.' + key) }} <b>{{ fmt(value) }}</b>
    </div>
  </details>
  <div class="metric">
    <DecisionHint :text="t('decision.hint.probability')"
      >{{ t('decision.label.intent') }} · {{ t('decision.label.' + option.intent) }}</DecisionHint
    >
    <b>{{ fmt(option.intentProbability * 100) }}%</b>
  </div>
  <div class="metric">
    {{ t('decision.label.variant') }} <b>{{ fmt(option.variantProbability * 100) }}%</b>
  </div>
  <div class="metric">
    {{ t('decision.label.probability') }} <b>{{ fmt(option.probability * 100) }}</b>
  </div>
  <div class="metric">
    {{ t('decision.label.success') }} <b>{{ fmt(option.success * 100) }}</b>
  </div>
  <div v-if="kicked" class="metric">
    {{ t('decision.label.error') }} {{ fmt(report.execution.error) }} ·
    {{ t('decision.label.powerError') }} {{ fmt(100 * report.execution.powerError) }}
  </div>
  <div class="metric">
    {{ t('decision.label.result') }}
    <b>{{ chosen ? t('decision.label.' + report.execution.result) : t('decision.notChosen') }}</b>
  </div>
</template>
