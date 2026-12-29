<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import {
  generatePlayerAppearance,
  isGoalkeeper,
  maxSeed,
  parsePlayerJSON,
  randomSeed,
  resolveAppearance,
  serializePlayer,
  type AppearanceOverrides,
  type PlayerData,
} from '../game/player/appearance'
import {
  baseAppearance,
  sleeveTypes,
  eyeColors,
  hairColors,
  shoulderFields,
  skinTones,
  type BeardStyle,
  type BodyType,
  type HairStyle,
  type PlayerAppearance,
} from '../game/player/player.config'
import { closeUps, directions, type PreviewView } from '../game/camera/CameraManager'
import type { FootballKitConfig } from '../game/player/kit/config'
import type { AnimationCommand, AnimationView } from '../game/player/animations/AnimationView'
import AnimationEditor from './AnimationEditor.vue'
import MovementPanel from './MovementPanel.vue'
import type { MovementSnapshot, MovementCommand } from '../game/diagnostics/MovementDemo'
import PlayerIdentity from './PlayerIdentity.vue'
import ColorPalette from './ColorPalette.vue'
import KitEditor, { type KitSection } from './kit/KitEditor.vue'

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
const tabs = { appearance: 'Внешность', kit: 'Экипировка', animation: 'Анимации' }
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
  (visible) => emit('animationVisible', visible),
)
onBeforeUnmount(() => {
  if (tab.value === 'animation') emit('animationVisible', false)
})
const section = ref<KitSection>('design')
const sleeveKey = computed(() => goalkeeper.value ? 'goalkeeperSleeveType' : 'sleeveType')
function openSection(key: KitSection) {
  section.value = key
  tab.value = 'kit'
}

const buildLabels: Record<BodyType, string> = {
  slim: 'Худощавое',
  normal: 'Обычное',
  athletic: 'Атлетическое',
  strong: 'Мощное',
  stocky: 'Коренастое',
}
type Face = Omit<PlayerAppearance['face'], 'eyeColor'>
const faceFields: { [K in keyof Face]: { title: string; options: Record<Face[K], string> } } = {
  shape: {
    title: 'Форма лица',
    options: {
      oval: 'Овальная', round: 'Круглая', square: 'Квадратная',
      long: 'Вытянутая', wide: 'Широкая', narrow: 'Узкая',
    },
  },
  jaw: {
    title: 'Челюсть',
    options: { standard: 'Обычная', wide: 'Широкая', narrow: 'Узкая', square: 'Квадратная' },
  },
  nose: {
    title: 'Нос',
    options: { standard: 'Обычный', narrow: 'Узкий', wide: 'Широкий', long: 'Удлинённый' },
  },
  eyebrows: {
    title: 'Брови',
    options: {
      standard: 'Обычные', thin: 'Тонкие', thick: 'Густые',
      straight: 'Прямые', arched: 'Изогнутые',
    },
  },
}
const hairLabels: Record<HairStyle, string> = {
  bald: 'Без волос',
  buzzCut: 'Под машинку',
  short: 'Короткая',
  shortFade: 'Фейд',
  sidePart: 'Боковой пробор',
  slickBack: 'Зачёс назад',
  spiky: 'Короткий ёжик',
  medium: 'Средняя длина',
  messy: 'Растрёпанная',
  curlyShort: 'Короткие кудри',
  curlyMedium: 'Пышные кудри',
  afro: 'Афро',
  mohawk: 'Ирокез',
  long: 'До плеч',
  ponytail: 'Хвост',
  manBun: 'Пучок',
  receding: 'С залысинами',
}
const beardLabels: Record<BeardStyle, string> = {
  clean: 'Гладко выбрит',
  stubble: 'Лёгкая щетина',
  heavyStubble: 'Густая щетина',
  shortBeard: 'Короткая борода',
  fullBeard: 'Густая борода',
  goatee: 'Эспаньолка',
  mustache: 'Усы',
  mustacheGoatee: 'Усы и бородка',
}
const goalkeeper = computed(() => isGoalkeeper(player.value))

