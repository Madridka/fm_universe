<script setup lang="ts">
import { computed } from 'vue'
import { resolveColor, type KitColors, type KitColorSource } from '../../game/player/kit/config'
import KitPicker from './KitPicker.vue'

const props = defineProps<{ label: string; colors: KitColors; value: KitColorSource }>()
const emit = defineEmits<{ change: [source: KitColorSource] }>()
const resolved = computed(() => resolveColor(props.colors, props.value))

function select(event: Event) {
  const source = (event.target as HTMLSelectElement).value as keyof KitColors | 'custom'
  emit('change', source === 'custom' ? { custom: resolved.value } : source)
}
</script>

<template>
  <label class="line">
    {{ label }}
    <span class="row">
      <span class="swatch" :style="{ backgroundColor: resolved }" :title="resolved"></span>
      <select :value="typeof value === 'string' ? value : 'custom'" @change="select">
        <option value="primary">Основной</option>
        <option value="secondary">Дополнительный</option>
        <option value="accent">Акцентный</option>
        <option value="custom">Свой цвет</option>
      </select>
    </span>
  </label>
  <KitPicker
    v-if="typeof value !== 'string'"
    custom
    :label="label"
    :value="resolved"
    @change="emit('change', { custom: $event })"
  />
</template>

<style scoped>
.swatch {
  flex: 0 0 21px;
  height: 21px;
  border: 1px solid #ffffff30;
  border-radius: 4px;
}
</style>
