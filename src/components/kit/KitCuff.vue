<script setup lang="ts">
/** Задаёт отделку манжеты рукава. */

import { useI18n } from 'vue-i18n'

import KitColor from '@/components/kit/KitColor.vue'
import KitRange from '@/components/kit/KitRange.vue'
import KitSelect from '@/components/kit/KitSelect.vue'

import type { CuffConfig, KitColors } from '@/game/player/kit/config'

const { t } = useI18n()

defineProps<{ label: string; value: CuffConfig; colors: KitColors }>()
const emit = defineEmits<{ change: [changes: Partial<CuffConfig>] }>()
const options = {
  get none() {
    return t('equipment.none')
  },
  get single() {
    return t('equipment.single')
  },
  get double() {
    return t('equipment.double')
  },
  get wide() {
    return t('editor.broad')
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
      :label="value.type === 'double' ? t('equipment.firstStripe') : t('equipment.stripeColour')"
      :value="value.color"
      :colors="colors"
      @change="emit('change', { color: $event })"
    />
    <KitColor
      v-if="value.type === 'double'"
      :label="t('equipment.secondStripe')"
      :value="value.secondary"
      :colors="colors"
      @change="emit('change', { secondary: $event })"
    />
    <KitRange
      :label="t('equipment.stripeThickness')"
      :factor="value.type === 'wide' ? 3 : 1"
      :value="value.thickness"
      :min="3"
      :max="18"
      :unit="t('equipment.mm')"
      @change="emit('change', { thickness: $event })"
    />
    <KitRange
      v-if="value.type === 'double'"
      :label="t('equipment.stripeSpacing')"
      :value="value.gap"
      :min="2"
      :max="12"
      :unit="t('equipment.mm')"
      @change="emit('change', { gap: $event })"
    />
  </template>
</template>
