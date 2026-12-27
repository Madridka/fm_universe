<script setup lang="ts">
import { computed } from 'vue'
import { resolveAppearance, type PlayerData } from '../../game/player/appearance'
import { resolveColor, type FootballKitConfig } from '../../game/player/kit/config'
import { bootsColors, type PlayerAccessories } from '../../game/player/player.config'
import KitPicker from './KitPicker.vue'
import KitRange from './KitRange.vue'
import KitSelect from './KitSelect.vue'

const props = defineProps<{
  player: PlayerData
  kit: FootballKitConfig
  goalkeeper: boolean
  section: 'gloves' | 'boots' | 'accessories'
}>()
const emit = defineEmits<{ change: [player: PlayerData] }>()
const a = computed(() => props.player.appearance.accessories)
const long = computed(
  () => (props.goalkeeper ? a.value.goalkeeperSleeveType : a.value.sleeveType) === 'long',
)

function patch(accessories: Partial<PlayerAccessories>) {
  const { player } = props
  emit('change', { ...player, appearance: resolveAppearance({ accessories }, player.appearance) })
}

const finishes = {
  bootsColor: 'Основной цвет',
  bootsSecondary: 'Дополнительный цвет',
  bootsSole: 'Подошва',
  bootsLaces: 'Шнурки',
  bootsDetail: 'Вставки',
}
const bootLabels = [
  'Чёрные',
  'Белые',
  'Красные',
  'Синие',
  'Жёлтые',
  'Оранжевые',
  'Зелёные',
  'Розовые',
  'Золотые',
  'Серые',
  'Салатовые',
]
const boots = [...bootsColors, '#b8fa27'].map((bootsColor, i) => {
  const light = [1, 4, 8, 9, 10].includes(i)
  const contrast = light ? '#131e32' : '#f5f5f5'
  return {
    bootsColor,
    bootsSecondary: i === 0 ? '#323439' : contrast,
    bootsSole: light ? '#e4e6ed' : '#111117',
    bootsLaces: i === 0 ? '#70727c' : light ? bootsColor : contrast,
    bootsDetail: i === 0 ? '#4b4f58' : i === 1 ? '#c6a15b' : '#23334a',
  }
})
const designs = { classic: 'Classic', modern: 'Modern', minimal: 'Minimal' }
const gloveColors = {
  glovePrimary: 'Основной цвет',
  gloveSecondary: 'Дополнительный цвет',
  glovePalm: 'Ладонь',
  gloveStrap: 'Фиксатор',
  gloveDetail: 'Вставки',
}
const heights = { low: 'Низкие', standard: 'Стандартные', high: 'Высокие' }
const hands = { wristbandLeft: 'Левый', wristbandRight: 'Правый' }
const bands = { none: 'Нет', white: 'Белый', black: 'Чёрный', colored: 'Свой цвет' }
const tape = [
  { title: 'Левое запястье', enabled: 'tapeLeft', color: 'tapeLeftColor', width: 'tapeLeftWidth' },
  {
    title: 'Правое запястье',
    enabled: 'tapeRight',
    color: 'tapeRightColor',
    width: 'tapeRightWidth',
  },
] as const

function setCaptainColor(captainColor: string) {
  const [r, g, b] = [1, 3, 5].map((i) => (parseInt(captainColor.slice(i, i + 2), 16) / 255) ** 2.2)
  const lightness = 0.2126 * r + 0.7152 * g + 0.0722 * b
  patch({ captainColor, captainInk: lightness > 0.18 ? '#101010' : '#ffffff' })
}
</script>

