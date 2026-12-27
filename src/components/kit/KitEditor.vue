<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { PlayerData } from '../../game/player/appearance'
import type { SleeveType } from '../../game/player/player.config'
import {
  supportsSleevePattern,
  updateKit,
  type FootballKitConfig,
  type KitPatch,
} from '../../game/player/kit/config'
import {
  goalkeeperPresets,
  kitPresets,
  randomColors,
  randomDesign,
  randomKit,
  swapColors,
  withMarkings,
} from '../../game/player/kit/presets'
import PlayerIdentity from '../PlayerIdentity.vue'
import AccessoriesEditor from './AccessoriesEditor.vue'
import KitLibrary from './KitLibrary.vue'
import PrintEditor from './PrintEditor.vue'
import KitColor from './KitColor.vue'
import KitCuff from './KitCuff.vue'
import KitPattern from './KitPattern.vue'
import KitPicker from './KitPicker.vue'
import KitRange from './KitRange.vue'
import KitSelect from './KitSelect.vue'
import KitStripes from './KitStripes.vue'
import KitThumbnail from './KitThumbnail.vue'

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
const sections = computed(() => ({
  design: props.goalkeeper ? 'Вратарская форма' : 'Полевая форма',
  data: 'Игровые данные',
  print: 'Номера и фамилия',
  crest: 'Эмблемы',
  sponsors: 'Спонсоры и нашивки',
  gloves: 'Перчатки',
  boots: 'Бутсы',
  accessories: 'Аксессуары',
  library: 'Сохранённые комплекты',
}))
export type KitSection = keyof typeof sections.value
const section = defineModel<KitSection>('section', { required: true })
const roleLabels = { auto: 'Авто', outfield: 'Полевой', goalkeeper: 'Вратарь' }
const panel = ref<HTMLElement>()
watch(section, () => panel.value?.scrollTo(0, 0))
const presets = computed(() => (props.goalkeeper ? goalkeeperPresets : kitPresets))
const preset = computed(() =>
  presets.value.find(
    (item) =>
      item.jersey === props.kit.jersey &&
      item.shorts === props.kit.shorts &&
      item.socks === props.kit.socks &&
      item.colors === props.kit.colors,
  ),
)
function copyBranding() {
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
const colorLabels = { primary: 'Основной', secondary: 'Дополнительный', accent: 'Акцентный' }
const backLabels = { repeat: 'Повтор рисунка', solid: 'Однотонная', patch: 'Фон под номером' }
const collarLabels = { round: 'Круглый', v: 'V-образный', polo: 'Поло' }
const sideLabels = { none: 'Нет', stripe: 'Узкая полоса', panel: 'Широкая панель' }
const sockLabels = {
  solid: 'Однотонные',
  top: 'Контрастный верх',
  single: 'Одна полоса',
  double: 'Две полосы',
  triple: 'Три полосы',
  hoops: 'Вся длина в полоску',
}
const lengthLabels = { short: 'Короткие', long: 'Длинные' }

function patch(changes: KitPatch) {
  emit('change', updateKit(props.kit, changes))
}

function editJersey(changes: KitPatch['jersey']) {
  patch({ jersey: changes })
}

function editSocks(changes: KitPatch['socks']) {
  patch({ socks: changes })
}
</script>

<template>
  <section ref="panel" class="kit-editor" aria-label="Экипировка">
    <nav class="fields" aria-label="Разделы экипировки">
      <div class="row modes" role="group" aria-label="Роль">
        <button
          v-for="(label, role) in roleLabels"
          :key="role"
          :aria-pressed="player.role === role"
          @click="emit('player', { ...player, role })"
        >
          {{ label }}
        </button>
      </div>
      <select aria-label="Раздел экипировки" v-model="section">
        <option v-for="(label, key) in sections" :key="key" :value="key">{{ label }}</option>
      </select>
    </nav>
    <section v-if="section === 'data'" class="fields quick">
      <PlayerIdentity :player="player" @change="emit('player', $event)" />
      <span
        >В режиме «Авто» роль задаёт позиция. Если позиция не указана, № 1 становится
        вратарём.</span
      >
      <strong>Сейчас — {{ goalkeeper ? 'вратарь' : 'полевой игрок' }}</strong>
    </section>
    <template v-else-if="section === 'print' || section === 'crest' || section === 'sponsors'">
      <PrintEditor :kit="kit" :section="section" @change="emit('change', $event)" />
      <div class="fields reset">
        <button v-if="section === 'print'" @click="section = 'data'">Изменить имя и номер</button>
        <button v-else @click="copyBranding">
          Взять эмблему и спонсоров {{ goalkeeper ? 'полевой формы' : 'вратарской формы' }}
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
        <summary>Вратарские комплекты</summary>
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
      <section class="fields quick" aria-label="Быстрые действия">
        <button class="primary" @click="emit('change', randomKit(kit, otherKit, goalkeeper))">
          Случайная форма
        </button>
        <div class="row">
          <button @click="emit('change', randomColors(kit, otherKit, goalkeeper))">
            Случайные цвета
          </button>
          <button @click="emit('change', randomDesign(kit))">Случайный дизайн</button>
        </div>
      </section>
      <details>
        <summary>
          Общие цвета
          <small class="row">
            <span
              v-for="(color, key) in colors"
              :key="key"
              class="dot"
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
            Поменять основной и дополнительный
          </button>
        </div>
      </details>
      <details>
        <summary>
          Футболка
          <small v-if="jersey.pattern.type !== 'solid'">{{ backLabels[jersey.back] }}</small>
        </summary>
        <div class="fields">
          <KitColor
            label="Ткань"
            :colors="colors"
            :value="jersey.color"
            @change="editJersey({ color: $event })"
          />
          <KitSelect
            v-if="jersey.pattern.type !== 'solid'"
            label="Спина"
            :value="jersey.back"
            :options="backLabels"
            @change="editJersey({ back: $event })"
          />
          <KitColor
            label="Номер"
            :colors="colors"
            :value="kit.numberColor"
            @change="patch({ numberColor: $event })"
          />
          <KitColor
            label="Эмблема"
            :colors="colors"
            :value="kit.badgeColor"
            @change="patch({ badgeColor: $event })"
          />
        </div>
      </details>
      <KitPattern :kit="kit" @change="emit('change', $event)" />
      <details>
        <summary>
          Воротник <small>{{ collarLabels[collar.type] }}</small>
        </summary>
        <div class="fields">
          <KitSelect
            label="Вид"
            :value="collar.type"
            :options="collarLabels"
            @change="editJersey({ collar: { type: $event } })"
          />
          <KitColor
            label="Воротник"
            :colors="colors"
            :value="collar.color"
            @change="editJersey({ collar: { color: $event } })"
          />
          <KitRange
            label="Толщина"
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
            Окантовка
          </label>
          <KitColor
            v-if="collar.trim"
            label="Окантовка"
            :colors="colors"
            :value="collar.trimColor"
            @change="editJersey({ collar: { trimColor: $event } })"
          />
        </div>
      </details>
      <details>
        <summary>
          Рукава и манжеты <small>{{ lengthLabels[sleeveType] }}</small>
        </summary>
        <div class="fields">
          <small>Дизайн общий для команды. Длину рукавов можно выбрать для каждого игрока.</small>
          <div class="line">
            Рукава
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
            Продолжить рисунок на рукавах
          </label>
          <KitColor
            v-if="!canRepeat || !sleeves.repeat"
            label="Рукава"
            :colors="colors"
            :value="sleeves.color"
            @change="editJersey({ sleeves: { color: $event } })"
          />
          <KitCuff
            label="Манжета"
            :colors="colors"
            :value="sleeves.cuff"
            @change="editJersey({ sleeves: { cuff: $event } })"
          />
        </div>
      </details>
      <details>
        <summary>Плечи и боковые вставки</summary>
        <div class="fields">
          <KitStripes
            label="Плечи"
            :value="shoulder"
            :colors="colors"
            @change="editJersey({ shoulder: $event })"
          />
          <KitRange
            v-if="shoulder.type !== 'none'"
            label="Длина от воротника"
            :min="10"
            :max="100"
            :value="shoulder.length"
            @change="editJersey({ shoulder: { length: $event } })"
          />
          <KitSelect
            label="По бокам"
            :value="side.type"
            :options="sideLabels"
            @change="editJersey({ side: { type: $event } })"
          />
          <template v-if="side.type !== 'none'">
            <KitColor
              label="Вставки"
              :colors="colors"
              :value="side.color"
              @change="editJersey({ side: { color: $event } })"
            />
            <KitRange
              label="Ширина вставки"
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
        <summary>Шорты</summary>
        <div class="fields">
          <KitColor
            label="Ткань"
            :colors="colors"
            :value="shorts.color"
            @change="patch({ shorts: { color: $event } })"
          />
          <KitColor
            label="Номер"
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
            Контрастный пояс
          </label>
          <template v-if="shorts.waist">
            <KitColor
              label="Пояс"
              :colors="colors"
              :value="shorts.waistColor"
              @change="patch({ shorts: { waistColor: $event } })"
            />
            <KitRange
              label="Ширина пояса"
              :min="12"
              :max="45"
              :value="shorts.waistWidth"
              unit=" мм"
              @change="patch({ shorts: { waistWidth: $event } })"
            />
          </template>
          <KitStripes
            label="По бокам"
            :colors="colors"
            :value="shorts.side"
            @change="patch({ shorts: { side: $event } })"
          />
          <KitCuff
            label="Окантовка"
            :colors="colors"
            :value="shorts.hem"
            @change="patch({ shorts: { hem: $event } })"
          />
        </div>
      </details>
      <details>
        <summary>
          Гетры <small>{{ sockLabels[socks.type] }}</small>
        </summary>
        <div class="fields">
          <KitSelect
            label="Рисунок"
            :options="sockLabels"
            :value="socks.type"
            @change="editSocks({ type: $event })"
          />
          <KitColor
            label="Ткань"
            :colors="colors"
            :value="socks.color"
            @change="editSocks({ color: $event })"
          />
          <template v-if="socks.type !== 'solid'">
            <KitColor
              v-if="socks.type === 'top'"
              label="Верх"
              :colors="colors"
              :value="socks.topColor"
              @change="editSocks({ topColor: $event })"
            />
            <KitColor
              v-else
              label="Полосы"
              :colors="colors"
              :value="socks.secondary"
              @change="editSocks({ secondary: $event })"
            />
            <KitColor
              v-if="socks.type !== 'top' && socks.type !== 'single'"
              label="Акцент"
              :colors="colors"
              :value="socks.accent"
              @change="editSocks({ accent: $event })"
            />
            <KitRange
              v-if="socks.type === 'hoops'"
              label="Количество полос"
              :min="3"
              :max="10"
              :value="socks.count"
              unit=""
              @change="editSocks({ count: $event })"
            />
            <KitRange
              :label="socks.type === 'top' ? 'Ширина верха' : 'Толщина полосы'"
              :min="5"
              :max="30"
              :value="socks.thickness"
              :factor="socks.type === 'top' ? 3 : 1"
              unit=" мм"
              @change="editSocks({ thickness: $event })"
            />
            <KitRange
              v-if="socks.type !== 'top' && socks.type !== 'single'"
              :label="
                socks.type === 'hoops' ? 'Зазор до акцентной полосы' : 'Расстояние между полосами'
              "
              :min="3"
              :max="18"
              :value="socks.gap"
              unit=" мм"
              @change="editSocks({ gap: $event })"
            />
            <small v-if="socks.type === 'hoops'">
              Если полосы не помещаются по длине гетры, зазор автоматически уменьшается.
            </small>
          </template>
        </div>
      </details>
      <details v-if="!goalkeeper">
        <summary>
          Готовые комплекты <small>{{ preset?.name ?? 'Свой дизайн' }}</small>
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
        <button @click="emit('change', presets[0])">Сбросить настройки формы</button>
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
  width: 16px;
  height: 16px;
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
