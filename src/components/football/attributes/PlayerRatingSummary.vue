<script setup lang="ts">
/** Обозначает срез и отделяет авторский ориентир от расчёта на основной позиции. */

import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { usePlayerAttributesStore } from '@/stores/football/playerAttributes'

import { useRatingDisplay } from '@/composables/useRatingDisplay'

import { displayDate } from '@/components/football/display'
import { calibrateRating } from '@/football/domain/ratings'

defineProps<{ name?: string; club?: string }>()
const { t } = useI18n()
const { primary, session, canEdit, changed } = storeToRefs(usePlayerAttributesStore())
const { summary, label, format } = useRatingDisplay()
const profile = computed(() => session.value?.draft.profile)
const benchmark = computed(
  () => profile.value?.referenceRating ?? session.value?.original.profile.referenceRating,
)
const calibration = computed(() => {
  if (!canEdit.value || !primary.value) return
  return calibrateRating(primary.value.positionalRating, benchmark.value)
})
const reference = computed(() => {
  const value = benchmark.value
  if (value === undefined) return t('attributeEditor.noReference')
  if (typeof value === 'number') return format.value.format(value)
  return value.map(item => format.value.format(item)).join('–')
})
const legacy = computed(() => {
  const current = profile.value
  return current?.generation?.generatorVersion === 1 || current?.source === 'TEST_FIXTURE'
})
const manual = computed(() => {
  const data = profile.value
  return data && (data.source === 'MANUAL' || Object.values(data.sources).includes('MANUAL'))
})
</script>

<template>
  <div v-if="primary && session && profile" class="tw:mb-2">
    <div class="tw:flex tw:items-center tw:justify-between tw:gap-2">
      <div>
        <h2>{{ name }}</h2>
        <div class="tw:text-muted">
          <span v-if="club">{{ club }} · </span>
          <span v-if="session.age !== undefined">
            {{ t('attributeEditor.age', { age: session.age }) }} ·
          </span>
          {{ displayDate(session.snapshot.effectiveFrom) }} ·
          <strong :title="t('attributes.positions.' + primary.position)">
            {{ primary.position }}
          </strong>
        </div>
      </div>
      <div class="tw:text-right">
        <small class="tw:block tw:text-muted">{{ label }}</small>
        <strong class="tw:text-lg tw:whitespace-nowrap tw:text-accent">
          {{ summary(primary.performanceRange) }}
        </strong>
      </div>
    </div>
    <div v-if="calibration" class="tw:mt-1 tw:text-xs tw:leading-normal">
      <strong>
        {{ t('attributeEditor.baseRating') }} {{ format.format(calibration.calculatedRating) }}
      </strong>
      · {{ t('attributeEditor.reference') }} {{ reference }} ·
      <span :class="{ warning: calibration.difference !== null && calibration.status !== 'OK' }">
        {{ t('attributeEditor.calibration.' + calibration.status) }}
        <template v-if="calibration.difference !== null">
          ({{ format.format(calibration.difference) }})
        </template>
      </span>
      <div class="tw:text-muted">
        {{ t('attributeEditor.origin.' + session.origin) }} ·
        {{ t('attributes.sources.' + profile.source) }}
        <span v-if="manual || changed"> · {{ t('attributeEditor.edited') }}</span>
        <span v-if="legacy" class="warning"> · {{ t('attributeEditor.legacy') }}</span>
        <span v-if="profile.generation?.neutralFallback" class="warning">
          · {{ t('attributeEditor.neutralFallback') }}
        </span>
        <span v-else-if="profile.generation?.incomplete" class="warning">
          · {{ t('attributeEditor.incomplete') }}
        </span>
      </div>
    </div>
  </div>
</template>
