<script setup lang="ts" generic="T extends string">
/** Связывает типизированный идентификатор варианта с видимой подписью. */

import { translateLabel } from '@/i18n'

defineProps<{ label: string; value: T; options: Record<T, string> }>()
const emit = defineEmits<{ change: [value: T] }>()
</script>

<template>
  <label class="line">
    {{ label }}
    <select
      :aria-label="label"
      :value="value"
      @change="emit('change', ($event.target as HTMLSelectElement).value as T)"
    >
      <option v-for="(name, id) in options" :key="id" :value="id">
        {{ translateLabel(name) }}
      </option>
    </select>
  </label>
</template>
