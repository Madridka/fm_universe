<script setup lang="ts">
/** Строит группы редактора из реестра и переключает их в режим просмотра скаута. */

import { storeToRefs } from 'pinia'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AttributeValue from '@/components/football/attributes/AttributeValue.vue'
import PositionEditor from '@/components/football/attributes/PositionEditor.vue'

import { usePlayerAttributesStore } from '@/stores/football/playerAttributes'

import {
  ATTRIBUTE_CATEGORIES,
  ATTRIBUTE_IDS,
  ATTRIBUTES,
  getAttribute,
  getSource,
  INJURY_STATES,
  POTENTIAL_IDS,
  SPECIAL_SKILL_IDS,
  SPECIAL_SKILLS,
  STATE_IDS,
} from '@/football/domain/attributes'
import { presentAttribute } from '@/football/domain/scouting'

import type { AttributeId, SpecialSkillId } from '@/football/domain/attributes'

const { t } = useI18n()
const editor = usePlayerAttributesStore()
const { category, canEdit, session, mode, developer } = storeToRefs(editor)
const query = ref('')
const list = ref<HTMLElement>()
const categories = [
  ...ATTRIBUTE_CATEGORIES,
  'positions',
  'specialSkills',
  'currentState',
  'potential',
] as const
const profile = computed(() => session.value?.draft.profile)
const state = computed(() => session.value?.draft.currentState)
const measurements = computed(() => {
  const snapshot = session.value?.snapshot
  if (!snapshot || category.value !== 'physical') return []
  const { heightCm, weightKg, preferredFoot, measuredTopSpeedKmh } = snapshot
  return [
    heightCm && t('attributeEditor.height', { value: heightCm }),
    weightKg && t('attributeEditor.bodyWeight', { value: weightKg }),
    preferredFoot && t('attributeEditor.foot.' + preferredFoot),
    measuredTopSpeedKmh && t('attributeEditor.speed', { value: measuredTopSpeedKmh }),
  ].filter(Boolean)
})

/** Фильтрует подписи в текущем языке, сохраняя поиск по техническому идентификатору. */
const matches = (id: string) => {
  const name = t('attributes.labels.' + id)
  return (name + ' ' + id).toLowerCase().includes(query.value.toLowerCase().trim())
}
const rows = computed(() => {
  const current = profile.value
  if (!current) return []
  return ATTRIBUTE_IDS.filter(id => ATTRIBUTES[id].category === category.value && matches(id)).map(
    id => ({
      ...ATTRIBUTES[id],
      presentation: presentAttribute(current, id, mode.value, developer.value),
    }),
  )
})
const skills = computed(() => SPECIAL_SKILL_IDS.filter(matches))
const stateFields = computed(() => STATE_IDS.filter(matches))
const potential = computed(() => POTENTIAL_IDS.filter(matches))
const showWeakFoot = computed(() => category.value === 'physical' && matches('weakFootAbility'))
const showInjury = computed(() => category.value === 'currentState' && matches('injuryState'))
const showExtra = computed(() => !ATTRIBUTE_CATEGORIES.some(id => category.value === id))
const empty = computed(() => {
  if (category.value === 'specialSkills') return !skills.value.length
  if (category.value === 'currentState') return !stateFields.value.length && !showInjury.value
  if (category.value === 'potential') return !potential.value.length
  return !rows.value.length && (!showWeakFoot.value || !canEdit.value)
})

/** Показывает источник конкретного значения с учётом общего происхождения профиля. */
const source = (id: AttributeId | SpecialSkillId | 'potential' | 'weakFootAbility') =>
  profile.value ? t('attributes.sources.' + getSource(profile.value, id)) : ''

/** Отбирает только известные идентификаторы травмы из элемента формы. */
const selectInjury = (event: Event) => {
  const code = (event.target as HTMLSelectElement).value
  const injury = INJURY_STATES.find(item => item === code)
  if (injury) editor.changeInjury(injury)
}

watch(category, () => {
  query.value = ''
  if (list.value) list.value.scrollTop = 0
})
</script>

