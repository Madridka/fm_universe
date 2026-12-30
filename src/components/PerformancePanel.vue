<script setup lang="ts">
/** Объединяет настройки нагрузочной сцены, запуск замеров и отчёты. */

import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import BenchmarkResults from '@/components/BenchmarkResults.vue'
import InventoryTable from '@/components/InventoryTable.vue'
import MemoryResults from '@/components/MemoryResults.vue'
import PerformanceMonitor from '@/components/PerformanceMonitor.vue'

import { testCameraNames } from '@/game/config/camera.config'
import { groups, testSequence, timings } from '@/game/diagnostics/Benchmark'
import { memoryTests } from '@/game/diagnostics/MemoryTest'
import { defaultOptions, layers } from '@/game/diagnostics/SceneDiagnostics'
import { playerCounts } from '@/game/diagnostics/TestSquad'
import { maxSeed, randomSeed } from '@/game/player/appearance'
import { translateLabel } from '@/i18n'

import type { TestGroup } from '@/game/diagnostics/Benchmark'
import type { Diagnostics, DiagnosticState, LiveStats } from '@/game/diagnostics/Diagnostics'
import type { RenderOptions } from '@/game/diagnostics/SceneDiagnostics'

const { t } = useI18n()

const props = defineProps<{
  opened: boolean
  info: LiveStats | null
  state: DiagnosticState
  tools: Diagnostics
}>()
defineEmits<{ toggle: []; animations: [] }>()

const tabs = ['Monitor', 'Scene', 'Players', 'Cameras', 'Benchmark', 'Memory', 'Results'] as const
const tab = ref<(typeof tabs)[number]>('Monitor')
const folded = ref(false)
const compact = ref(false)
const content = ref<HTMLElement>()
const scales = [1, 0.75, 0.5, 0.25] as const
const options = computed(() => props.state.options)
const manual = computed(() => props.state.manual)
const progress = computed(() => props.state.progress)
const seed = ref(manual.value.seed)
const validSeed = computed(
  () => Number.isInteger(seed.value) && seed.value >= 0 && seed.value <= maxSeed,
)
const included = ref<Record<TestGroup, boolean>>({
  Baseline: true,
  Isolation: true,
  Resolution: true,
  Cameras: true,
  Stress: false,
})
const selected = computed(() => groups.filter(group => included.value[group]))
const sequence = computed(() => testSequence(selected.value))
const minimized = ref(false)

watch(
  () => props.state.report,
  report => {
    if (report) tab.value = 'Results'
  },
)
watch(
  () => props.state.memory,
  memory => {
    if (memory) tab.value = 'Memory'
  },
)
watch(
  () => !!progress.value,
  () => {
    minimized.value = false
    folded.value = false
    compact.value = false
    content.value?.scrollTo(0, 0)
  },
)
watch(tab, () => content.value?.scrollTo(0, 0))
watch(
  () => manual.value.seed,
  value => {
    seed.value = value
  },
)

/** Передаёт параметры сценарию. */
const configure = (changes: Partial<RenderOptions>) => {
  props.tools.configure({ ...options.value, ...changes })
}

/** Ограничивает значение заданным порогом. */
const setLimit = (event: Event) => {
  configure({ pixelRatioLimit: Number((event.target as HTMLSelectElement).value) })
}

/** Запускает выбранный сценарий. */
const launch = (mode: keyof typeof timings) => {
  const { scale, pixelRatioLimit } = options.value
  props.tools.benchmark({
    mode,
    groups: [...selected.value],
    seed: seed.value,
    scale,
    pixelRatioLimit,
  })
}
</script>

