<script setup lang="ts">
/** Настраивает индивидуальные аксессуары и перчатки с учётом роли. */

import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import KitPicker from '@/components/kit/KitPicker.vue'
import KitRange from '@/components/kit/KitRange.vue'
import KitSelect from '@/components/kit/KitSelect.vue'

import { resolveAppearance } from '@/game/player/appearance'
import { resolveColor } from '@/game/player/kit/config'
import { bootsColors } from '@/game/player/player.config'

import type { PlayerData } from '@/game/player/appearance'
import type { FootballKitConfig } from '@/game/player/kit/config'
import type { PlayerAccessories } from '@/game/player/player.config'

const { t } = useI18n()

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

/** Применяет частичное изменение. */
const patch = (accessories: Partial<PlayerAccessories>) => {
  const { player } = props
  emit('change', { ...player, appearance: resolveAppearance({ accessories }, player.appearance) })
}

const finishes = {
  get bootsColor() {
    return t('equipment.primaryColour')
  },
  get bootsSecondary() {
    return t('equipment.secondaryColour')
  },
  get bootsSole() {
    return t('equipment.sole')
  },
  get bootsLaces() {
    return t('equipment.laces')
  },
  get bootsDetail() {
    return t('equipment.inserts')
  },
}
const bootLabels = computed(() => [
  t('equipment.black'),
  t('equipment.white'),
  t('equipment.red'),
  t('equipment.blue'),
  t('equipment.yellow'),
  t('equipment.orange'),
  t('editor.green'),
  t('equipment.pink'),
  t('equipment.gold'),
  t('editor.greyAlt'),
  t('equipment.lime'),
])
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
  get glovePrimary() {
    return t('equipment.primaryColour')
  },
  get gloveSecondary() {
    return t('equipment.secondaryColour')
  },
  get glovePalm() {
    return t('equipment.palm')
  },
  get gloveStrap() {
    return t('equipment.strap')
  },
  get gloveDetail() {
    return t('equipment.inserts')
  },
}
const heights = {
  get low() {
    return t('equipment.low')
  },
  get standard() {
    return t('equipment.standard')
  },
  get high() {
    return t('equipment.high')
  },
}
const hands = {
  get wristbandLeft() {
    return t('equipment.left')
  },
  get wristbandRight() {
    return t('equipment.right')
  },
}
const bands = {
  get none() {
    return t('equipment.none')
  },
  get white() {
    return t('equipment.whiteAlt')
  },
  get black() {
    return t('editor.black')
  },
  get colored() {
    return t('laboratory.customColour')
  },
}
const tape = [
  {
    title: t('equipment.leftWrist'),
    enabled: 'tapeLeft',
    color: 'tapeLeftColor',
    width: 'tapeLeftWidth',
  },
  {
    title: t('equipment.rightWrist'),
    enabled: 'tapeRight',
    color: 'tapeRightColor',
    width: 'tapeRightWidth',
  },
] as const

/** Задаёт цвет капитанской повязки. */
const setCaptainColor = (captainColor: string) => {
  const [r, g, b] = [1, 3, 5].map(i => (parseInt(captainColor.slice(i, i + 2), 16) / 255) ** 2.2)
  const lightness = 0.2126 * r + 0.7152 * g + 0.0722 * b
  patch({ captainColor, captainInk: lightness > 0.18 ? '#101010' : '#ffffff' })
}
</script>