function inspect(event: Event) {
  const selector = event.target as HTMLSelectElement
  emit('inspect', selector.value as PreviewView)
  selector.selectedIndex = 0
}
const hairNames = [
  'Чёрный', 'Тёмно-коричневый', 'Коричневый', 'Светло-коричневый', 'Тёмно-русый',
  'Русый', 'Блонд', 'Платиновый блонд', 'Рыжий', 'Седой',
]
const eyeNames = ['Тёмно-карие', 'Карие', 'Светло-карие', 'Голубые', 'Зелёные', 'Серые']

const draft = ref('')
const importing = ref(false)
const message = ref('')
const jsonBox = ref<HTMLTextAreaElement>()
function dismissImport() {
  importing.value = false
  message.value = ''
  draft.value = ''
}
watch(() => props.selected, dismissImport)

function text(event: Event) {
  return (event.target as HTMLInputElement | HTMLSelectElement).value
}

// После выбора мышью фокус иначе остаётся на select и перехватывает
// буквенные команды. Текст и числа остаются в режиме ввода до Enter или blur.
function releasePicker(event: Event) {
  const field = event.target
  if (
    field instanceof HTMLSelectElement ||
    (field instanceof HTMLInputElement && ['range', 'color'].includes(field.type))
  ) field.blur()
}


function update(changes: Partial<PlayerData>) {
  message.value = ''
  emit('change', { ...player.value, ...changes })
}

function patch(changes: AppearanceOverrides) {
  update({ appearance: resolveAppearance(changes, a.value) })
}