<template>
  <aside
    v-if="opened || progress"
    class="debug"
    :class="{
      compact: compact || folded || progress,
      wide: !compact && !folded && !progress && ['Results', 'Memory'].includes(tab),
    }"
    aria-label="Performance Monitor"
  >
    <template v-if="progress">
      <header>
        <strong
          >{{ progress.index + 1 }} / {{ progress.total }} ·
          {{ translateLabel(progress.phase) }}</strong
        >
        <button v-if="opened" @click="minimized = !minimized">
          {{ minimized ? t('laboratory.details') : t('laboratory.collapse') }}
        </button>
        <button class="stop" @click="tools.stop()">{{ t('laboratory.stop') }}</button>
      </header>
      <p>
        {{ translateLabel(progress.name) }} {{ t('laboratory.next') }}
        {{ progress.total - progress.index - 1 }}
      </p>
      <progress
        :value="progress.index + progress.fraction"
        :max="progress.total"
        :aria-label="t('laboratory.overallProgress')"
      />
      <p v-if="opened && !minimized">
        {{ t('laboratory.settingsLockedInterruptedMeasurementsRestartWhen') }}
      </p>
    </template>
    <template v-else>
      <header>
        <strong>Performance Monitor</strong>
        <button v-if="!folded" @click="compact = !compact">
          {{ compact ? 'Detailed' : 'Compact' }}
        </button>
        <button
          :aria-label="folded ? t('laboratory.expand') : t('laboratory.collapse')"
          @click="folded = !folded"
        >
          {{ folded ? '+' : '−' }}
        </button>
        <button :aria-label="t('laboratory.closeMonitor')" @click="$emit('toggle')">×</button>
      </header>
      <template v-if="!folded">
        <nav v-if="!compact && !state.movement" :aria-label="t('laboratory.diagnostics')">
          <button v-for="name in tabs" :key="name" :aria-pressed="tab === name" @click="tab = name">
            {{ name }}
          </button>
          <button v-if="!state.testing" @click="$emit('animations')">
            {{ t('laboratory.animationsAndMovement') }}
          </button>
        </nav>
        <div v-if="state.testing && !compact" class="test">
          <span v-if="state.movement"
            >{{ t('laboratory.movementSeed') }} {{ state.movement.seed }}</span
          >
          <span v-else
            >{{ manual.count }} {{ t('laboratory.playersAlt') }} {{ manual.camera }} · seed
            {{ manual.seed }}</span
          >
          <button @click="tools.exit()">{{ t('laboratory.toEditor') }}</button>
        </div>
        <div ref="content" class="content">
          <p v-if="state.issue" role="alert">{{ translateLabel(state.issue) }}</p>
          <template v-if="compact || tab === 'Monitor' || state.movement">
            <PerformanceMonitor v-if="info" v-bind="info" :compact="compact" />
            <p v-else>{{ t('laboratory.collectingStatistics') }}</p>
          </template>
          <template v-else-if="tab === 'Scene'">
            <h3>Scene Diagnostics</h3>
            <div class="row">
              <span>{{ t('laboratory.rendering') }}</span>
              <button
                v-for="scale in scales"
                :key="scale"
                :aria-pressed="options.scale === scale"
                @click="configure({ scale })"
              >
                {{ scale * 100 }}%
              </button>
            </div>
            <label class="row"
              >{{ t('laboratory.pixelRatioLimit') }}
              <select :value="options.pixelRatioLimit" @change="setLimit">
                <option v-for="cap in [1, 1.25, 1.5, 1.75, 2, 3, 4]" :key="cap" :value="cap">
                  {{ cap }}
                </option>
              </select>
            </label>
            <div class="row">
              <span
                >{{ t('laboratory.buffer') }}
                {{ info?.snapshot.environment.resolution ?? '…' }}</span
              >
              <button @click="tools.configure(defaultOptions)">
                {{ t('laboratory.resetScene') }}
              </button>
            </div>
            <details v-if="info">
              <summary>{{ t('laboratory.geometryByCategory') }}</summary>
              <InventoryTable :rows="info.inventory.categories" />
              <p>
                {{ t('laboratory.includesHiddenObjectsAndInstancesPlayer') }}
              </p>
            </details>
            <p>
              {{ t('laboratory.graphicsSettingsApplyOnEntering3d') }}
            </p>
            <label v-for="(label, key) in layers" :key="key" class="row layer">
              {{ translateLabel(label) }}
              <input
                type="checkbox"
                :checked="options[key]"
                @change="configure({ [key]: !options[key] })"
              />
            </label>
          </template>
          <template v-else-if="tab === 'Players' || tab === 'Benchmark'">
            <div class="row">
              <label for="test-seed">Seed</label>
              <input
                id="test-seed"
                v-model.number="seed"
                type="number"
                min="0"
                :max="maxSeed"
                step="1"
              />
              <button @click="seed = randomSeed()">{{ t('laboratory.newSeed') }}</button>
            </div>
            <p v-if="!validSeed" role="alert">
              {{ t('laboratory.enterAnIntegerFrom0To') }} {{ maxSeed }}.
            </p>
            <template v-if="tab === 'Players'">
              <h3>{{ t('laboratory.loadScene433') }}</h3>
              <div class="actions">
                <button
                  v-for="count in playerCounts"
                  :key="count"
                  :disabled="!validSeed"
                  :aria-pressed="state.testing && manual.count === count"
                  @click="tools.show(count, seed)"
                >
                  {{ count }}
                </button>
              </div>
              <p>
                {{ t('laboratory.selectANumberToStartEach') }}
              </p>
              <button
                class="primary"
                :disabled="!validSeed"
                @click="tools.show(manual.count, seed)"
              >
                {{ state.testing ? t('laboratory.recreate') : t('laboratory.startTest') }} ·
                {{ manual.count }} {{ t('laboratory.players') }}
              </button>
              <template v-if="info?.inventory.player.length">
                <h3>
                  {{ state.testing ? t('laboratory.first') : t('laboratory.selected') }}
                  {{ t('laboratory.player') }}
                </h3>
                <InventoryTable :rows="info.inventory.player" />
                <p>{{ t('laboratory.clothingBodyAndAccessoriesShareA') }}</p>
              </template>
            </template>
            <template v-else>
              <h3>{{ t('laboratory.automaticBenchmark') }}</h3>
              <p>
                {{ t('laboratory.fullSceneScale') }} {{ options.scale * 100
                }}{{ t('laboratory.limit') }} {{ options.pixelRatioLimit
                }}{{ t('laboratory.currentSettingsWillBeRestoredAfter') }}
              </p>
              <label v-for="group in groups" :key="group" class="row layer">
                {{ group }} {{ group === 'Stress' ? t('laboratory.value44Characters') : '' }}
                <input v-model="included[group]" type="checkbox" />
              </label>
              <details>
                <summary>
                  {{ t('laboratory.scenariosWithBaselines') }} {{ sequence.length }}
                </summary>
                <p v-for="item in sequence" :key="item.id">
                  {{ item.id }}. {{ translateLabel(item.name) }} · {{ item.camera }}
                </p>
              </details>
              <button
                v-for="({ warmup, measure }, mode) in timings"
                :key="mode"
                class="run"
                :disabled="!validSeed || !sequence.length"
                @click="launch(mode)"
              >
                <strong>{{ mode }} Benchmark</strong>
                <span
                  >{{ warmup / 1000 }} {{ t('laboratory.sWarmUp') }} {{ measure / 1000 }}
                  {{ t('laboratory.sMeasurement') }}</span
                >
              </button>
              <p>
                {{ t('laboratory.useAProductionBuildForComparison') }}
              </p>
            </template>
          </template>
          <template v-else-if="tab === 'Cameras'">
            <p>
              {{ t('laboratory.choosingAViewOpensTheLoad') }}
            </p>
            <button
              v-for="(camera, i) in testCameraNames"
              :key="camera"
              class="run"
              :disabled="!manual.count && camera === 'Character'"
              :aria-pressed="state.testing && manual.camera === camera"
              @click="tools.camera(camera)"
            >
              {{ camera }} <kbd>{{ i + 1 }}</kbd>
            </button>
            <p>{{ t('laboratory.all22CoversBothTeamsAdjust') }}</p>
          </template>
          <template v-else-if="tab === 'Memory'">
            <h3>{{ t('laboratory.lifecycle10RepetitionsEach') }}</h3>
            <button
              v-for="(label, mode) in memoryTests"
              :key="mode"
              class="run"
              @click="tools.memoryTest(mode)"
            >
              {{ translateLabel(label) }}
            </button>
            <p>
              {{ t('laboratory.theSecondTestChangesOneModel') }}
            </p>
            <MemoryResults v-if="state.memory" :report="state.memory" />
          </template>
          <template v-else-if="tab === 'Results'">
            <BenchmarkResults v-if="state.report" :report="state.report" :tools="tools" />
            <p v-else>
              {{ t('laboratory.startASeriesInBenchmarkResults') }}
            </p>
          </template>
        </div>
      </template>
    </template>
  </aside>
