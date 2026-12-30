<script setup lang="ts">
/** Связывает жизненный цикл сцены WebGL с панелями редактора и лаборатории. */

import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AppearanceEditor from '@/components/AppearanceEditor.vue'
import ControlsHelp from '@/components/ControlsHelp.vue'
import PerformancePanel from '@/components/PerformancePanel.vue'

import { useSettingsStore } from '@/stores/settings'

import { useSceneSession } from '@/components/sceneSession'
import { Game } from '@/game/core/Game'

import type { GameState } from '@/game/core/Game'
import type { LiveStats } from '@/game/diagnostics/Diagnostics'

const { t } = useI18n()

const props = defineProps<{ mode: 'editor' | 'laboratory' }>()
const emit = defineEmits<{ ready: []; failure: [reason: unknown] }>()
const settings = useSettingsStore()
const session = useSceneSession()
const dev = import.meta.env.DEV
const container = ref<HTMLDivElement>()
const editor = ref<InstanceType<typeof AppearanceEditor>>()
const state = shallowRef<GameState>()
const debug = shallowRef<LiveStats | null>(null)
const fps = ref<number>()
const software = ref(false)
let game: Game | undefined

/** Переключает редактор на анимации. */
const openAnimations = async () => {
  game?.openAnimations()
  await nextTick()
  editor.value?.openAnimations()
}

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
      next => {
        state.value = next
      },
      info => {
        debug.value = info
      },
      {
        mode: props.mode,
        graphics: { ...settings.graphics },
        session,
        ready: () => emit('ready'),
        failure: reason => emit('failure', reason),
        fps: settings.interface.showFps
          ? value => {
              fps.value = value
            }
          : undefined,
      },
    )
    game.start()
    const gpu = game.diagnostics.monitor.environment(settings.graphics.scale).gpuRenderer
    software.value =
      /basic render driver|swiftshader|llvmpipe|softpipe|software rasterizer|\bwarp\b/i.test(
        gpu ?? '',
      )
  } catch (reason) {
    game?.dispose()
    emit('failure', reason)
  }
})

onBeforeUnmount(() => game?.dispose())
</script>

<template>
  <main
    ref="container"
    class="stadium tw:relative tw:grid tw:h-full tw:w-full"
    :class="{
      'has-editor': state?.editor && (!state.diagnostics.testing || state.diagnostics.movement),
      'hide-hints': !settings.interface.showHints,
    }"
  >
    <nav
      v-if="state && !state.hidden"
      class="scene-nav tw:top-4"
      :aria-label="t('laboratory.navigation')"
    >
      <RouterLink :to="{ name: 'menu' }">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M7 3 2 8l5 5M2 8h12" fill="none" stroke="currentColor" stroke-width="1.5" />
        </svg>
        {{ t('menu.mainMenu') }}
      </RouterLink>
      <RouterLink v-if="mode === 'laboratory'" :to="{ name: 'editor' }">
        {{ t('menu.editor') }}
      </RouterLink>
      <RouterLink v-else-if="dev || settings.developer.showTools" :to="{ name: 'laboratory' }">
        {{ t('menu.laboratory') }}
      </RouterLink>
      <RouterLink :to="{ name: 'settings' }">{{ t('menu.settings') }}</RouterLink>
    </nav>
    <PerformancePanel
      v-if="state && game"
      :opened="state.debug && !state.hidden"
      :state="state.diagnostics"
      :tools="game.diagnostics"
      :info="debug"
      @toggle="game?.toggleMonitor()"
      @animations="openAnimations"
    />
    <AppearanceEditor
      ref="editor"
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
    <div v-if="state && !state.hidden && !state.help" class="scene-status tw:bottom-4 tw:gap-2">
      <button
        v-if="settings.interface.showHints"
        class="help-button tw:cursor-pointer"
        aria-haspopup="dialog"
        :aria-label="t('laboratory.controls')"
        @click="game?.toggleHelp()"
      >
        <kbd class="tw:px-1.5 tw:py-0.5">H</kbd><span>{{ t('laboratory.controls') }}</span>
      </button>
      <span v-if="fps !== undefined" class="fps tw:p-2.5 tw:whitespace-nowrap">{{ fps }} FPS</span>
      <div
        v-if="software"
        role="status"
        class="software tw:font-normal"
        :title="t('laboratory.enableHardwareAccelerationInYourBrowser')"
      >
        {{ t('laboratory.softwareRendering') }}
        <button :aria-label="t('laboratory.dismissWarning')" @click="software = false">×</button>
      </div>
    </div>
    <ControlsHelp
      v-if="state?.help"
      scene
      :hints="state.hints"
      @close="game?.toggleHelp()"
      @monitor="game?.toggleMonitor()"
    />
  </main>
