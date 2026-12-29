<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { Game, type GameState } from '../game/core/Game'
import type { LiveStats } from '../game/diagnostics/Diagnostics'
import AppearanceEditor from './AppearanceEditor.vue'
import ControlsHelp from './ControlsHelp.vue'
import PerformancePanel from './PerformancePanel.vue'

const container = ref<HTMLDivElement>()
const state = shallowRef<GameState>()
const debug = shallowRef<LiveStats | null>(null)
const error = ref('')
let game: Game | undefined

watch(
  [() => state.value?.editor, () => state.value?.hidden, () => state.value?.diagnostics.testing],
  (_, __, onCleanup) => {
    game?.resize()
    const panel = container.value?.querySelector('.appearance-editor')
    if (!panel) return
    const observer = new ResizeObserver(() => game?.resize())
    observer.observe(panel)
    onCleanup(() => observer.disconnect())
  },
  { flush: 'post' },
)

onMounted(() => {
  if (!container.value) return
  try {
    game = new Game(
      container.value,
      (next) => {
        state.value = next
      },
      (info) => {
        debug.value = info
      },
    )
    game.start()
  } catch (reason) {
    console.error(reason)
    error.value =
      'Не удалось запустить 3D-сцену. Проверьте поддержку WebGL 2 и аппаратное ускорение браузера.'
  }
})

onBeforeUnmount(() => game?.dispose())
</script>

<template>
  <main ref="container" class="stadium">
    <PerformancePanel
      v-if="state && game"
      :opened="state.debug && !state.hidden"
      :state="state.diagnostics"
      :tools="game.diagnostics"
      :info="debug"
      @toggle="game?.toggleMonitor()"
    />
    <AppearanceEditor
      v-if="state?.editor"
      v-show="!state.hidden && (!state.diagnostics.testing || state.diagnostics.movement)"
      :players="state.players"
      :selected="state.selected"
      :team="state.team"
      :kit="state.kit"
      :other-kit="state.otherKit"
      :animation="state.animation"
      :movement="state.diagnostics.movement"
      @demo="game?.diagnostics.startMovement($event)"
      @move="game?.diagnostics.move($event)"
      @animation-visible="game?.showAnimation($event)"
      @animate="game?.animate($event)"
      @kit="(kit, goalkeeper) => game?.changeKit(kit, goalkeeper)"
      @change="game?.change($event)"
      @select="game?.select($event)"
      @mode="game?.mode($event)"
      @focus-face="game?.focusFace()"
      @inspect="game?.inspect($event)"
      @generate-all="game?.generate(true)"
      @close="game?.toggleEditor()"
    />
    <button
      v-if="state && !state.hidden && !state.help"
      class="help-button"
      aria-haspopup="dialog"
      @click="game?.toggleHelp()"
    >
      <kbd>H</kbd> Управление
    </button>
    <ControlsHelp
      v-if="state?.help"
      :hints="state.hints"
      @close="game?.toggleHelp()"
      @monitor="game?.toggleMonitor()"
    />
    <p v-if="error" role="alert">{{ error }}</p>
  </main>
</template>

<style scoped>
.stadium {
  position: relative;
  height: 100%;
  width: 100%;
  display: grid;
  place-items: center;
}
.stadium > :deep(canvas) {
  display: block;
  width: 100%;
  height: 100%;
  position: absolute;
  inset: 0;
  touch-action: none;
}
.help-button {
  position: absolute;
  z-index: 1;
  left: 16px;
  bottom: 16px;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 13px 8px 9px;
  border: 1px solid #c5e0ff36;
  border-radius: 9px;
  background: #070e26e6;
  color: #f5faff;
  font:
    550 13px system-ui,
    sans-serif;
  box-shadow: 0 4px 14px #03081630;
  cursor: pointer;
}
.help-button:hover,
.help-button:focus-visible {
  border-color: #54edd7;
}
kbd {
  border: 1px solid #54edd780;
  border-bottom-width: 2px;
  border-radius: 5px;
  background: #54edd719;
  padding: 2px 6px;
  color: #54edd7;
}
@media (width < 660px) {
  .help-button {
    inset: 8px auto auto 8px;
  }
  .debug {
    top: 58px;
    max-height: calc(53% - 66px);
  }
}
</style>
