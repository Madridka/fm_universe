<script setup lang="ts">
/** Выбирает шаблон футболки и параметры его рисунка. */

import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import KitColor from '@/components/kit/KitColor.vue'
import KitRange from '@/components/kit/KitRange.vue'
import KitSelect from '@/components/kit/KitSelect.vue'
import KitThumbnail from '@/components/kit/KitThumbnail.vue'

import { currentTemplate, setTemplate, templates, updateKit } from '@/game/player/kit/config'

import type {
  FootballKitConfig,
  JerseyPatternConfig,
  PatternType,
  TemplateType,
} from '@/game/player/kit/config'

const { t } = useI18n()

const props = defineProps<{ kit: FootballKitConfig }>()
const emit = defineEmits<{ change: [kit: FootballKitConfig] }>()
const jersey = computed(() => props.kit.jersey)
const pattern = computed(() => jersey.value.pattern)
const type = computed(() => pattern.value.type)
const current = computed(() => currentTemplate(props.kit))
const labels: Record<TemplateType, string> = {
  get solid() {
    return t('equipment.solid')
  },
  get vertical() {
    return t('equipment.verticalStripes')
  },
  get horizontal() {
    return t('equipment.horizontalStripes')
  },
  get halves() {
    return t('equipment.halves')
  },
  get sash() {
    return t('equipment.sash')
  },
  get center() {
    return t('equipment.centreStripe')
  },
  get chest() {
    return t('equipment.chestBand')
  },
  get contrast() {
    return t('equipment.contrastSleeves')
  },
  get checker() {
    return t('equipment.checkerboard')
  },
  get gradient() {
    return t('equipment.gradient')
  },
  get pinstripes() {
    return t('equipment.pinstripes')
  },
  get chevron() {
    return t('equipment.chevron')
  },
}

type Range = [
  'count' | 'width' | 'gap' | 'ratio' | 'offsetX' | 'offsetY' | 'depth' | 'scale',
  label: string,
  min: number,
  max: number,
]
const ranges = computed<Partial<Record<PatternType, Range[]>>>(() => ({
  vertical: [
    ['count', t('equipment.stripeCount'), 2, 14],
    ['width', t('equipment.stripePairWidth'), 50, 150],
    ['ratio', t('equipment.secondaryColourShare'), 10, 90],
    ['offsetX', t('equipment.horizontalOffset'), -40, 40],
  ],
  horizontal: [
    ['count', t('equipment.stripeCount'), 2, 14],
    ['width', t('equipment.stripeHeight'), 10, 85],
    ['gap', t('equipment.stripeSpacing'), 10, 85],
    ['offsetY', t('equipment.verticalOffset'), -40, 40],
  ],
  halves: [['offsetX', t('equipment.boundaryOffsetFromCentre'), -35, 35]],
  sash: [
    ['width', t('equipment.stripeWidth'), 4, 40],
    ['offsetX', t('equipment.horizontalOffset'), -35, 35],
  ],
  center: [
    ['width', t('equipment.stripeWidth'), 4, 50],
    ['offsetX', t('equipment.offsetFromCentre'), -32, 32],
  ],
  chest: [
    ['offsetY', t('equipment.positionFromTop'), 20, 75],
    ['width', t('equipment.stripeWidth'), 4, 40],
  ],
  checker: [
    ['scale', t('equipment.squareSize'), 50, 170],
    ['offsetX', t('equipment.horizontalOffset'), -30, 30],
    ['offsetY', t('equipment.verticalOffset'), -30, 30],
  ],
  pinstripes: [
    ['count', t('equipment.lineCount'), 3, 20],
    ['width', t('equipment.lineThickness'), 4, 20],
    ['gap', t('equipment.lineSpacing'), 30, 140],
  ],
  chevron: [
    ['offsetY', t('equipment.positionFromTop'), 12, 48],
    ['depth', t('equipment.chevronDepth'), 4, 30],
    ['width', t('equipment.stripeThickness'), 3, 20],
  ],
}))

/** Применяет частичное изменение. */
const patch = (changes: Partial<JerseyPatternConfig>) => {
  emit('change', updateKit(props.kit, { jersey: { pattern: changes } }))
}

// Сохраняем пропорции клеток при изменении числа столбцов.
/** Ограничивает число рядов снизу. */
const minRows = (columns: number) => Math.max(3, Math.ceil(columns / 1.5))
/** Ограничивает число рядов сверху. */
const maxRows = (columns: number) => Math.min(18, Math.floor(columns * 1.5))
/** Сохраняет пропорции клеток при изменении числа столбцов. */
const setColumns = (columns: number) => {
  const rows = Math.min(maxRows(columns), Math.max(minRows(columns), pattern.value.rows))
  patch({ columns, rows })
}
</script>