<template>
  <div v-if="section === 'gloves'" class="fields top">
    <template v-if="goalkeeper">
      <strong>Вратарские перчатки</strong>
      <div class="row modes" role="group" aria-label="Дизайн перчаток">
        <button
          v-for="(label, gloveDesign) in designs"
          :key="gloveDesign"
          :aria-pressed="a.gloveDesign === gloveDesign"
          @click="patch({ gloveDesign })"
        >
          {{ label }}
        </button>
      </div>
      <KitPicker
        v-for="(label, key) in gloveColors"
        :key="key"
        :label="label"
        :value="a[key]"
        @change="patch({ [key]: $event })"
      />
    </template>
    <template v-else>
      <label class="check">
        <input
          type="checkbox"
          :checked="a.fieldGloves"
          @change="patch({ fieldGloves: !a.fieldGloves })"
        />
        Перчатки полевого игрока
      </label>
      <KitPicker
        v-if="a.fieldGloves"
        label="Цвет перчаток"
        :value="a.fieldGloveColor"
        @change="patch({ fieldGloveColor: $event })"
      />
    </template>
  </div>
  <div v-else-if="section === 'boots'" class="fields top">
    <strong>Цветовые варианты</strong>
    <div class="boots" role="group" aria-label="Готовые бутсы">
      <button
        v-for="(pair, index) in boots"
        :key="pair.bootsColor"
        :aria-pressed="
          Object.entries(pair).every(([key, color]) => a[key as keyof typeof pair] === color)
        "
        @click="patch(pair)"
      >
        <span
          :style="{
            background: `linear-gradient(115deg, ${pair.bootsColor} 56%, ${pair.bootsSecondary} 56% 73%, ${pair.bootsDetail} 73%)`,
            borderBottomColor: pair.bootsSole,
          }"
        ></span>
        {{ bootLabels[index] }}
      </button>
    </div>
    <KitPicker
      v-for="(label, key) in finishes"
      :key="key"
      :label="label"
      :value="a[key]"
      @change="patch({ [key]: $event })"
    />
  </div>
  <template v-else>
    <div class="fields top">
      <KitSelect
        label="Высота гетр"
        :value="a.sockHeight"
        :options="heights"
        @change="patch({ sockHeight: $event })"
      />
      <span v-if="goalkeeper"
        >Фиксаторы перчаток заменяют напульсники и тейпы. Их настройки сохраняются.</span
      >
    </div>
    <template v-if="!goalkeeper">
      <details>
        <summary>Напульсники</summary>
        <div class="fields">
          <KitSelect
            v-for="(label, key) in hands"
            :key="key"
            :label="label"
            :value="a[key]"
            :options="bands"
            @change="patch({ [key]: $event })"
          />
          <KitPicker
            v-if="a.wristbandLeft === 'colored' || a.wristbandRight === 'colored'"
            label="Цвет напульсников"
            :value="a.wristbandColor"
            @change="patch({ wristbandColor: $event })"
          />
          <KitRange
            v-if="a.wristbandLeft !== 'none' || a.wristbandRight !== 'none'"
            label="Ширина напульсника"
            :min="20"
            :max="65"
            unit=" мм"
            :value="a.wristbandWidth"
            @change="patch({ wristbandWidth: $event })"
          />
        </div>
      </details>
      <details>
        <summary>Тейпы</summary>
        <div
          v-for="item in tape"
          :key="item.enabled"
          class="fields"
          role="group"
          :aria-label="item.title"
        >
          <label class="check">
            <input
              type="checkbox"
              :checked="a[item.enabled]"
              @change="patch({ [item.enabled]: !a[item.enabled] })"
            />
            {{ item.title }}
          </label>
          <template v-if="a[item.enabled]">
            <KitPicker
              label="Цвет тейпа"
              :value="a[item.color]"
              @change="patch({ [item.color]: $event })"
            />
            <KitRange
              label="Ширина тейпа"
              :min="10"
              :max="35"
              unit=" мм"
              :value="a[item.width]"
              @change="patch({ [item.width]: $event })"
            />
          </template>
        </div>
      </details>
    </template>
    <details>
      <summary>Капитанская повязка</summary>
      <div class="fields">
        <label class="check">
          <input type="checkbox" :checked="a.captain" @change="patch({ captain: !a.captain })" />
          Показывать повязку
        </label>
        <template v-if="a.captain">
          <KitSelect
            label="Рука"
            :value="a.captainSide"
            :options="{ left: 'Левая', right: 'Правая' }"
            @change="patch({ captainSide: $event })"
          />
          <KitPicker label="Цвет повязки" :value="a.captainColor" @change="setCaptainColor" />
          <KitPicker
            label="Кант"
            :value="a.captainSecondary"
            @change="patch({ captainSecondary: $event })"
          />
          <label class="check">
            <input
              type="checkbox"
              :checked="a.captainLetter"
              @change="patch({ captainLetter: !a.captainLetter })"
            />
            Буква C
          </label>
          <KitPicker
            v-if="a.captainLetter"
            label="Цвет буквы"
            :value="a.captainInk"
            @change="patch({ captainInk: $event })"
          />
        </template>
      </div>
    </details>
    <details>
      <summary>Термобельё</summary>
      <div class="fields">
        <label class="check">
          <input type="checkbox" :checked="a.thermal" @change="patch({ thermal: !a.thermal })" />
          Под коротким рукавом
        </label>
        <span v-if="long && a.thermal">Под длинным рукавом термобельё скрыто.</span>
        <template v-if="a.thermal">
          <label class="check">
            <input
              type="checkbox"
              :checked="a.thermalLinked"
              @change="patch({ thermalLinked: !a.thermalLinked })"
            />
            Под цвет футболки
            <small v-if="a.thermalLinked">{{
              resolveColor(kit.colors, kit.jersey.color).toUpperCase()
            }}</small>
          </label>
          <KitPicker
            v-if="!a.thermalLinked"
            label="Цвет термобелья"
            :value="a.thermalColor"
            @change="patch({ thermalColor: $event })"
          />
        </template>
      </div>
    </details>
  </template>
</template>

<style scoped>
.fields.top {
  padding-top: 12px;
}
.boots {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 5px;
}
.boots button {
  font-size: 11px;
  padding: 5px 2px;
}
.boots button[aria-pressed='true'] {
  color: var(--teal);
  border-color: var(--teal);
}
.boots span {
  display: block;
  height: 14px;
  margin: 0 4px 3px;
  border: 1px solid #ffffff3b;
  border-bottom-width: 3px;
  border-radius: 4px;
}
</style>