<template>
  <div v-if="section === 'gloves'" class="fields top">
    <template v-if="goalkeeper">
      <strong>{{ t('equipment.goalkeeperGloves') }}</strong>
      <div class="row modes" role="group" :aria-label="t('equipment.gloveDesign')">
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
        {{ t('equipment.outfieldGloves') }}
      </label>
      <KitPicker
        v-if="a.fieldGloves"
        :label="t('equipment.gloveColour')"
        :value="a.fieldGloveColor"
        @change="patch({ fieldGloveColor: $event })"
      />
    </template>
  </div>
  <div v-else-if="section === 'boots'" class="fields top">
    <strong>{{ t('equipment.colourOptions') }}</strong>
    <div class="boots tw:grid" role="group" :aria-label="t('equipment.bootPresets')">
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
        :label="t('equipment.sockHeight')"
        :value="a.sockHeight"
        :options="heights"
        @change="patch({ sockHeight: $event })"
      />
      <span v-if="goalkeeper">{{ t('equipment.gloveStrapsReplaceWristbandsAndTape') }}</span>
    </div>
    <template v-if="!goalkeeper">
      <details>
        <summary>{{ t('equipment.wristbands') }}</summary>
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
            :label="t('equipment.wristbandColour')"
            :value="a.wristbandColor"
            @change="patch({ wristbandColor: $event })"
          />
          <KitRange
            v-if="a.wristbandLeft !== 'none' || a.wristbandRight !== 'none'"
            :label="t('equipment.wristbandWidth')"
            :min="20"
            :max="65"
            :unit="t('equipment.mm')"
            :value="a.wristbandWidth"
            @change="patch({ wristbandWidth: $event })"
          />
        </div>
      </details>
      <details>
        <summary>{{ t('equipment.tape') }}</summary>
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
              :label="t('equipment.tapeColour')"
              :value="a[item.color]"
              @change="patch({ [item.color]: $event })"
            />
            <KitRange
              :label="t('equipment.tapeWidth')"
              :min="10"
              :max="35"
              :unit="t('equipment.mm')"
              :value="a[item.width]"
              @change="patch({ [item.width]: $event })"
            />
          </template>
        </div>
      </details>
    </template>
    <details>
      <summary>{{ t('equipment.captainSArmband') }}</summary>
      <div class="fields">
        <label class="check">
          <input type="checkbox" :checked="a.captain" @change="patch({ captain: !a.captain })" />
          {{ t('equipment.showArmband') }}
        </label>
        <template v-if="a.captain">
          <KitSelect
            :label="t('equipment.arm')"
            :value="a.captainSide"
            :options="{ left: t('animation.left'), right: t('animation.right') }"
            @change="patch({ captainSide: $event })"
          />
          <KitPicker
            :label="t('equipment.armbandColour')"
            :value="a.captainColor"
            @change="setCaptainColor"
          />
          <KitPicker
            :label="t('equipment.trim')"
            :value="a.captainSecondary"
            @change="patch({ captainSecondary: $event })"
          />
          <label class="check">
            <input
              type="checkbox"
              :checked="a.captainLetter"
              @change="patch({ captainLetter: !a.captainLetter })"
            />
            {{ t('equipment.letterC') }}
          </label>
          <KitPicker
            v-if="a.captainLetter"
            :label="t('equipment.letterColour')"
            :value="a.captainInk"
            @change="patch({ captainInk: $event })"
          />
        </template>
      </div>
    </details>
    <details>
      <summary>{{ t('equipment.baseLayer') }}</summary>
      <div class="fields">
        <label class="check">
          <input type="checkbox" :checked="a.thermal" @change="patch({ thermal: !a.thermal })" />
          {{ t('equipment.underShortSleeves') }}
        </label>
        <span v-if="long && a.thermal">{{ t('equipment.hiddenUnderLongSleeves') }}</span>
        <template v-if="a.thermal">
          <label class="check">
            <input
              type="checkbox"
              :checked="a.thermalLinked"
              @change="patch({ thermalLinked: !a.thermalLinked })"
            />
            {{ t('equipment.matchShirt') }}
            <small v-if="a.thermalLinked">{{
              resolveColor(kit.colors, kit.jersey.color).toUpperCase()
            }}</small>
          </label>
          <KitPicker
            v-if="!a.thermalLinked"
            :label="t('equipment.baseLayerColour')"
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
