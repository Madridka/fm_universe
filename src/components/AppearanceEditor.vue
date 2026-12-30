<script setup lang="ts">
/** Редактирует внешность, экипировку и анимацию выбранной модели. */

import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AnimationEditor from '@/components/AnimationEditor.vue'
import ColorPalette from '@/components/ColorPalette.vue'
import KitEditor from '@/components/kit/KitEditor.vue'
import MovementPanel from '@/components/MovementPanel.vue'
import PlayerIdentity from '@/components/PlayerIdentity.vue'

import { closeUps, directions } from '@/game/camera/CameraManager'
import {
  generatePlayerAppearance,
  isGoalkeeper,
  maxSeed,
  parsePlayerJSON,
  randomSeed,
  resolveAppearance,
  serializePlayer,
} from '@/game/player/appearance'
import {
  baseAppearance,
  eyeColors,
  hairColors,
  shoulderFields,
  skinTones,
  sleeveTypes,
} from '@/game/player/player.config'
import { translateLabel } from '@/i18n'

import type { KitSection } from '@/components/kit/KitEditor.vue'
import type { PreviewView } from '@/game/camera/CameraManager'
import type { MovementCommand, MovementSnapshot } from '@/game/diagnostics/MovementDemo'
import type { AnimationCommand, AnimationView } from '@/game/player/animations/AnimationView'
import type { AppearanceOverrides, PlayerData } from '@/game/player/appearance'
import type { FootballKitConfig } from '@/game/player/kit/config'
import type { BeardStyle, BodyType, HairStyle, PlayerAppearance } from '@/game/player/player.config'

/** Переключает ракурс осмотра. */
const inspect = (event: Event) => {
  const selector = event.target as HTMLSelectElement
  emit('inspect', selector.value as PreviewView)
  selector.selectedIndex = 0
}

const { t } = useI18n()

const props = defineProps<{
  players: PlayerData[]
  selected: number
  team: boolean
  kit: FootballKitConfig
  otherKit: FootballKitConfig
  animation: AnimationView | null
  movement?: MovementSnapshot
}>()
const emit = defineEmits<{
  animate: [command: AnimationCommand]
  demo: [team: boolean]
  move: [command: MovementCommand]
  animationVisible: [visible: boolean]
  change: [player: PlayerData]
  kit: [kit: FootballKitConfig, goalkeeper: boolean]
  select: [index: number]
  mode: [team: boolean]
  focusFace: []
  inspect: [view: PreviewView]
  generateAll: []
  close: []
}>()
const player = computed(() => props.players[props.selected])
const a = computed(() => player.value.appearance)
const tabs = {
  get appearance() {
    return t('editor.appearance')
  },
  get kit() {
    return t('editor.equipment')
  },
  get animation() {
    return t('animation.animations')
  },
}
const tab = ref<keyof typeof tabs>('appearance')
defineExpose({
  openAnimations: () => {
    tab.value = 'animation'
  },
})
// Фаза нужна только на своей вкладке. Частые обновления всего редактора
// могут перезаписать неподтверждённое значение поля, например seed.
watch(
  () => tab.value === 'animation',
  visible => emit('animationVisible', visible),
)
onBeforeUnmount(() => {
  if (tab.value === 'animation') emit('animationVisible', false)
})
const section = ref<KitSection>('design')
const sleeveKey = computed(() => (goalkeeper.value ? 'goalkeeperSleeveType' : 'sleeveType'))
/** Показывает раздел редактора. */
const openSection = (key: KitSection) => {
  section.value = key
  tab.value = 'kit'
}

