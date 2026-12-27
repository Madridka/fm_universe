<script setup lang="ts">
import type { KitColors, ShoulderConfig } from '../../game/player/kit/config'
import KitColor from './KitColor.vue'
import KitRange from './KitRange.vue'
import KitSelect from './KitSelect.vue'

type Stripes = Omit<ShoulderConfig, 'length'>
defineProps<{ label: string; value: Stripes; colors: KitColors }>()
const emit = defineEmits<{ change: [changes: Partial<Stripes>] }>()
const options = {
  none: 'Нет',
  panel: 'Панель',
  single: 'Одна полоса',
  double: 'Две полосы',
  triple: 'Три полосы',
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
      :label="value.type === 'panel' ? 'Цвет панели' : 'Цвет полос'"
      :value="value.color"
      :colors="colors"
      @change="emit('change', { color: $event })"
    />
    <KitRange
      :label="value.type === 'panel' ? 'Ширина панели' : 'Ширина полосы'"
      :factor="value.type === 'panel' ? 5 : 1"
      :value="value.width"
      :min="5"
      :max="18"
      unit=" мм"
      @change="emit('change', { width: $event })"
    />
    <KitRange
      v-if="value.type === 'double' || value.type === 'triple'"
      label="Расстояние между полосами"
      :value="value.gap"
      :min="2"
      :max="12"
      unit=" мм"
      @change="emit('change', { gap: $event })"
    />
  </template>
</template>
