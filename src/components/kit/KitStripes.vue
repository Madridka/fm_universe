<script setup lang="ts">
/** Настраивает цвета, толщину и интервал полос. */

import { useI18n } from 'vue-i18n'

import KitColor from '@/components/kit/KitColor.vue'
import KitRange from '@/components/kit/KitRange.vue'
import KitSelect from '@/components/kit/KitSelect.vue'

import type { KitColors, ShoulderConfig } from '@/game/player/kit/config'

const { t } = useI18n()

type Stripes = Omit<ShoulderConfig, 'length'>
defineProps<{ label: string; value: Stripes; colors: KitColors }>()
const emit = defineEmits<{ change: [changes: Partial<Stripes>] }>()
const options = {
  get none() {
    return t('equipment.none')
  },
  get panel() {
    return t('equipment.panel')
  },
  get single() {
    return t('equipment.oneStripe')
  },
  get double() {
    return t('equipment.twoStripes')
  },
  get triple() {
    return t('equipment.threeStripes')
  },
}
</script>

<template>
  <KitSelect
    :label="label"
    :options="options"
    :value="value.type"
    @change="emit('change', { type: $event })"
  />
  <template v-if="value.type !== 'none'">
    <KitColor
      :label="value.type === 'panel' ? t('equipment.panelColour') : t('equipment.stripeColours')"
      :value="value.color"
      :colors="colors"
      @change="emit('change', { color: $event })"
    />
    <KitRange
      :label="value.type === 'panel' ? t('equipment.panelWidthAlt') : t('equipment.stripeWidth')"
      :factor="value.type === 'panel' ? 5 : 1"
      :value="value.width"
      :min="5"
      :max="18"
      :unit="t('equipment.mm')"
      @change="emit('change', { width: $event })"
    />
    <KitRange
      v-if="value.type === 'double' || value.type === 'triple'"
      :label="t('equipment.stripeSpacing')"
      :value="value.gap"
      :min="2"
      :max="12"
      :unit="t('equipment.mm')"
      @change="emit('change', { gap: $event })"
    />
  </template>
</template>