const buildLabels: Record<BodyType, string> = {
  get slim() {
    return t('editor.slim')
  },
  get normal() {
    return t('editor.regular')
  },
  get athletic() {
    return t('editor.athletic')
  },
  get strong() {
    return t('editor.powerful')
  },
  get stocky() {
    return t('editor.stocky')
  },
}
type Face = Omit<PlayerAppearance['face'], 'eyeColor'>
const faceFields: { [K in keyof Face]: { title: string; options: Record<Face[K], string> } } = {
  shape: {
    title: t('editor.faceShape'),
    options: {
      oval: t('editor.oval'),
      round: t('editor.round'),
      square: t('editor.square'),
      long: t('editor.long'),
      wide: t('editor.broad'),
      narrow: t('editor.narrow'),
    },
  },
  jaw: {
    title: t('editor.jaw'),
    options: {
      standard: t('editor.standard'),
      wide: t('editor.broad'),
      narrow: t('editor.narrow'),
      square: t('editor.square'),
    },
  },
  nose: {
    title: t('editor.nose'),
    options: {
      standard: t('editor.regularAlt'),
      narrow: t('editor.narrowAlt'),
      wide: t('editor.wide'),
      long: t('editor.elongated'),
    },
  },
  eyebrows: {
    title: t('editor.eyebrows'),
    options: {
      standard: t('editor.regularAltAlt'),
      thin: t('editor.thin'),
      thick: t('editor.thick'),
      straight: t('editor.straight'),
      arched: t('editor.arched'),
    },
  },
}
const hairLabels: Record<HairStyle, string> = {
  get bald() {
    return t('editor.bald')
  },
  get buzzCut() {
    return t('editor.buzzCut')
  },
  get short() {
    return t('editor.short')
  },
  get shortFade() {
    return t('editor.fade')
  },
  get sidePart() {
    return t('editor.sidePart')
  },
  get slickBack() {
    return t('editor.slickedBack')
  },
  get spiky() {
    return t('editor.spiky')
  },
  get medium() {
    return t('editor.mediumLength')
  },
  get messy() {
    return t('editor.tousled')
  },
  get curlyShort() {
    return t('editor.shortCurls')
  },
  get curlyMedium() {
    return t('editor.fullCurls')
  },
  get afro() {
    return t('editor.afro')
  },
  get mohawk() {
    return t('editor.mohawk')
  },
  get long() {
    return t('editor.shoulderLength')
  },
  get ponytail() {
    return t('editor.ponytail')
  },
  get manBun() {
    return t('editor.bun')
  },
  get receding() {
    return t('editor.receding')
  },
}
const beardLabels: Record<BeardStyle, string> = {
  get clean() {
    return t('editor.cleanShaven')
  },
  get stubble() {
    return t('editor.lightStubble')
  },
  get heavyStubble() {
    return t('editor.heavyStubble')
  },
  get shortBeard() {
    return t('editor.shortBeard')
  },
  get fullBeard() {
    return t('editor.fullBeard')
  },
  get goatee() {
    return t('editor.goatee')
  },
  get mustache() {
    return t('editor.moustache')
  },
  get mustacheGoatee() {
    return t('editor.moustacheAndGoatee')
  },
}
const goalkeeper = computed(() => isGoalkeeper(player.value))

const hairNames = computed(() => [
  t('editor.black'),
  t('editor.darkBrown'),
  t('editor.brown'),
  t('editor.lightBrown'),
  t('editor.darkBlond'),
  t('editor.sandyBlond'),
  t('editor.blond'),
  t('editor.platinumBlond'),
  t('editor.ginger'),
  t('editor.grey'),
])
const eyeNames = computed(() => [
  t('editor.darkBrownAlt'),
  t('editor.brownAlt'),
  t('editor.lightBrownAlt'),
  t('editor.blue'),
  t('editor.green'),
  t('editor.greyAlt'),
])

const draft = ref('')
const importing = ref(false)
const message = ref('')
const jsonBox = ref<HTMLTextAreaElement>()
/** Закрывает импорт конфигурации. */
const dismissImport = () => {
  importing.value = false
  message.value = ''
  draft.value = ''
}
watch(() => props.selected, dismissImport)

/** Читает значение поля ввода или списка. */
const text = (event: Event) => {
  return (event.target as HTMLInputElement | HTMLSelectElement).value
}

