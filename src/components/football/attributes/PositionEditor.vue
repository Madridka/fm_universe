<script setup lang="ts">
/** Показывает позиционный профиль на схеме поля и меняет только знакомство и назначение. */

import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'

import AttributeValue from '@/components/football/attributes/AttributeValue.vue'

import { usePlayerAttributesStore } from '@/stores/football/playerAttributes'

import { usePositionLabels } from '@/composables/usePositionLabels'

import { RATED_POSITIONS, RELATED_POSITIONS } from '@/football/domain/ratings'

import type { PlayingPosition } from '@/football/domain/ratings'

// Координаты центров кнопок в процентах ширины и высоты, атака направлена слева направо.
const PITCH_POINTS = {
  GK: [6, 50],
  CB: [19, 50],
  LB: [18, 14],
  RB: [18, 86],
  LWB: [34, 14],
  RWB: [34, 86],
  DM: [33, 50],
  CM: [47, 50],
  LM: [51, 14],
  RM: [51, 86],
  AM: [61, 50],
  LW: [72, 14],
  RW: [72, 86],
  SS: [75, 50],
  ST: [90, 50],
} satisfies Record<PlayingPosition, [number, number]>

const { t } = useI18n()
const abbreviation = usePositionLabels()
const editor = usePlayerAttributesStore()
const { primary, selected, position, assessments, session, canEdit } = storeToRefs(editor)

/** Выбирает только конкретную позицию из справочника и отмечает её на схеме. */
const changePrimary = (event: Event) => {
  const value = (event.target as HTMLSelectElement).value
  const code = RATED_POSITIONS.find(item => item === value)
  if (code) editor.setPrimary(code)
}

/** Назначает либо снимает явную дополнительную позицию выбранного футболиста. */
const toggleSecondary = () => {
  if (selected.value) editor.toggleSecondary(selected.value.position)
}

/** Меняет опыт в пунктах шкалы 0–100 или восстанавливает его из среза по команде сброса. */
const changeExperience = (value?: number) => {
  if (selected.value) editor.changeFamiliarity(selected.value.position, value)
}
</script>

<template>
  <div v-if="canEdit && primary && selected && session">
    <div class="tw:mb-2 tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-1">
      <label>
        {{ t('attributeEditor.availability.PRIMARY') }}
        <select :value="primary.position" @change="changePrimary">
          <option v-for="code in RATED_POSITIONS" :key="code" :value="code">
            {{ abbreviation(code) }} · {{ t('attributes.positions.' + code) }}
          </option>
        </select>
      </label>
    </div>
    <div class="pitch" role="group" :aria-label="t('attributeEditor.pitch')">
      <svg viewBox="0 0 480 200" preserveAspectRatio="none" aria-hidden="true">
        <rect x="3" y="3" width="474" height="194" />
        <path d="M240 3V197M3 43H77V157H3M477 43H403V157H477M3 74H30V126H3M477 74H450V126H477" />
        <circle cx="240" cy="100" r="32" />
      </svg>
      <button
        v-for="row in assessments"
        :key="row.position"
        :style="{
          left: PITCH_POINTS[row.position][0] + '%',
          top: PITCH_POINTS[row.position][1] + '%',
        }"
        :aria-pressed="selected.position === row.position"
        :class="{ native: row.position === primary.position }"
        :title="
          t('attributes.positions.' + row.position) +
          ' · ' +
          t('attributeEditor.availability.' + row.availability)
        "
        @click="position = row.position"
      >
        {{ abbreviation(row.position) }}
        <strong>{{ Math.round(row.positionalRating) }}</strong>
      </button>
    </div>
    <div class="tw:mt-2 tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-2">
      <strong>{{ abbreviation(selected.position) }} · {{ t('attributes.positions.' + selected.position) }}</strong>
      <label v-if="selected.position !== primary.position">
        <input
          type="checkbox"
          :checked="session.draft.profile.secondaryPositions?.includes(selected.position)"
          @change="toggleSecondary"
        />
        {{ t('attributeEditor.secondary') }}
      </label>
    </div>
    <AttributeValue
      :key="selected.position"
      :min="0"
      :label="t('attributeEditor.familiarity')"
      :description="t('attributeEditor.experienceHint')"
      :value="selected.familiarity"
      @change="changeExperience"
      @reset="changeExperience()"
    />
    <p>
      {{ t('attributeEditor.secondaryList') }} ·
      {{ session.draft.profile.secondaryPositions?.map(abbreviation).join(', ') || t('attributeEditor.none') }}
    </p>
    <p :title="t('attributeEditor.relatedHint')">
      {{ t('attributeEditor.neighbours', { code: abbreviation(primary.position) }) }} ·
      {{ RELATED_POSITIONS[primary.position].map(abbreviation).join(', ') || t('attributeEditor.none') }}
    </p>
  </div>
</template>

<style scoped>
/* Позиции остаются в тех же координатах при растяжении схемы по ширине панели. */
.pitch {
  position: relative;
  height: clamp(155px, 22vh, 235px);
  background: repeating-linear-gradient(90deg, #193e37 0 10%, #1c463e 10% 20%);
  border-radius: 6px;
}
.pitch svg {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: #b7d7c878;
  stroke-width: 1.5;
}
.pitch button {
  position: absolute;
  transform: translate(-50%, -50%);
  display: grid;
  width: 40px;
  padding: 2px;
  gap: 0;
  line-height: 1.15;
  font-size: 11px;
  text-align: center;
  background: #101923;
}
.pitch button strong {
  font-size: 14px;
}
.pitch button.native {
  box-shadow: 0 0 0 2px #dbffc6;
}
.pitch button[aria-pressed='true'] {
  background: #22382d;
}
</style>
