<script setup lang="ts">
/** Показывает округлённый показатель, при фокусе открывает исходное дробное значение. */

import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { attributeColor } from '@/components/football/attributes/indicator'

const props = defineProps<{
  label: string
  description: string
  value?: number
  source?: string
  min?: number
  tone?: 'positive' | 'negative' | 'neutral'
  lockable?: boolean
  locked?: boolean
  skill?: boolean
}>()
const emit = defineEmits<{
  change: [value: number]
  reset: []
  lock: []
  remove: []
}>()
const { t } = useI18n()
const focused = ref(false)
const color = computed(() => attributeColor(props.value ?? 1, props.tone))
const displayed = computed(() => {
  if (props.value === undefined || focused.value) return props.value
  return Math.round(props.value)
})

/** Не затирает неполную десятичную запись или число за пределами шкалы в процессе ввода. */
const change = (event: Event) => {
  const input = event.target as HTMLInputElement
  if (input.validity.valid && input.valueAsNumber !== props.value)
    emit('change', input.valueAsNumber)
}

/** После редактирования восстанавливает последнюю допустимую оценку и округление. */
const finish = (event: FocusEvent) => {
  focused.value = false
  const input = event.target as HTMLInputElement
  input.value = props.value === undefined ? '' : String(Math.round(props.value))
}
</script>

<template>
  <div class="attribute-line" :title="description">
    <span class="tw:min-w-0 tw:leading-tight">
      {{ label }}
      <small v-if="source" class="tw:block tw:text-muted">{{ source }}</small>
    </span>
    <template v-if="value !== undefined">
      <input
        :aria-label="label"
        :aria-description="description"
        type="range"
        :min="min ?? 1"
        max="100"
        :value="value"
        :style="{ accentColor: color }"
        @input="change"
      />
      <input
        type="number"
        :aria-label="label"
        :aria-description="description"
        :min="min ?? 1"
        max="100"
        step="any"
        required
        :value="displayed"
        :style="{ color }"
        @input="change"
        @focus="focused = true"
        @blur="finish"
        @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
      />
    </template>
    <button v-else class="tw:col-span-2" @click="emit('change', 50)">
      {{ t('attributeEditor.add') }}
    </button>
    <div class="tw:flex tw:items-center tw:justify-end tw:gap-1">
      <input
        v-if="lockable"
        type="checkbox"
        :aria-label="t('attributeEditor.lock', { label })"
        :title="t('attributeEditor.lock', { label })"
        :checked="locked"
        @change="emit('lock')"
      />
      <button
        v-if="skill && value !== undefined"
        :title="t('attributeEditor.removeSkill', { label })"
        :aria-label="t('attributeEditor.removeSkill', { label })"
        @click="emit('remove')"
      >
        <span aria-hidden="true">−</span>
      </button>
      <button
        :title="t('attributeEditor.resetValue', { label })"
        :aria-label="t('attributeEditor.resetValue', { label })"
        @click="emit('reset')"
      >
        <span aria-hidden="true">↺</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.attribute-line {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(58px, 0.6fr) 80px 62px;
  align-items: center;
  gap: 8px;
  min-height: 39px;
  border-bottom: 1px solid var(--line);
}
.attribute-line small {
  margin-top: 2px;
  font-size: 11px;
}
.attribute-line input[type='range'] {
  margin: 0;
  width: 100%;
  cursor: pointer;
  padding: 0;
}
.attribute-line input[type='number'] {
  font-variant-numeric: tabular-nums;
  text-align: right;
  font-weight: 650;
}
.attribute-line input:invalid {
  border-color: #ff9999;
}
.attribute-line button {
  justify-content: center;
  min-width: 26px;
  padding: 4px;
}
</style>