<template>
  <details open>
    <summary>
      {{ t('equipment.pattern') }} <small>{{ labels[current] }}</small>
    </summary>
    <div class="fields">
      <div class="thumbnails">
        <KitThumbnail
          v-for="id in templates"
          :key="id"
          v-memo="[
            labels[id],
            kit.colors,
            jersey.color,
            jersey.sleeves,
            jersey.side,
            jersey.shoulder,
            jersey.collar,
            current === id ? pattern : null,
          ]"
          :label="labels[id]"
          :selected="current === id"
          :kit="current === id ? kit : setTemplate(kit, id)"
          @click="current !== id && emit('change', setTemplate(kit, id))"
        />
      </div>

      <KitColor
        v-if="type === 'halves' || type === 'gradient'"
        :label="
          type === 'halves'
            ? pattern.invert
              ? t('equipment.rightSide')
              : t('equipment.leftSide')
            : t('equipment.firstColour')
        "
        :value="kit.jersey.color"
        :colors="kit.colors"
        @change="emit('change', updateKit(kit, { jersey: { color: $event } }))"
      />
      <KitColor
        v-if="type !== 'solid'"
        :label="
          type === 'halves'
            ? pattern.invert
              ? t('equipment.leftSide')
              : t('equipment.rightSide')
            : t('equipment.secondColour')
        "
        :value="pattern.color"
        :colors="kit.colors"
        @change="patch({ color: $event })"
      />
      <KitColor
        v-if="type === 'solid'"
        :label="t('editor.sleeves')"
        :value="kit.jersey.sleeves.color"
        :colors="kit.colors"
        @change="emit('change', updateKit(kit, { jersey: { sleeves: { color: $event } } }))"
      />

      <KitSelect
        v-if="type === 'sash'"
        :label="t('laboratory.direction')"
        :value="pattern.direction === 'reverse' ? 'reverse' : 'diagonal'"
        :options="{ diagonal: t('equipment.leftToRight'), reverse: t('equipment.rightToLeft') }"
        @change="patch({ direction: $event })"
      />
      <template v-if="type === 'gradient'">
        <KitSelect
          :label="t('laboratory.direction')"
          :value="pattern.direction === 'reverse' ? 'diagonal' : pattern.direction"
          :options="{
            vertical: t('equipment.vertical'),
            horizontal: t('equipment.horizontal'),
            diagonal: t('equipment.diagonal'),
          }"
          @change="patch({ direction: $event })"
        />
        <KitRange
          :label="t('equipment.gradientStart')"
          :value="pattern.start"
          :min="0"
          :max="pattern.end - 1"
          @change="patch({ start: $event })"
        />
        <KitRange
          :label="t('equipment.gradientEnd')"
          :value="pattern.end"
          :min="pattern.start + 1"
          :max="100"
          @change="patch({ end: $event })"
        />
      </template>
      <template v-if="type === 'checker'">
        <KitRange
          :label="t('equipment.squaresAcross')"
          :value="pattern.columns"
          :min="3"
          :max="18"
          unit=""
          @change="setColumns"
        />
        <KitRange
          :label="t('equipment.squaresDown')"
          :value="pattern.rows"
          :min="minRows(pattern.columns)"
          :max="maxRows(pattern.columns)"
          unit=""
          @change="patch({ rows: $event })"
        />
      </template>
      <KitRange
        v-for="[key, label, min, max] in ranges[type]"
        :key="key"
        :label="label"
        :value="pattern[key]"
        :min="min"
        :max="max"
        :unit="key === 'count' ? '' : '%'"
        @change="patch({ [key]: $event })"
      />
      <label
        v-if="['vertical', 'horizontal', 'halves', 'checker', 'gradient'].includes(type)"
        class="check"
      >
        <input
          type="checkbox"
          :checked="pattern.invert"
          @change="patch({ invert: !pattern.invert })"
        />
        {{ type === 'gradient' ? t('equipment.reverseDirection') : t('equipment.swapColours') }}
      </label>
      <label v-if="type === 'pinstripes' || type === 'chevron'" class="check">
        <input
          type="checkbox"
          :checked="pattern.double"
          @change="patch({ double: !pattern.double })"
        />
        {{ type === 'chevron' ? t('equipment.doubleChevron') : t('equipment.doubleLines') }}
      </label>
      <template v-if="['sash', 'center', 'chest', 'chevron'].includes(type)">
        <label class="check">
          <input
            type="checkbox"
            :checked="pattern.border"
            @change="patch({ border: !pattern.border })"
          />
          {{ t('equipment.edging') }}
        </label>
        <template v-if="pattern.border">
          <KitColor
            :label="t('equipment.edging')"
            :value="pattern.borderColor"
            :colors="kit.colors"
            @change="patch({ borderColor: $event })"
          />
          <KitRange
            :label="t('equipment.edgingWidth')"
            :value="pattern.borderWidth"
            :min="0.5"
            :max="5"
            :step="0.25"
            @change="patch({ borderWidth: $event })"
          />
        </template>
      </template>
    </div>
  </details>
</template>
