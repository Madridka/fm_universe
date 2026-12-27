<script setup lang="ts">
import { computed } from 'vue'
import {
  currentTemplate,
  setTemplate,
  templates,
  updateKit,
  type FootballKitConfig,
  type JerseyPatternConfig,
  type PatternType,
  type TemplateType,
} from '../../game/player/kit/config'
import KitColor from './KitColor.vue'
import KitRange from './KitRange.vue'
import KitSelect from './KitSelect.vue'
import KitThumbnail from './KitThumbnail.vue'

const props = defineProps<{ kit: FootballKitConfig }>()
const emit = defineEmits<{ change: [kit: FootballKitConfig] }>()
const jersey = computed(() => props.kit.jersey)
const pattern = computed(() => jersey.value.pattern)
const type = computed(() => pattern.value.type)
const current = computed(() => currentTemplate(props.kit))
const labels: Record<TemplateType, string> = {
  solid: 'Однотонная',
  vertical: 'Вертикальные полосы',
  horizontal: 'Горизонтальные полосы',
  halves: 'Половины',
  sash: 'Диагональ',
  center: 'Полоса по центру',
  chest: 'Полоса на груди',
  contrast: 'Контрастные рукава',
  checker: 'Шахматная',
  gradient: 'Градиент',
  pinstripes: 'Тонкие линии',
  chevron: 'Шеврон',
}

type Range = [
  'count' | 'width' | 'gap' | 'ratio' | 'offsetX' | 'offsetY' | 'depth' | 'scale',
  label: string,
  min: number,
  max: number,
]
const ranges: Partial<Record<PatternType, Range[]>> = {
  vertical: [
    ['count', 'Количество полос', 2, 14],
    ['width', 'Ширина пары полос', 50, 150],
    ['ratio', 'Доля второго цвета', 10, 90],
    ['offsetX', 'Смещение по горизонтали', -40, 40],
  ],
  horizontal: [
    ['count', 'Количество полос', 2, 14],
    ['width', 'Высота полосы', 10, 85],
    ['gap', 'Расстояние между полосами', 10, 85],
    ['offsetY', 'Смещение по вертикали', -40, 40],
  ],
  halves: [['offsetX', 'Смещение границы от центра', -35, 35]],
  sash: [
    ['width', 'Ширина полосы', 4, 40],
    ['offsetX', 'Смещение по горизонтали', -35, 35],
  ],
  center: [
    ['width', 'Ширина полосы', 4, 50],
    ['offsetX', 'Смещение от центра', -32, 32],
  ],
  chest: [
    ['offsetY', 'Положение от верха', 20, 75],
    ['width', 'Ширина полосы', 4, 40],
  ],
  checker: [
    ['scale', 'Размер клеток', 50, 170],
    ['offsetX', 'Смещение по горизонтали', -30, 30],
    ['offsetY', 'Смещение по вертикали', -30, 30],
  ],
  pinstripes: [
    ['count', 'Количество линий', 3, 20],
    ['width', 'Толщина линий', 4, 20],
    ['gap', 'Расстояние между линиями', 30, 140],
  ],
  chevron: [
    ['offsetY', 'Положение от верха', 12, 48],
    ['depth', 'Глубина шеврона', 4, 30],
    ['width', 'Толщина полосы', 3, 20],
  ],
}

function patch(changes: Partial<JerseyPatternConfig>) {
  emit('change', updateKit(props.kit, { jersey: { pattern: changes } }))
}

// Сохраняем пропорции клеток при изменении числа столбцов.
const minRows = (columns: number) => Math.max(3, Math.ceil(columns / 1.5))
const maxRows = (columns: number) => Math.min(18, Math.floor(columns * 1.5))
function setColumns(columns: number) {
  const rows = Math.min(maxRows(columns), Math.max(minRows(columns), pattern.value.rows))
  patch({ columns, rows })
}
</script>

<template>
  <details open>
    <summary>
      Рисунок <small>{{ labels[current] }}</small>
    </summary>
    <div class="fields">
      <div class="thumbnails">
        <KitThumbnail
          v-for="id in templates"
          :key="id"
          v-memo="[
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
          type === 'halves' ? (pattern.invert ? 'Правая часть' : 'Левая часть') : 'Первый цвет'
        "
        :value="kit.jersey.color"
        :colors="kit.colors"
        @change="emit('change', updateKit(kit, { jersey: { color: $event } }))"
      />
      <KitColor
        v-if="type !== 'solid'"
        :label="
          type === 'halves' ? (pattern.invert ? 'Левая часть' : 'Правая часть') : 'Второй цвет'
        "
        :value="pattern.color"
        :colors="kit.colors"
        @change="patch({ color: $event })"
      />
      <KitColor
        v-if="type === 'solid'"
        label="Рукава"
        :value="kit.jersey.sleeves.color"
        :colors="kit.colors"
        @change="emit('change', updateKit(kit, { jersey: { sleeves: { color: $event } } }))"
      />

      <KitSelect
        v-if="type === 'sash'"
        label="Направление"
        :value="pattern.direction === 'reverse' ? 'reverse' : 'diagonal'"
        :options="{ diagonal: 'Слева направо', reverse: 'Справа налево' }"
        @change="patch({ direction: $event })"
      />
      <template v-if="type === 'gradient'">
        <KitSelect
          label="Направление"
          :value="pattern.direction === 'reverse' ? 'diagonal' : pattern.direction"
          :options="{
            vertical: 'По вертикали',
            horizontal: 'По горизонтали',
            diagonal: 'По диагонали',
          }"
          @change="patch({ direction: $event })"
        />
        <KitRange
          label="Начало перехода"
          :value="pattern.start"
          :min="0"
          :max="pattern.end - 1"
          @change="patch({ start: $event })"
        />
        <KitRange
          label="Конец перехода"
          :value="pattern.end"
          :min="pattern.start + 1"
          :max="100"
          @change="patch({ end: $event })"
        />
      </template>
      <template v-if="type === 'checker'">
        <KitRange
          label="Клеток по горизонтали"
          :value="pattern.columns"
          :min="3"
          :max="18"
          unit=""
          @change="setColumns"
        />
        <KitRange
          label="Клеток по вертикали"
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
        {{ type === 'gradient' ? 'Обратное направление' : 'Поменять цвета местами' }}
      </label>
      <label v-if="type === 'pinstripes' || type === 'chevron'" class="check">
        <input
          type="checkbox"
          :checked="pattern.double"
          @change="patch({ double: !pattern.double })"
        />
        {{ type === 'chevron' ? 'Двойной шеврон' : 'Двойные линии' }}
      </label>
      <template v-if="['sash', 'center', 'chest', 'chevron'].includes(type)">
        <label class="check">
          <input
            type="checkbox"
            :checked="pattern.border"
            @change="patch({ border: !pattern.border })"
          />
          Окантовка
        </label>
        <template v-if="pattern.border">
          <KitColor
            label="Окантовка"
            :value="pattern.borderColor"
            :colors="kit.colors"
            @change="patch({ borderColor: $event })"
          />
          <KitRange
            label="Ширина окантовки"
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