// После выбора мышью фокус иначе остаётся на select и перехватывает
// буквенные команды. Текст и числа остаются в режиме ввода до Enter или blur.
/** Освобождает состояние выбора. */
const releasePicker = (event: Event) => {
  const field = event.target
  if (
    field instanceof HTMLSelectElement ||
    (field instanceof HTMLInputElement && ['range', 'color'].includes(field.type))
  )
    field.blur()
}

/** Согласует состояние с текущими параметрами. */
const update = (changes: Partial<PlayerData>) => {
  message.value = ''
  emit('change', { ...player.value, ...changes })
}

/** Применяет частичное изменение. */
const patch = (changes: AppearanceOverrides) => {
  update({ appearance: resolveAppearance(changes, a.value) })
}

/** Применяет допустимое изменение роста, массы или начального значения генератора. */
const changeNumber = (key: 'seed' | 'height' | 'weight', event: Event) => {
  const field = event.target as HTMLInputElement
  const value = field.valueAsNumber
  const physical = key === 'height' || key === 'weight'
  if (!field.validity.valid || !Number.isFinite(value)) {
    field.value = String(physical ? a.value[key] : player.value[key])
    return
  }
  if (physical) patch({ [key]: value })
  else update({ [key]: value })
}

/** Запускает генерацию модели. */
const generate = (seed: number) => {
  update({ seed, appearance: generatePlayerAppearance(seed) })
}

/** Открывает представление конфигурации JSON. */
const showJSON = async (value = '') => {
  message.value = ''
  draft.value = value
  importing.value = true
  await nextTick()
  jsonBox.value?.focus()
  jsonBox.value?.select()
}

/** Копирует JSON игрока. */
const copyJSON = async () => {
  const payload = serializePlayer(player.value)
  try {
    await navigator.clipboard.writeText(payload)
    message.value = t('editor.playerConfigurationCopied')
  } catch {
    await showJSON(payload)
    message.value = t('editor.copyTheSelectedJsonManually')
  }
}

/** Восстанавливает конфигурацию из JSON. */
const importJSON = () => {
  try {
    update(parsePlayerJSON(draft.value, player.value))
    importing.value = false
    draft.value = ''
    message.value = t('editor.playerConfigurationRestored')
  } catch (reason) {
    message.value =
      reason instanceof Error ? translateLabel(reason.message) : t('editor.invalidJson')
  }
}
</script>

