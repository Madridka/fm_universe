import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { usePlayerAttributesStore } from '@/stores/football/playerAttributes'

import { ratingPreview } from '@/components/football/attributes/indicator'

import type { PerformanceRange } from '@/football/domain/ratings'

/** Отделяет скаутское представление от диапазона выступлений и форматирует оценки по локали. */
export const useRatingDisplay = () => {
  const { t, locale } = useI18n()
  const { mode } = storeToRefs(usePlayerAttributesStore())
  const format = computed(() => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 2 }))
  const label = computed(() =>
    t(mode.value === 'EXACT' ? 'attributeEditor.performance' : 'attributeEditor.scouting'),
  )

  /** Округляет только видимые границы модельного диапазона. */
  const range = ({ lowerBound, upperBound }: PerformanceRange) =>
    Math.round(lowerBound) + '–' + Math.round(upperBound)

  /** Не передаёт точный OVR в подписи, индикаторы и всплывающие подсказки предпросмотра. */
  const summary = (performance: PerformanceRange, scouting = false) => {
    const display = ratingPreview(performance, scouting ? 'RANGES' : mode.value)
    if (display.kind === 'description') return t(display.labelKey)
    if (display.kind === 'range') return display.min + '–' + display.max
    return t('attributeEditor.hidden')
  }

  return { format, label, range, summary }
}
