<script setup lang="ts">
/** Координирует разделы конструктора полевой и вратарской формы. */

import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AccessoriesEditor from '@/components/kit/AccessoriesEditor.vue'
import KitColor from '@/components/kit/KitColor.vue'
import KitCuff from '@/components/kit/KitCuff.vue'
import KitLibrary from '@/components/kit/KitLibrary.vue'
import KitPattern from '@/components/kit/KitPattern.vue'
import KitPicker from '@/components/kit/KitPicker.vue'
import KitRange from '@/components/kit/KitRange.vue'
import KitSelect from '@/components/kit/KitSelect.vue'
import KitStripes from '@/components/kit/KitStripes.vue'
import KitThumbnail from '@/components/kit/KitThumbnail.vue'
import PrintEditor from '@/components/kit/PrintEditor.vue'
import PlayerIdentity from '@/components/PlayerIdentity.vue'

import { supportsSleevePattern, updateKit } from '@/game/player/kit/config'
import {
  goalkeeperPresets,
  kitPresets,
  randomColors,
  randomDesign,
  randomKit,
  swapColors,
  withMarkings,
} from '@/game/player/kit/presets'

import type { PlayerData } from '@/game/player/appearance'
import type { FootballKitConfig, KitPatch } from '@/game/player/kit/config'
import type { SleeveType } from '@/game/player/player.config'

/** Применяет частичное изменение. */
const patch = (changes: KitPatch) => {
  emit('change', updateKit(props.kit, changes))
}

const { t } = useI18n()

const props = defineProps<{
  kit: FootballKitConfig
  otherKit: FootballKitConfig
  player: PlayerData
  goalkeeper: boolean
  sleeveType: SleeveType
}>()
const emit = defineEmits<{
  change: [kit: FootballKitConfig, goalkeeper?: boolean]
  sleeve: [length: SleeveType]
  player: [player: PlayerData]
}>()
/** Список вкладок зависит от роли, выбранной для текущего игрока. */
const sections = computed(() => ({
  design: props.goalkeeper ? t('equipment.goalkeeperKit') : t('equipment.outfieldKit'),
  data: t('equipment.playerDetails'),
  print: t('equipment.numbersAndName'),
  crest: t('equipment.crests'),
  sponsors: t('equipment.sponsorsAndPatches'),
  gloves: t('equipment.gloves'),
  boots: t('equipment.boots'),
  accessories: t('equipment.accessories'),
  library: t('equipment.savedKits'),
}))
export type KitSection = keyof typeof sections.value
const section = defineModel<KitSection>('section', { required: true })
const roleLabels = {
  get auto() {
    return t('equipment.auto')
  },
  get outfield() {
    return t('equipment.outfield')
  },
  get goalkeeper() {
    return t('player.goalkeeper')
  },
}
const panel = ref<HTMLElement>()
watch(section, () => panel.value?.scrollTo(0, 0))
const presets = computed(() => (props.goalkeeper ? goalkeeperPresets : kitPresets))
const preset = computed(() =>
  presets.value.find(
    item =>
      item.jersey === props.kit.jersey &&
      item.shorts === props.kit.shorts &&
      item.socks === props.kit.socks &&
      item.colors === props.kit.colors,
  ),
)
/** Переносит эмблемы и спонсоров. */
const copyBranding = () => {
  const { branding, badgeColor } = props.otherKit
  emit('change', { ...props.kit, branding, badgeColor })
}
const jersey = computed(() => props.kit.jersey)
const sleeves = computed(() => jersey.value.sleeves)
const collar = computed(() => jersey.value.collar)
const shoulder = computed(() => jersey.value.shoulder)
const side = computed(() => jersey.value.side)
const shorts = computed(() => props.kit.shorts)
const socks = computed(() => props.kit.socks)
const colors = computed(() => props.kit.colors)
const canRepeat = computed(() => supportsSleevePattern(jersey.value.pattern.type))
const colorLabels = {
  get primary() {
    return t('equipment.primary')
  },
  get secondary() {
    return t('equipment.secondary')
  },
  get accent() {
    return t('equipment.accent')
  },
}
const backLabels = {
  get repeat() {
    return t('equipment.repeatPattern')
  },
  get solid() {
    return t('equipment.solid')
  },
  get patch() {
    return t('equipment.numberBackground')
  },
}
const collarLabels = {
  get round() {
    return t('equipment.round')
  },
  get v() {
    return t('equipment.vNeck')
  },
  get polo() {
    return t('equipment.polo')
  },
}
const sideLabels = {
  get none() {
    return t('equipment.none')
  },
  get stripe() {
    return t('equipment.narrowStripe')
  },
  get panel() {
    return t('equipment.widePanel')
  },
}
const sockLabels = {
  get solid() {
    return t('equipment.solidAlt')
  },
  get top() {
    return t('equipment.contrastTop')
  },
  get single() {
    return t('equipment.oneStripe')
  },
  get double() {
    return t('equipment.twoStripes')
  },
  get triple() {
    return t('equipment.threeStripes')
  },
  get hoops() {
    return t('equipment.fullLengthStripes')
  },
}
const lengthLabels = {
  get short() {
    return t('editor.shortAlt')
  },
  get long() {
    return t('editor.longAlt')
  },
}