<template>
  <div v-if="session && profile && state" class="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col">
    <div class="groups tw:flex tw:flex-wrap tw:gap-1" :aria-label="t('attributeEditor.categories')">
      <button
        v-for="group in categories"
        :key="group"
        :aria-pressed="category === group"
        @click="category = group"
      >
        {{ t('attributes.categories.' + group) }}
      </button>
    </div>
    <div class="tw:my-2 tw:flex tw:items-center tw:gap-2">
      <input
        v-if="category !== 'positions'"
        v-model="query"
        type="search"
        class="tw:min-w-0 tw:flex-1"
        :aria-label="t('attributeEditor.find')"
        :placeholder="t('attributeEditor.find')"
      />
      <button v-if="canEdit && category === 'currentState'" @click="editor.neutralize">
        {{ t('attributeEditor.neutralize') }}
      </button>
      <button v-if="canEdit" @click="editor.resetCategory">
        {{ t('attributeEditor.resetGroup') }}
      </button>
    </div>
    <div ref="list" class="attribute-scroll tw:min-h-0 tw:flex-1 tw:overflow-y-auto tw:pr-1">
      <p v-if="measurements.length">{{ measurements.join(' · ') }}</p>
      <p v-if="!canEdit && showExtra">{{ t('attributeEditor.privateFields') }}</p>
      <PositionEditor v-else-if="category === 'positions'" />
      <p v-else-if="empty">{{ t('attributeEditor.noFields') }}</p>
      <template v-else-if="category === 'specialSkills'">
        <AttributeValue
          v-for="id in skills"
          :key="id"
          skill
          :label="t(SPECIAL_SKILLS[id].labelKey)"
          :description="t(SPECIAL_SKILLS[id].descriptionKey)"
          :source="profile.specialSkills[id] === undefined ? undefined : source(id)"
          :value="profile.specialSkills[id]"
          @change="editor.changeSkill(id, $event)"
          @remove="editor.changeSkill(id)"
          @reset="editor.changeSkill(id, undefined, true)"
        />
      </template>
      <template v-else-if="category === 'currentState'">
        <div v-if="showInjury" class="tw:my-2 tw:flex tw:items-center tw:gap-2">
          <label class="tw:flex-1" :title="t('attributes.descriptions.injuryState')">
            {{ t('attributes.labels.injuryState') }}
            <select :value="state.injuryState" @change="selectInjury">
              <option v-for="id in INJURY_STATES" :key="id" :value="id">
                {{ t('attributes.injuries.' + id) }}
              </option>
            </select>
          </label>
          <button @click="editor.changeInjury()">{{ t('football.reset') }}</button>
        </div>
        <AttributeValue
          v-for="id in stateFields"
          :key="id"
          :label="t('attributes.labels.' + id)"
          :description="t('attributes.descriptions.' + id)"
          :min="0"
          tone="neutral"
          :value="state[id]"
          @change="editor.changeState(id, $event)"
          @reset="editor.changeState(id)"
        />
      </template>
      <template v-else-if="category === 'potential'">
        <AttributeValue
          v-for="id in potential"
          :key="id"
          :label="t('attributes.labels.' + id)"
          :description="t('attributes.descriptions.' + id)"
          :source="source('potential')"
          :min="id === 'confidence' ? 0 : 1"
          :tone="id === 'confidence' ? 'neutral' : 'positive'"
          :value="profile.potential[id]"
          @change="editor.changePotential(id, $event)"
          @reset="editor.changePotential(id)"
        />
      </template>
      <template v-else-if="canEdit">
        <AttributeValue
          v-for="row in rows"
          :key="row.id"
          :label="t(row.labelKey)"
          :description="t(row.descriptionKey)"
          :value="getAttribute(profile, row.id)"
          :source="source(row.id)"
          :min="row.min"
          :tone="row.interpretation"
          lockable
          :locked="session.locks.has(row.id)"
          @change="editor.changeAttribute(row.id, $event)"
          @reset="editor.changeAttribute(row.id)"
          @lock="editor.toggleLock(row.id)"
        />
        <AttributeValue
          v-if="showWeakFoot"
          :label="t('attributes.labels.weakFootAbility')"
          :description="t('attributes.descriptions.weakFootAbility')"
          :value="profile.weakFootAbility"
          :source="source('weakFootAbility')"
          @change="editor.changeWeakFoot"
          @reset="editor.changeWeakFoot()"
        />
      </template>
      <template v-else>
        <div
          v-for="row in rows"
          :key="row.id"
          :title="t(row.descriptionKey)"
          class="tw:flex tw:items-center tw:justify-between tw:gap-2 tw:py-2"
        >
          <span>{{ t(row.labelKey) }}</span>
          <strong v-if="row.presentation.kind === 'exact'">
            {{ Math.round(row.presentation.value) }}
          </strong>
          <strong v-else-if="row.presentation.kind === 'range'">
            {{ row.presentation.min }}–{{ row.presentation.max }}
          </strong>
          <strong v-else-if="row.presentation.kind === 'description'">
            {{ t(row.presentation.labelKey) }}
          </strong>
          <span v-else class="tw:text-muted">{{ t('attributeEditor.hidden') }}</span>
        </div>
      </template>
    </div>
  </div>
</template>
