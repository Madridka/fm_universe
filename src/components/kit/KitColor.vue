<script setup lang="ts">
/** Связывает цвет элемента формы с палитрой или собственным оттенком. */

import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import KitPicker from '@/components/kit/KitPicker.vue'

import { resolveColor } from '@/game/player/kit/config'

import type { KitColors, KitColorSource } from '@/game/player/kit/config'

const { t } = useI18n()

const props = defineProps<{ label: string; colors: KitColors; value: KitColorSource }>()
const emit = defineEmits<{ change: [source: KitColorSource] }>()
const resolved = computed(() => resolveColor(props.colors, props.value))

/** Применяет выбор пользователя. */
const select = (event: Event) => {
  const source = (event.target as HTMLSelectElement).value as keyof KitColors | 'custom'
  emit('change', source === 'custom' ? { custom: resolved.value } : source)
}
</script>

<template>
  <label class="line">
    {{ label }}
    <span class="row">
      <span
        class="swatch tw:rounded-sm"
        :style="{ backgroundColor: resolved }"
        :title="resolved"
      ></span>
      <select :value="typeof value === 'string' ? value : 'custom'" @change="select">
        <option value="primary">{{ t('equipment.primary') }}</option>
        <option value="secondary">{{ t('equipment.secondary') }}</option>
        <option value="accent">{{ t('equipment.accent') }}</option>
        <option value="custom">{{ t('laboratory.customColour') }}</option>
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
}
</style>