function changeNumber(key: 'seed' | 'height' | 'weight', event: Event) {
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

function generate(seed: number) {
  update({ seed, appearance: generatePlayerAppearance(seed) })
}

async function showJSON(value = '') {
  message.value = ''
  draft.value = value
  importing.value = true
  await nextTick()
  jsonBox.value?.focus()
  jsonBox.value?.select()
}

async function copyJSON() {
  const payload = serializePlayer(player.value)
  try {
    await navigator.clipboard.writeText(payload)
    message.value = 'Конфигурация игрока скопирована.'
  } catch {
    await showJSON(payload)
    message.value = 'Выделенный JSON можно скопировать вручную.'
  }
}

function importJSON() {
  try {
    update(parsePlayerJSON(draft.value, player.value))
    importing.value = false
    draft.value = ''
    message.value = 'Конфигурация игрока восстановлена.'
  } catch (reason) {
    message.value = reason instanceof Error ? reason.message : 'Некорректный JSON.'
  }
}
</script>

<template>
  <aside
    class="appearance-editor"
    aria-label="Редактор футболиста"
    @change="releasePicker"
  >
    <header v-if="!movement">
      <div class="row heading">
        <div class="row tabs" role="group" aria-label="Раздел редактора">
          <button
            v-for="(label, key) in tabs"
            :key="key"
            :aria-pressed="tab === key"
            @click="tab = key"
          >
            {{ label }}
          </button>
        </div>
        <button class="icon close" title="Закрыть (E)" aria-label="Закрыть" @click="emit('close')">
          ×
        </button>
      </div>
      <div class="row modes">
        <button
          aria-label="Показать одного игрока"
          :aria-pressed="!team"
          @click="emit('mode', false)"
        >
          Игрок <kbd>6</kbd>
        </button>
        <button aria-label="Приблизить лицо" @click="emit('focusFace')">
          Лицо <kbd>C</kbd>
        </button>
        <button aria-label="Показать команду" :aria-pressed="team" @click="emit('mode', true)">
          Команда <kbd>7</kbd>
        </button>
      </div>
      <div class="row selection">
        <button
          class="icon"
          aria-label="Предыдущий футболист"
          @click="emit('select', (selected + players.length - 1) % players.length)"
        >‹</button>
        <select
          aria-label="Выбор футболиста"
          :value="selected"
          @change="emit('select', Number(text($event)))"
        >
          <option v-for="(item, index) in players" :key="index" :value="index">
            №{{ item.number }} · {{ item.firstName }} {{ item.surname }}{{ isGoalkeeper(item) ? ' · ВР' : '' }}
          </option>
        </select>
        <button
          class="icon"
          aria-label="Следующий футболист"
          @click="emit('select', (selected + 1) % players.length)"
        >›</button>
      </div>
      <div class="row views">
        <select aria-label="Ракурс" @change="inspect">
          <option value="" disabled selected>Ракурс</option>
          <option v-for="(label, key) in directions" :key="key" :value="key">{{ label }}</option>
        </select>
        <select aria-label="Крупный план" @change="inspect">
          <option value="" disabled selected>Крупный план</option>
          <option v-for="(label, key) in closeUps" :key="key" :value="key">{{ label }}</option>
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
      <MovementPanel
        v-if="movement"
        :view="movement"
        @command="emit('move', $event)"
      />
      <AnimationEditor
        v-else-if="animation"
        class="scroll"
        :view="animation"
        :team="team"
        @command="emit('animate', $event)"
        @demo="emit('demo', $event)"
      />
      <p v-else>Включите показ игроков в разделе Scene (Shift + H).</p>
    </template>
    <div v-show="tab === 'appearance'" class="scroll">
      <details open>
        <summary>Общие параметры</summary>
        <div class="fields">
          <div v-if="tab === 'appearance'" class="player-fields">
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
            <button @click="generate(player.seed)">Сгенерировать по seed</button>
          </div>
          <label class="line">
            Телосложение
            <select :value="a.bodyType" @change="patch({ bodyType: text($event) as BodyType })">
              <option v-for="(label, id) in buildLabels" :key="id" :value="id">{{ label }}</option>
            </select>
          </label>
          <div class="row">
            <label class="height">
              Рост, м
              <input
                type="range" min="1.6" max="2.05" step="0.01" :value="a.height"
                @input="changeNumber('height', $event)"
              />
            </label>
            <input
              type="number" class="measure" aria-label="Рост в метрах" min="1.6" max="2.05"
              step="0.01" :value="a.height.toFixed(2)" @change="changeNumber('height', $event)"
            />
          </div>
          <label class="line">
            Вес, кг
            <input
              type="number" min="45" max="140" :value="a.weight"
              @change="changeNumber('weight', $event)"
            />
          </label>
          <ColorPalette
            label="Цвет кожи"
            :colors="skinTones"
            :value="a.skinTone"
            @change="patch({ skinTone: $event })"
          />
        </div>
      </details>

      <details>
        <summary>Плечевой пояс <small>{{ buildLabels[a.bodyType] }}</small></summary>
        <div class="fields">
          <span>Ноль соответствует выбранному телосложению. Чем больше наклон, тем ниже край плеча.</span>
          <label v-for="(field, key) in shoulderFields" :key="key">
            <span class="row">
              {{ field.title }}
              <small>{{ a.shoulders[key] > 0 ? '+' : '' }}{{ a.shoulders[key] }} {{ field.unit }}</small>
            </span>
            <input
              type="range"
              :aria-label="field.title"
              :min="-field.limit"
              :max="field.limit"
              :value="a.shoulders[key]"
              @input="patch({ shoulders: { [key]: Number(text($event)) } })"
            />
          </label>
          <button @click="patch({ shoulders: baseAppearance.shoulders })">Сбросить настройки плеч</button>
        </div>
      </details>

      <details>
        <summary>Лицо <small>{{ faceFields.shape.options[a.face.shape] }}</small></summary>
        <div class="fields">
          <label v-for="(field, key) in faceFields" :key="key" class="line">
            {{ field.title }}
            <select :value="a.face[key]" @change="patch({ face: { [key]: text($event) } })">
              <option v-for="(label, id) in field.options" :key="id" :value="id">{{ label }}</option>
            </select>
          </label>
          <ColorPalette
            label="Цвет глаз" :colors="eyeColors" :names="eyeNames" :value="a.face.eyeColor"
            @change="patch({ face: { eyeColor: $event } })"
          />
        </div>
      </details>

      <details>
        <summary>Волосы <small>{{ hairLabels[a.hair.style] }}</small></summary>
        <div class="fields">
          <label class="line">
            Причёска
            <select :value="a.hair.style" @change="patch({ hair: { style: text($event) as HairStyle } })">
              <option v-for="(label, id) in hairLabels" :key="id" :value="id">{{ label }}</option>
            </select>
          </label>
          <ColorPalette
            label="Цвет волос" :colors="hairColors" :names="hairNames" :value="a.hair.color"
            @change="patch({ hair: { color: $event } })"
          />
        </div>
      </details>

      <details>
        <summary>Борода <small>{{ beardLabels[a.beard.style] }}</small></summary>
        <div class="fields">
          <label class="line">
            Тип бороды
            <select :value="a.beard.style" @change="patch({ beard: { style: text($event) as BeardStyle } })">
              <option v-for="(label, id) in beardLabels" :key="id" :value="id">{{ label }}</option>
            </select>
          </label>
          <ColorPalette
            label="Цвет бороды" :colors="hairColors" :names="hairNames" :value="a.beard.color"
            @change="patch({ beard: { color: $event } })"
          />
          <button v-if="a.beard.color !== a.hair.color" @click="patch({ beard: { color: a.hair.color } })">
            Под цвет волос
          </button>
        </div>
      </details>

      <details>
        <summary>Рукава и аксессуары</summary>
        <div class="fields">
          <div class="line">
            Рукава
            <div class="row modes">
              <button v-for="length in sleeveTypes" :key="length"
                :aria-pressed="a.accessories[sleeveKey] === length"
                @click="patch({ accessories: { [sleeveKey]: length } })"
              >{{ length === 'short' ? 'Короткие' : 'Длинные' }}</button>
            </div>
          </div>
          <button @click="openSection('boots')">Настроить бутсы</button>
          <button @click="openSection('accessories')">Настроить аксессуары</button>
        </div>
      </details>

      <section class="fields actions" aria-label="Генерация">
        <button class="primary" @click="generate(randomSeed())">Случайная внешность <kbd>G</kbd></button>
        <button @click="emit('generateAll')">Сгенерировать всех <kbd>Shift + G</kbd></button>
        <button @click="update({ appearance: resolveAppearance() })">Вернуть базовую модель</button>
      </section>
      <section class="fields exchange" aria-label="Импорт и экспорт">
        <div class="row">
          <button @click="copyJSON">Скопировать JSON</button>
          <button @click="showJSON()">Импортировать JSON</button>
        </div>
        <template v-if="importing">
          <textarea
            ref="jsonBox" v-model="draft" rows="6" spellcheck="false"
            aria-label="JSON игрока" placeholder="Вставьте JSON игрока или внешности"
          ></textarea>
          <div class="row">
            <button @click="dismissImport">Отмена</button>
            <button class="primary" @click="importJSON">Применить</button>
          </div>
        </template>
      </section>
    </div>
    <p v-if="message && tab === 'appearance'" role="status">{{ message }}</p>
  </aside>
</template>

<style scoped>
.appearance-editor {
  --teal: #54edd7;
  --line: #c5e0ff22;
  position: absolute;
  z-index: 3;
  top: 16px;
  right: 16px;
  width: min(326px, calc(100% - 32px));
  max-height: calc(100% - 32px);
  display: flex;
  flex-direction: column;
  background: #070e26f0;
  color: #fff;
  color-scheme: dark;
  font-size: 12px;
  line-height: 1.4;
  border: 1px solid var(--line);
  border-radius: 12px;
  box-shadow: 0 16px 42px #03081652;
  overflow: hidden;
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
  display: grid;
  gap: 9px;
  padding: 12px 14px;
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
.heading {
  justify-content: space-between;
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
:deep(:where(.kit-editor, .player-fields, .animation-editor, .movement) :is(button, select, input)) {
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
  padding: 0;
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
  display: inline-block;
  margin-left: 6px;
  padding: 1px 4px;
  border: 1px solid currentColor;
  border-radius: 4px;
  font: 10px Consolas, monospace;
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
  display: grid;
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
.height {
  display: flex;
  align-items: center;
  white-space: nowrap;
  gap: 10px;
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
  padding-top: 12px;
}
.exchange button {
  font-size: 11px;
  padding-inline: 3px;
}
textarea {
  font: 12px/1.4 Consolas, monospace;
  resize: vertical;
}
p {
  margin: 0;
  padding: 8px 14px;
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