<template>
  <aside
    class="appearance-editor tw:absolute tw:top-4 tw:right-4 tw:flex tw:overflow-hidden tw:rounded-xl tw:text-white"
    :aria-label="t('editor.playerEditor')"
    @change="releasePicker"
  >
    <header class="tw:grid tw:px-3.5 tw:py-3" v-if="!movement">
      <div class="row heading tw:justify-between">
        <div class="row tabs" role="group" :aria-label="t('editor.editorSection')">
          <button
            v-for="(label, key) in tabs"
            :key="key"
            :aria-pressed="tab === key"
            @click="tab = key"
          >
            {{ translateLabel(label) }}
          </button>
        </div>
        <button
          class="icon close tw:p-0"
          :title="t('editor.closeE')"
          :aria-label="t('editor.close')"
          @click="emit('close')"
        >
          ×
        </button>
      </div>
      <div class="row modes">
        <button
          :aria-label="t('editor.showOnePlayer')"
          :aria-pressed="!team"
          @click="emit('mode', false)"
        >
          {{ t('editor.player') }} <kbd class="tw:ml-1.5 tw:inline-block tw:rounded-sm">6</kbd>
        </button>
        <button :aria-label="t('editor.zoomInOnFace')" @click="emit('focusFace')">
          {{ t('editor.face') }} <kbd class="tw:ml-1.5 tw:inline-block tw:rounded-sm">C</kbd>
        </button>
        <button :aria-label="t('editor.showTeam')" :aria-pressed="team" @click="emit('mode', true)">
          {{ t('editor.team') }} <kbd class="tw:ml-1.5 tw:inline-block tw:rounded-sm">7</kbd>
        </button>
      </div>
      <div class="row selection">
        <button
          class="icon tw:p-0"
          :aria-label="t('editor.previousPlayer')"
          @click="emit('select', (selected + players.length - 1) % players.length)"
        >
          ‹
        </button>
        <select
          :aria-label="t('editor.selectPlayer')"
          :value="selected"
          @change="emit('select', Number(text($event)))"
        >
          <option v-for="(item, index) in players" :key="index" :value="index">
            №{{ item.number }} · {{ item.firstName }} {{ item.surname
            }}{{ isGoalkeeper(item) ? t('editor.gk') : '' }}
          </option>
        </select>
        <button
          class="icon tw:p-0"
          :aria-label="t('editor.nextPlayer')"
          @click="emit('select', (selected + 1) % players.length)"
        >
          ›
        </button>
      </div>
      <div class="row views">
        <select :aria-label="t('editor.viewAngle')" @change="inspect">
          <option value="" disabled selected>{{ t('editor.viewAngle') }}</option>
          <option v-for="(label, key) in directions" :key="key" :value="key">
            {{ translateLabel(label) }}
          </option>
        </select>
        <select :aria-label="t('editor.closeUp')" @change="inspect">
          <option value="" disabled selected>{{ t('editor.closeUp') }}</option>
          <option v-for="(label, key) in closeUps" :key="key" :value="key">
            {{ translateLabel(label) }}
          </option>
        </select>
      </div>
    </header>

    <KitEditor
      v-if="tab === 'kit'"
      class="scroll"
      v-model:section="section"
      :kit="kit"
      :other-kit="otherKit"
      :player="player"
      :goalkeeper="goalkeeper"
      :sleeve-type="a.accessories[sleeveKey]"
      @change="(kit, role = goalkeeper) => emit('kit', kit, role)"
      @player="update"
      @sleeve="patch({ accessories: { [sleeveKey]: $event } })"
    />
    <template v-if="tab === 'animation'">
      <MovementPanel v-if="movement" :view="movement" @command="emit('move', $event)" />
      <AnimationEditor
        v-else-if="animation"
        class="scroll"
        :view="animation"
        :team="team"
        @command="emit('animate', $event)"
        @demo="emit('demo', $event)"
      />
      <p class="tw:m-0 tw:px-3.5 tw:py-2" v-else>{{ t('editor.enablePlayersInSceneShiftH') }}</p>
    </template>
    <div v-show="tab === 'appearance'" class="scroll">
      <details open>
        <summary>{{ t('editor.generalSettings') }}</summary>
        <div class="fields">
          <div v-if="tab === 'appearance'" class="player-fields tw:grid">
            <PlayerIdentity :player="player" @change="update" />
          </div>
          <div class="row seed">
            <label>
              Seed
              <input
                type="number"
                min="0"
                :max="maxSeed"
                :value="player.seed"
                @change="changeNumber('seed', $event)"
              />
            </label>
            <button @click="generate(player.seed)">{{ t('editor.generateFromSeed') }}</button>
          </div>
          <label class="line">
            {{ t('editor.build') }}
            <select :value="a.bodyType" @change="patch({ bodyType: text($event) as BodyType })">
              <option v-for="(label, id) in buildLabels" :key="id" :value="id">
                {{ translateLabel(label) }}
              </option>
            </select>
          </label>
          <div class="row">
            <label class="height tw:flex tw:items-center tw:gap-2.5 tw:whitespace-nowrap">
              {{ t('editor.heightM') }}
              <input
                type="range"
                min="1.6"
                max="2.05"
                step="0.01"
                :value="a.height"
                @input="changeNumber('height', $event)"
              />
            </label>
            <input
              type="number"
              class="measure"
              :aria-label="t('editor.heightInMetres')"
              min="1.6"
              max="2.05"
              step="0.01"
              :value="a.height.toFixed(2)"
              @change="changeNumber('height', $event)"
            />
          </div>
          <label class="line">
            {{ t('editor.weightKg') }}
            <input
              type="number"
              min="45"
              max="140"
              :value="a.weight"
              @change="changeNumber('weight', $event)"
            />
          </label>
          <ColorPalette
            :label="t('editor.skinTone')"
            :colors="skinTones"
            :value="a.skinTone"
            @change="patch({ skinTone: $event })"
          />
        </div>
      </details>

      <details>
        <summary>
          {{ t('editor.shoulders') }} <small>{{ buildLabels[a.bodyType] }}</small>
        </summary>
        <div class="fields">
          <span>{{ t('editor.zeroMatchesTheSelectedBuildA') }}</span>
          <label v-for="(field, key) in shoulderFields" :key="key">
            <span class="row">
              {{ translateLabel(field.title) }}
              <small
                >{{ a.shoulders[key] > 0 ? '+' : '' }}{{ a.shoulders[key] }}
                {{ translateLabel(field.unit) }}</small
              >
            </span>
            <input
              type="range"
              :aria-label="translateLabel(field.title)"
              :min="-field.limit"
              :max="field.limit"
              :value="a.shoulders[key]"
              @input="patch({ shoulders: { [key]: Number(text($event)) } })"
            />
          </label>
          <button @click="patch({ shoulders: baseAppearance.shoulders })">
            {{ t('editor.resetShoulders') }}
          </button>
        </div>
      </details>

      <details>
        <summary>
          {{ t('editor.face') }} <small>{{ faceFields.shape.options[a.face.shape] }}</small>
        </summary>
        <div class="fields">
          <label v-for="(field, key) in faceFields" :key="key" class="line">
            {{ translateLabel(field.title) }}
            <select :value="a.face[key]" @change="patch({ face: { [key]: text($event) } })">
              <option v-for="(label, id) in field.options" :key="id" :value="id">
                {{ translateLabel(label) }}
              </option>
            </select>
          </label>
          <ColorPalette
            :label="t('editor.eyeColour')"
            :colors="eyeColors"
            :names="eyeNames"
            :value="a.face.eyeColor"
            @change="patch({ face: { eyeColor: $event } })"
          />
        </div>
      </details>

      <details>
        <summary>
          {{ t('editor.hair') }} <small>{{ hairLabels[a.hair.style] }}</small>
        </summary>
        <div class="fields">
          <label class="line">
            {{ t('editor.hairstyle') }}
            <select
              :value="a.hair.style"
              @change="patch({ hair: { style: text($event) as HairStyle } })"
            >
              <option v-for="(label, id) in hairLabels" :key="id" :value="id">
                {{ translateLabel(label) }}
              </option>
            </select>
          </label>
          <ColorPalette
            :label="t('editor.hairColour')"
            :colors="hairColors"
            :names="hairNames"
            :value="a.hair.color"
            @change="patch({ hair: { color: $event } })"
          />
        </div>
      </details>

      <details>
        <summary>
          {{ t('editor.beard') }} <small>{{ beardLabels[a.beard.style] }}</small>
        </summary>
        <div class="fields">
          <label class="line">
            {{ t('editor.beardStyle') }}
            <select
              :value="a.beard.style"
              @change="patch({ beard: { style: text($event) as BeardStyle } })"
            >
              <option v-for="(label, id) in beardLabels" :key="id" :value="id">
                {{ translateLabel(label) }}
              </option>
            </select>
          </label>
          <ColorPalette
            :label="t('editor.beardColour')"
            :colors="hairColors"
            :names="hairNames"
            :value="a.beard.color"
            @change="patch({ beard: { color: $event } })"
          />
          <button
            v-if="a.beard.color !== a.hair.color"
            @click="patch({ beard: { color: a.hair.color } })"
          >
            {{ t('editor.matchHair') }}
          </button>
        </div>
      </details>

      <details>
        <summary>{{ t('editor.sleevesAndAccessories') }}</summary>
        <div class="fields">
          <div class="line">
            {{ t('editor.sleeves') }}
            <div class="row modes">
              <button
                v-for="length in sleeveTypes"
                :key="length"
                :aria-pressed="a.accessories[sleeveKey] === length"
                @click="patch({ accessories: { [sleeveKey]: length } })"
              >
                {{ length === 'short' ? t('editor.shortAlt') : t('editor.longAlt') }}
              </button>
            </div>
          </div>
          <button @click="openSection('boots')">{{ t('editor.customiseBoots') }}</button>
          <button @click="openSection('accessories')">
            {{ t('editor.customiseAccessories') }}
          </button>
        </div>
      </details>

      <section class="fields actions" :aria-label="t('editor.generation')">
        <button class="primary" @click="generate(randomSeed())">
          {{ t('editor.randomAppearance') }}
          <kbd class="tw:ml-1.5 tw:inline-block tw:rounded-sm">G</kbd>
        </button>
        <button @click="emit('generateAll')">
          {{ t('editor.generateAll') }}
          <kbd class="tw:ml-1.5 tw:inline-block tw:rounded-sm">Shift + G</kbd>
        </button>
        <button @click="update({ appearance: resolveAppearance() })">
          {{ t('editor.restoreBaseModel') }}
        </button>
      </section>
      <section class="fields exchange tw:pt-3" :aria-label="t('editor.importAndExport')">
        <div class="row">
          <button @click="copyJSON">{{ t('editor.copyJson') }}</button>
          <button @click="showJSON()">{{ t('editor.importJson') }}</button>
        </div>
        <template v-if="importing">
          <textarea
            ref="jsonBox"
            v-model="draft"
            rows="6"
            spellcheck="false"
            :aria-label="t('editor.playerJson')"
            :placeholder="t('editor.pastePlayerOrAppearanceJson')"
          ></textarea>
          <div class="row">
            <button @click="dismissImport">{{ t('editor.cancel') }}</button>
            <button class="primary" @click="importJSON">{{ t('laboratory.apply') }}</button>
          </div>
        </template>
      </section>
    </div>
    <p class="tw:m-0 tw:px-3.5 tw:py-2" v-if="message && tab === 'appearance'" role="status">
      {{ message }}
    </p>
  </aside>