</template>

<style>
.debug {
  position: absolute;
  z-index: 2;
  left: 16px;
  top: 16px;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: min(390px, calc(100% - 32px));
  max-height: calc(100% - 84px);
  padding: 12px 14px;
  background: #070e26f2;
  border: 1px solid #c5e0ff22;
  border-left: 3px solid #24efda;
  border-radius: 10px;
  color-scheme: dark;
  font:
    13px/1.45 system-ui,
    sans-serif;
  box-shadow: 0 4px 20px #03081630;
}
.debug.wide {
  width: min(740px, calc(100% - 32px));
}
.debug.compact {
  width: min(334px, calc(100% - 32px));
}
.debug .content,
.debug .scroll {
  overflow: auto;
  scrollbar-color: #50627d transparent;
  scrollbar-width: thin;
  overscroll-behavior: contain;
}
.debug .content {
  padding-right: 3px;
}
.debug .content:not(:empty) {
  margin-top: 10px;
}
.debug header,
.debug .row,
.debug .actions,
.debug .run,
.debug .test,
.debug nav {
  display: flex;
  align-items: center;
  gap: 5px;
}
.debug .row,
.debug .run,
.debug .test {
  justify-content: space-between;
  margin-top: 8px;
}
.debug header strong,
.debug .row > span {
  margin-right: auto;
}
.debug header strong,
.debug h3,
.debug .run strong {
  color: #60ffeb;
}
.debug .test {
  color: #54edd7;
  font-size: 12px;
}
.debug h3 {
  margin: 10px 0;
  font-size: 14px;
}
.debug nav {
  margin-top: 12px;
}
.debug nav,
.debug .actions {
  flex-wrap: wrap;
}
.debug nav button {
  flex: 1 1 auto;
  font-size: 12px;
}
.debug .actions button {
  flex-grow: 1;
}
.debug .run {
  width: 100%;
  padding: 10px;
}
.debug .run span,
.debug p {
  color: #b7c8e0;
  font-size: 12px;
}
.debug p {
  margin: 9px 0;
}
.debug p[role='alert'] {
  color: #ffbc89;
}
.debug .content > details {
  margin: 10px 0;
  border-top: 1px solid #c5e0ff22;
}
.debug .content > details summary {
  padding: 10px 0;
  font-weight: 600;
}
.debug button,
.debug summary,
.debug input[type='checkbox'],
.debug .layer {
  cursor: pointer;
}
.debug button,
.debug input[type='number'],
.debug select {
  color: #e2edf9;
  background: #152038;
  border: 1px solid #c5e0ff29;
  border-radius: 5px;
  font: inherit;
  padding: 5px 8px;
}
.debug input[type='number'] {
  width: min(115px, 42%);
}
.debug .layer {
  margin: 0;
  padding: 5px 0;
  border-bottom: 1px solid #c5e0ff10;
}
.debug input[type='checkbox'] {
  width: 16px;
  height: 16px;
  accent-color: #54edd7;
}
.debug progress {
  width: 100%;
  accent-color: #54edd7;
}
.debug button:disabled {
  opacity: 0.48;
  cursor: default;
}
.debug button:enabled:hover,
.debug button[aria-pressed='true'],
.debug button.primary {
  color: #54edd7;
  background-color: #24efda1c;
  border-color: #24efda70;
}
.debug .stop {
  color: #ffb999;
}
.debug table {
  width: 100%;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  border-spacing: 0;
  white-space: nowrap;
}
.debug th,
.debug td {
  padding: 6px;
  border-bottom: 1px solid #c5e0ff22;
  text-align: right;
}
.debug tr > :first-child {
  position: sticky;
  left: 0;
  text-align: left;
  background: #101935;
}
@media (width < 660px) {
  .debug {
    padding: 8px;
    top: 58px;
    max-height: calc(100% - 74px);
  }
  .debug header {
    flex-wrap: wrap;
  }
}
</style>