</template>

<style scoped>
.stadium {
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
.hide-hints :deep(.appearance-editor kbd),
.hide-hints :deep(.debug kbd) {
  display: none;
}
.scene-nav,
.scene-status {
  position: absolute;
  z-index: 1;
  left: 16px;
  display: flex;
  align-items: center;
  font:
    550 13px system-ui,
    sans-serif;
}
.scene-nav {
  padding: 3px;
}
.scene-nav,
.help-button,
.fps,
.software {
  border: 1px solid #c5e0ff36;
  border-radius: 9px;
  background: #070e26e6;
  color: #f5faff;
  box-shadow: 0 4px 14px #03081630;
}
.scene-nav a {
  padding: 7px 10px;
  display: flex;
  align-items: center;
  gap: 7px;
  color: inherit;
  text-decoration: none;
  border-radius: 5px;
}
.scene-nav a:first-child {
  color: #54edd7;
}
.scene-nav a:hover,
.scene-nav a:focus-visible {
  background: #54edd71a;
}
.scene-status {
  max-width: calc(100% - 32px);
}
.help-button,
.software {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 12px;
}
.help-button {
  font: inherit;
}
.fps {
  font-variant-numeric: tabular-nums;
}
.software {
  padding-block: 5px;
  font-size: 12px;
  color: #ffe1ad;
}
.software button {
  background: transparent;
  color: inherit;
  font-size: 18px;
  padding: 3px;
  border: none;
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
  color: #54edd7;
}
.stadium :deep(.debug) {
  top: 68px;
  max-height: calc(100% - 144px);
}
@media (width >= 1024px) {
  .scene-nav,
  .scene-status,
  .stadium :deep(.appearance-editor),
  .stadium :deep(.debug) {
    zoom: var(--ui-scale, 1);
  }
  .has-editor:not(:has(.debug)) .scene-status {
    display: grid;
    grid-template-columns: auto auto;
  }
  .has-editor .software {
    grid-column: 1 / -1;
    justify-content: space-between;
  }
}
@media (width < 1024px) {
  .scene-nav {
    font-size: 12px;
  }
  .scene-nav a {
    padding-inline: 5px;
    gap: 4px;
  }
  .help-button span {
    display: none;
  }
  .scene-status {
    font-size: 11px;
    gap: 5px;
  }
  .software {
    font-size: 11px;
    line-height: 1.3;
    padding: 5px 8px;
    gap: 3px;
  }
  .fps,
  .help-button {
    padding: 8px;
  }
}
@media (660px <= width < 1024px) {
  .has-editor .scene-status,
  .has-editor :deep(.debug) {
    max-width: calc(100% - 370px);
  }
}
@media (width < 660px) {
  .scene-nav {
    inset: 8px auto auto 8px;
    font-size: 11px;
  }
  .scene-status {
    inset: 52px auto auto 8px;
    max-width: calc(100% - 16px);
  }
  .stadium :deep(.debug) {
    top: 100px;
    max-height: calc(100% - 108px);
  }
  .has-editor :deep(.debug) {
    max-height: calc(53% - 108px);
  }
}
</style>
