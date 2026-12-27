<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { Game, type GameState } from '../game/core/Game'
import AppearanceEditor from './AppearanceEditor.vue'
import PerformancePanel from './PerformancePanel.vue'

const container = ref<HTMLDivElement>()
const state = shallowRef<GameState>()
const debug = ref('')
const error = ref('')
let game: Game | undefined

watch(
  () => state.value?.editor,
  () => game?.resize(),
  { flush: 'post' },
)

onMounted(() => {
  if (!container.value) return
  try {
    game = new Game(
      container.value,
      (next) => { state.value = next },
      (info) => { debug.value = info },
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
      v-if="state?.debug"
      :options="state.options"
      :info="debug"
      @change="game?.configure($event)"
    />
    <AppearanceEditor
      v-if="state?.editor"
      :players="state.players"
      :selected="state.selected"
      :team="state.team"
      :kit="state.kit"
      @kit="game?.changeKit($event)"
      @change="game?.change($event)"
      @select="game?.select($event)"
      @mode="game?.mode($event)"
      @focus-face="game?.focusFace()"
      @generate-all="game?.generate(true)"
      @close="game?.toggleEditor()"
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
</style>