</template>

<style scoped>
.appearance-editor {
  --teal: #54edd7;
  --line: #c5e0ff22;
  z-index: 3;
  width: min(326px, calc(100% - 32px));
  max-height: calc(100% - 32px);
  flex-direction: column;
  background: #070e26f0;
  color-scheme: dark;
  font-size: 12px;
  line-height: 1.4;
  border: 1px solid var(--line);
  box-shadow: 0 16px 42px #03081652;
  text-align: left;
  touch-action: pan-y;
}
.appearance-editor,
.appearance-editor *,
:deep(:where(.kit-editor, .player-fields, .animation-editor, .movement) *) {
  box-sizing: border-box;
  min-width: 0;
}
header {
  gap: 9px;
  border-bottom: 1px solid var(--line);
}
.scroll {
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: #50627d transparent;
}
:deep(.row) {
  display: flex;
  align-items: center;
  gap: 7px;
}

.tabs {
  flex: 1;
  gap: 3px;
}
.tabs button {
  flex: auto;
  width: auto;
  padding: 4px 2px;
  font-size: 12px;
  color: #abbdd5;
  background: none;
  border-color: transparent;
}
.tabs button[aria-pressed='true'] {
  background: #24efda1c;
  color: var(--teal);
  border-color: #24efda70;
}
button,
select,
input,
textarea,
:deep(
  :where(.kit-editor, .player-fields, .animation-editor, .movement) :is(button, select, input)
) {
  font: inherit;
  color: white;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #152038;
  padding: 6px 7px;
  width: 100%;
  min-height: 31px;
  accent-color: var(--teal);
}
:deep(select),
:deep(button),
:deep(summary),
:deep(input[type='range']) {
  cursor: pointer;
}
button,
:deep(:where(.kit-editor, .animation-editor, .movement) button) {
  font-weight: 550;
}
button:hover,
:deep(select:hover),
:deep(:where(.kit-editor, .animation-editor, .movement) button:enabled:hover) {
  border-color: #54edd785;
}
button:focus-visible,
input:focus-visible,
textarea:focus-visible,
select:focus-visible,
summary:focus-visible,
:deep(:is(.kit-editor, .player-fields, .animation-editor, .movement) :focus-visible) {
  outline: 2px solid var(--teal);
  outline-offset: -2px;
}
.icon {
  flex: 0 0 30px;
  font-size: 21px;
  line-height: 1;
}
.close {
  background: transparent;
  color: #d3deef;
}
:deep(.modes) {
  gap: 3px;
}
:deep(.modes button) {
  color: #b7c8e1;
  padding-inline: 3px;
}
:deep(.modes button[aria-pressed='true']) {
  background: #24efda1c;
  border-color: #24efda70;
  color: var(--teal);
}
kbd {
  padding: 1px 4px;
  border: 1px solid currentColor;
  font:
    10px Consolas,
    monospace;
  opacity: 0.75;
}
:deep(details) {
  border-bottom: 1px solid var(--line);
}
:deep(summary) {
  list-style: none;
  padding: 12px 14px;
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  font-weight: 600;
}
:deep(summary::-webkit-details-marker) {
  display: none;
}
:deep(summary::after) {
  content: '';
  width: 6px;
  height: 6px;
  border: solid currentColor;
  border-width: 0 1.5px 1.5px 0;
  transform: rotate(45deg);
  margin: -3px 4px 0 auto;
}
:deep(summary:has(small)::after) {
  margin-left: 3px;
}
:deep(details[open] summary::after) {
  transform: rotate(225deg);
  margin-top: 3px;
}
:deep(details[open] summary),
:deep(summary:hover),
p {
  color: var(--teal);
}
:deep(small) {
  margin-left: auto;
  color: #abbdd5;
  font-size: 11px;
  font-weight: 400;
}
:deep(.fields) {
  display: grid;
  gap: 10px;
  padding: 0 14px 15px;
  color: #cdd8e7;
}
.player-fields {
  gap: inherit;
}
label,
:deep(:where(.kit-editor, .player-fields, .animation-editor) label) {
  display: grid;
  gap: 4px;
}
.row label {
  flex: 1;
}
:deep(.line) {
  display: grid;
  grid-template-columns: 39% 1fr;
  align-items: center;
  gap: 5px;
}

:deep(input[type='range']) {
  margin: 0;
  padding: 0;
}
.measure {
  width: 69px;
}
.actions {
  padding-block: 14px;
  gap: 7px;
}
.seed {
  align-items: end;
}
.seed label {
  flex-basis: 110px;
}
.seed button {
  width: auto;
}
:deep(.primary) {
  background: var(--teal);
  color: #071627;
}
:deep(.primary:hover) {
  background: #8af8e7;
}
.exchange {
  border-top: 1px solid var(--line);
}
.exchange button {
  font-size: 11px;
  padding-inline: 3px;
}
textarea {
  font:
    12px/1.4 Consolas,
    monospace;
  resize: vertical;
}
p {
  border-top: 1px solid var(--line);
}
@media (width < 660px) {
  .appearance-editor {
    inset: auto 8px 8px;
    width: auto;
    max-height: calc(47% - 8px);
  }
  header {
    padding: 8px 10px;
    gap: 6px;
  }
}
@media (max-width: 360px) {
  header kbd {
    display: none;
  }
}
@media (max-height: 490px) {
  .appearance-editor {
    overflow-y: auto;
  }
  .scroll {
    overflow: visible;
  }
}
</style>
