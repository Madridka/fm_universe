<script setup lang="ts">
import type { CuffConfig, KitColors } from '../../game/player/kit/config'
import KitColor from './KitColor.vue'
import KitRange from './KitRange.vue'
import KitSelect from './KitSelect.vue'

defineProps<{ label: string; value: CuffConfig; colors: KitColors }>()
const emit = defineEmits<{ change: [changes: Partial<CuffConfig>] }>()
const options = { none: 'Нет', single: 'Одинарная', double: 'Двойная', wide: 'Широкая' }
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
      :label="value.type === 'double' ? 'Первая полоса' : 'Цвет полосы'"
      :value="value.color"
      :colors="colors"
      @change="emit('change', { color: $event })"
    />
    <KitColor
      v-if="value.type === 'double'"
      label="Вторая полоса"
      :value="value.secondary"
      :colors="colors"
      @change="emit('change', { secondary: $event })"
    />
    <KitRange
      label="Толщина полосы"
      :factor="value.type === 'wide' ? 3 : 1"
      :value="value.thickness"
      :min="3"
      :max="18"
      unit=" мм"
      @change="emit('change', { thickness: $event })"
    />
    <KitRange
      v-if="value.type === 'double'"
      label="Расстояние между полосами"
      :value="value.gap"
      :min="2"
      :max="12"
      unit=" мм"
      @change="emit('change', { gap: $event })"
    />
  </template>
</template>