/** Обновляет параметры футболки. */
const editJersey = (changes: KitPatch['jersey']) => {
  patch({ jersey: changes })
}

/** Обновляет параметры гетр. */
const editSocks = (changes: KitPatch['socks']) => {
  patch({ socks: changes })
}
</script>

<template>
  <section ref="panel" class="kit-editor" :aria-label="t('editor.equipment')">
    <nav class="fields" :aria-label="t('equipment.equipmentSections')">
      <div class="row modes" role="group" :aria-label="t('equipment.role')">
        <button
          v-for="(label, role) in roleLabels"
          :key="role"
          :aria-pressed="player.role === role"
          @click="emit('player', { ...player, role })"
        >
          {{ label }}
        </button>
      </div>
      <select :aria-label="t('equipment.equipmentSection')" v-model="section">
        <option v-for="(label, key) in sections" :key="key" :value="key">{{ label }}</option>
      </select>
    </nav>
    <section v-if="section === 'data'" class="fields quick">
      <PlayerIdentity :player="player" @change="emit('player', $event)" />
      <span>{{ t('equipment.autoUsesThePlayerSPosition') }}</span>
      <strong
        >{{ t('equipment.currentRole') }}
        {{ goalkeeper ? t('equipment.goalkeeper') : t('equipment.outfieldPlayer') }}</strong
      >
    </section>
    <template v-else-if="section === 'print' || section === 'crest' || section === 'sponsors'">
      <PrintEditor :kit="kit" :section="section" @change="emit('change', $event)" />
      <div class="fields reset">
        <button v-if="section === 'print'" @click="section = 'data'">
          {{ t('equipment.editNameAndNumber') }}
        </button>
        <button v-else @click="copyBranding">
          {{ t('equipment.useCrestAndSponsorsFrom') }}
          {{ goalkeeper ? t('equipment.outfieldKitAlt') : t('equipment.goalkeeperKitAlt') }}
        </button>
      </div>
    </template>
    <AccessoriesEditor
      v-else-if="section === 'gloves' || section === 'boots' || section === 'accessories'"
      :kit="kit"
      :section="section"
      :player="player"
      :goalkeeper="goalkeeper"
      @change="emit('player', $event)"
    />
    <KitLibrary
      v-else-if="section === 'library'"
      :kit="kit"
      :goalkeeper="goalkeeper"
      @apply="(saved, keeper) => emit('change', saved, keeper)"
    />
    <template v-else>
      <details v-if="goalkeeper" open>
        <summary>{{ t('equipment.goalkeeperKits') }}</summary>
        <div class="fields thumbnails">
          <KitThumbnail
            v-for="sample in goalkeeperPresets"
            :key="sample.id"
            :label="sample.name"
            :kit="sample"
            :selected="sample === preset"
            @click="emit('change', withMarkings(sample, kit))"
          />
        </div>
      </details>
      <section class="fields quick" :aria-label="t('equipment.quickActions')">
        <button class="primary" @click="emit('change', randomKit(kit, otherKit, goalkeeper))">
          {{ t('equipment.randomKit') }}
        </button>
        <div class="row">
          <button @click="emit('change', randomColors(kit, otherKit, goalkeeper))">
            {{ t('equipment.randomColours') }}
          </button>
          <button @click="emit('change', randomDesign(kit))">
            {{ t('equipment.randomDesign') }}
          </button>
        </div>
      </section>
      <details>
        <summary>
          {{ t('equipment.teamColours') }}
          <small class="row">
            <span
              v-for="(color, key) in colors"
              :key="key"
              class="dot tw:h-4 tw:w-4"
              :style="{ backgroundColor: color }"
            ></span>
          </small>
        </summary>
        <div class="fields">
          <KitPicker
            v-for="(label, key) in colorLabels"
            :key="key"
            :label="label"
            :value="colors[key]"
            @change="patch({ colors: { [key]: $event } })"
          />
          <button @click="emit('change', swapColors(kit))">
            {{ t('equipment.swapPrimaryAndSecondary') }}
          </button>
        </div>
      </details>
      <details>
        <summary>
          {{ t('equipment.shirt') }}
          <small v-if="jersey.pattern.type !== 'solid'">{{ backLabels[jersey.back] }}</small>
        </summary>
        <div class="fields">
          <KitColor
            :label="t('equipment.fabric')"
            :colors="colors"
            :value="jersey.color"
            @change="editJersey({ color: $event })"
          />
          <KitSelect
            v-if="jersey.pattern.type !== 'solid'"
            :label="t('equipment.back')"
            :value="jersey.back"
            :options="backLabels"
            @change="editJersey({ back: $event })"
          />
          <KitColor
            :label="t('player.number')"
            :colors="colors"
            :value="kit.numberColor"
            @change="patch({ numberColor: $event })"
          />
          <KitColor
            :label="t('equipment.crest')"
            :colors="colors"
            :value="kit.badgeColor"
            @change="patch({ badgeColor: $event })"
          />
        </div>
      </details>
      <KitPattern :kit="kit" @change="emit('change', $event)" />
      <details>
        <summary>
          {{ t('equipment.collar') }} <small>{{ collarLabels[collar.type] }}</small>
        </summary>
        <div class="fields">
          <KitSelect
            :label="t('equipment.style')"
            :value="collar.type"
            :options="collarLabels"
            @change="editJersey({ collar: { type: $event } })"
          />
          <KitColor
            :label="t('equipment.collar')"
            :colors="colors"
            :value="collar.color"
            @change="editJersey({ collar: { color: $event } })"
          />
          <KitRange
            :label="t('equipment.thickness')"
            :min="0.7"
            :max="1.4"
            :step="0.05"
            :value="collar.thickness"
            :factor="100"
            @change="editJersey({ collar: { thickness: $event } })"
          />
          <label class="check">
            <input
              type="checkbox"
              :checked="collar.trim"
              @change="editJersey({ collar: { trim: !collar.trim } })"
            />
            {{ t('equipment.edging') }}
          </label>
          <KitColor
            v-if="collar.trim"
            :label="t('equipment.edging')"
            :colors="colors"
            :value="collar.trimColor"
            @change="editJersey({ collar: { trimColor: $event } })"
          />
        </div>
      </details>
      <details>
        <summary>
          {{ t('equipment.sleevesAndCuffs') }} <small>{{ lengthLabels[sleeveType] }}</small>
        </summary>
        <div class="fields">
          <small>{{ t('equipment.theTeamSharesADesignSleeve') }}</small>
          <div class="line">
            {{ t('editor.sleeves') }}
            <div class="row modes">
              <button
                v-for="(label, length) in lengthLabels"
                :key="length"
                :aria-pressed="sleeveType === length"
                @click="emit('sleeve', length)"
              >
                {{ label }}
              </button>
            </div>
          </div>
          <label v-if="canRepeat" class="check">
            <input
              type="checkbox"
              :checked="sleeves.repeat"
              @change="editJersey({ sleeves: { repeat: !sleeves.repeat } })"
            />
            {{ t('equipment.extendPatternToSleeves') }}
          </label>
          <KitColor
            v-if="!canRepeat || !sleeves.repeat"
            :label="t('editor.sleeves')"
            :colors="colors"
            :value="sleeves.color"
            @change="editJersey({ sleeves: { color: $event } })"
          />
          <KitCuff
            :label="t('equipment.cuff')"
            :colors="colors"
            :value="sleeves.cuff"
            @change="editJersey({ sleeves: { cuff: $event } })"
          />
        </div>
      </details>
      <details>
        <summary>{{ t('equipment.shouldersAndSidePanels') }}</summary>
        <div class="fields">
          <KitStripes
            :label="t('equipment.shoulders')"
            :value="shoulder"
            :colors="colors"
            @change="editJersey({ shoulder: $event })"
          />
          <KitRange
            v-if="shoulder.type !== 'none'"
            :label="t('equipment.lengthFromCollar')"
            :min="10"
            :max="100"
            :value="shoulder.length"
            @change="editJersey({ shoulder: { length: $event } })"
          />
          <KitSelect
            :label="t('equipment.sides')"
            :value="side.type"
            :options="sideLabels"
            @change="editJersey({ side: { type: $event } })"
          />
          <template v-if="side.type !== 'none'">
            <KitColor
              :label="t('equipment.inserts')"
              :colors="colors"
              :value="side.color"
              @change="editJersey({ side: { color: $event } })"
            />
            <KitRange
              :label="t('equipment.panelWidth')"
              :min="1"
              :max="6"
              :value="side.width"
              :factor="side.type === 'panel' ? 2 : 1"
              @change="editJersey({ side: { width: $event } })"
            />
          </template>
        </div>
      </details>
      <details>
        <summary>{{ t('equipment.shorts') }}</summary>
        <div class="fields">
          <KitColor
            :label="t('equipment.fabric')"
            :colors="colors"
            :value="shorts.color"
            @change="patch({ shorts: { color: $event } })"
          />
          <KitColor
            :label="t('player.number')"
            :colors="colors"
            :value="kit.shortsNumberColor"
            @change="patch({ shortsNumberColor: $event })"
          />
          <label class="check">
            <input
              type="checkbox"
              :checked="shorts.waist"
              @change="patch({ shorts: { waist: !shorts.waist } })"
            />
            {{ t('equipment.contrastWaistband') }}
          </label>
          <template v-if="shorts.waist">
            <KitColor
              :label="t('equipment.waistband')"
              :colors="colors"
              :value="shorts.waistColor"
              @change="patch({ shorts: { waistColor: $event } })"
            />
            <KitRange
              :label="t('equipment.waistbandWidth')"
              :min="12"
              :max="45"
              :value="shorts.waistWidth"
              :unit="t('equipment.mm')"
              @change="patch({ shorts: { waistWidth: $event } })"
            />
          </template>
          <KitStripes
            :label="t('equipment.sides')"
            :colors="colors"
            :value="shorts.side"
            @change="patch({ shorts: { side: $event } })"
          />
          <KitCuff
            :label="t('equipment.edging')"
            :colors="colors"
            :value="shorts.hem"
            @change="patch({ shorts: { hem: $event } })"
          />
        </div>
      </details>
      <details>
        <summary>
          {{ t('equipment.socks') }} <small>{{ sockLabels[socks.type] }}</small>
        </summary>
        <div class="fields">
          <KitSelect
            :label="t('equipment.pattern')"
            :options="sockLabels"
            :value="socks.type"
            @change="editSocks({ type: $event })"
          />
          <KitColor
            :label="t('equipment.fabric')"
            :colors="colors"
            :value="socks.color"
            @change="editSocks({ color: $event })"
          />
          <template v-if="socks.type !== 'solid'">
            <KitColor
              v-if="socks.type === 'top'"
              :label="t('equipment.top')"
              :colors="colors"
              :value="socks.topColor"
              @change="editSocks({ topColor: $event })"
            />
            <KitColor
              v-else
              :label="t('equipment.stripes')"
              :colors="colors"
              :value="socks.secondary"
              @change="editSocks({ secondary: $event })"
            />
            <KitColor
              v-if="socks.type !== 'top' && socks.type !== 'single'"
              :label="t('equipment.accentAlt')"
              :colors="colors"
              :value="socks.accent"
              @change="editSocks({ accent: $event })"
            />
            <KitRange
              v-if="socks.type === 'hoops'"
              :label="t('equipment.stripeCount')"
              :min="3"
              :max="10"
              :value="socks.count"
              unit=""
              @change="editSocks({ count: $event })"
            />
            <KitRange
              :label="
                socks.type === 'top' ? t('equipment.topWidth') : t('equipment.stripeThickness')
              "
              :min="5"
              :max="30"
              :value="socks.thickness"
              :factor="socks.type === 'top' ? 3 : 1"
              :unit="t('equipment.mm')"
              @change="editSocks({ thickness: $event })"
            />
            <KitRange
              v-if="socks.type !== 'top' && socks.type !== 'single'"
              :label="
                socks.type === 'hoops'
                  ? t('equipment.gapToAccentStripe')
                  : t('equipment.stripeSpacing')
              "
              :min="3"
              :max="18"
              :value="socks.gap"
              :unit="t('equipment.mm')"
              @change="editSocks({ gap: $event })"
            />
            <small v-if="socks.type === 'hoops'">
              {{ t('equipment.theGapShrinksAutomaticallyIfThe') }}
            </small>
          </template>
        </div>
      </details>
      <details v-if="!goalkeeper">
        <summary>
          {{ t('equipment.kitPresets') }}
          <small>{{ preset?.name ?? t('equipment.customDesign') }}</small>
        </summary>
        <div class="fields thumbnails">
          <KitThumbnail
            v-for="sample in kitPresets"
            :key="sample.id"
            :label="sample.name"
            :kit="sample"
            :selected="sample === preset"
            @click="emit('change', withMarkings(sample, kit))"
          />
        </div>
      </details>
      <div class="fields reset">
        <button @click="emit('change', presets[0])">{{ t('equipment.resetKit') }}</button>
      </div>
    </template>
  </section>
</template>

<style scoped>
.kit-editor nav {
  position: sticky;
  top: 0;
  z-index: 1;
  padding-block: 10px;
  background: #0c152e;
  border-bottom: 1px solid var(--line);
}
.kit-editor nav select {
  font-weight: 600;
  color: var(--teal);
}
@media (height < 650px), (width < 660px) {
  .kit-editor nav {
    position: static;
  }
}
.kit-editor .quick {
  padding-top: 12px;
  gap: 7px;
  border-bottom: 1px solid var(--line);
}
.kit-editor .reset {
  padding-top: 14px;
}
.dot {
  border: 1px solid #ffffff3b;
  border-radius: 50%;
}
.kit-editor :deep(label.check) {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}
.kit-editor :deep(input[type='checkbox']) {
  width: 16px;
  height: 16px;
  min-height: 0;
  margin: 0;
  cursor: pointer;
}
.kit-editor :deep(.thumbnails) {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}
</style>
