<script setup lang="ts">
/** Редактирует один временный слой числовых показателей с индивидуальной и общей отменой. */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import AttributeValue from '@/components/football/attributes/AttributeValue.vue'

import { profileChanges } from '@/components/football/attributes/temporaryProfile'
import { ATTRIBUTE_IDS, getAttribute, STATE_IDS } from '@/football/domain/attributes'

import type {
  EditableProfile,
  ProfileEdit,
} from '@/components/football/attributes/temporaryProfile'
import type { AttributeId, StateId } from '@/football/domain/attributes'

const props = defineProps<{ current: EditableProfile; original: EditableProfile }>()
defineEmits<{ edit: [edit: ProfileEdit]; reset: [] }>()
const { t } = useI18n()
const attribute = ref<AttributeId>('scanning')
const stateKey = ref<StateId>('energy')
const changed = computed(() => profileChanges(props.original, props.current))
</script>
<template>
  <details>
    <summary>{{ t('decision.temporary') }} · {{ changed.length }}</summary>
    <small>{{ t('decision.temporaryHint') }}</small>
    <select v-model="attribute" :aria-label="t('decision.attributes')">
      <option v-for="id in ATTRIBUTE_IDS" :key="id" :value="id">
        {{ t('attributes.labels.' + id) }}
      </option>
    </select>
    <AttributeValue
      :key="attribute"
      :label="t('attributes.labels.' + attribute)"
      :description="t('attributes.descriptions.' + attribute)"
      :value="getAttribute(current.profile, attribute)"
      @change="$emit('edit', { group: 'attribute', id: attribute, value: $event })"
      @reset="$emit('edit', { group: 'attribute', id: attribute })"
    />
    <select v-model="stateKey" :aria-label="t('decision.state')">
      <option v-for="id in STATE_IDS" :key="id" :value="id">
        {{ t('attributes.labels.' + id) }}
      </option>
    </select>
    <AttributeValue
      :key="stateKey"
      :label="t('attributes.labels.' + stateKey)"
      :description="t('attributes.descriptions.' + stateKey)"
      :min="0"
      :value="current.state[stateKey]"
      @change="$emit('edit', { group: 'state', id: stateKey, value: $event })"
      @reset="$emit('edit', { group: 'state', id: stateKey })"
    />
    <p role="status">{{ t('decision.changes', { count: changed.length }) }}</p>
    <div v-for="row in changed" :key="row.id" class="metric">
      <span>{{ t('attributes.labels.' + row.id) }}</span>
      <b>{{ row.before }} → {{ row.value }}</b>
      <button
        :aria-label="t('attributeEditor.resetValue', { label: t('attributes.labels.' + row.id) })"
        @click="$emit('edit', { ...row, value: undefined })"
      >
        ↺
      </button>
    </div>
    <button :disabled="!changed.length" @click="$emit('reset')">{{ t('decision.restore') }}</button>
  </details>
</template>
