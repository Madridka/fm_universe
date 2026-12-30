<script setup lang="ts">
/** Отображает числовую настройку формы с единицей измерения. */

withDefaults(
  defineProps<{
    label: string
    value: number
    min: number
    max: number
    step?: number
    factor?: number
    unit?: string
  }>(),
  { step: 1, unit: '%', factor: 1 },
)
const emit = defineEmits<{ change: [value: number] }>()
</script>

<template>
  <label>
    <span class="row">
      {{ label }}
      <small>{{ Number((value * factor).toFixed(2)) }}{{ unit }}</small>
    </span>
    <input
      type="range"
      :aria-label="label"
      :aria-valuetext="Number((value * factor).toFixed(2)) + unit"
      :min="min"
      :max="max"
      :step="step"
      :value="value"
      @input="emit('change', ($event.target as HTMLInputElement).valueAsNumber)"
    />
  </label>
</template>
