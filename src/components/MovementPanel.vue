<script setup lang="ts">
/** Управляет маршрутом, стойкой и направлением взгляда в демонстрации движения. */

import { useI18n } from 'vue-i18n'

import { movementViews } from '@/game/camera/CameraManager'
import { pitch } from '@/game/config/pitch.config'
import { stateLabels } from '@/game/core/AnimationShortcuts'
import { gazeModes, settings } from '@/game/diagnostics/MovementDemo'
import { routes } from '@/game/movement/MovementPlayground'
import { teamModes } from '@/game/movement/TeamMovement'
import { translateLabel } from '@/i18n'

import type { MovementView } from '@/game/camera/CameraManager'
import type { MovementCommand, MovementSnapshot } from '@/game/diagnostics/MovementDemo'
import type { FacingMode, Route } from '@/game/movement/MovementPlayground'
import type { TeamMode } from '@/game/movement/TeamMovement'

const { t } = useI18n()

defineProps<{ view: MovementSnapshot }>()
const emit = defineEmits<{ command: [command: MovementCommand] }>()
const sectors = {
  get forward() {
    return t('laboratory.forward')
  },
  get forwardLeft() {
    return t('laboratory.forwardLeft')
  },
  get forwardRight() {
    return t('laboratory.forwardRight')
  },
  get backward() {
    return t('laboratory.back')
  },
  get backwardLeft() {
    return t('laboratory.backLeft')
  },
  get backwardRight() {
    return t('laboratory.backRight')
  },
  get left() {
    return t('laboratory.left')
  },
  get right() {
    return t('laboratory.right')
  },
}
const modes = {
  get locked() {
    return t('laboratory.keepBodyOrientation')
  },
  get free() {
    return t('laboratory.freeMovement')
  },
  get auto() {
    return t('laboratory.turnWithMovement')
  },
}
const axes = { x: pitch.length / 2, z: pitch.width / 2 }
/** Обрабатывает поле записи. */
const field = (event: Event) => {
  return (event.target as HTMLSelectElement | HTMLInputElement).value
}
/** Переводит угол в градусы. */
const degrees = (value: number) => {
  return Math.round(value) + '°'
}
</script>

<template>
  <section class="movement tw:flex tw:min-h-0" :aria-label="t('animation.movementTesting')">
    <header>
      <div class="row heading tw:justify-between">
        <strong>{{ view.team ? 'Team Movement Demo' : t('animation.movementTesting') }}</strong>
        <button
          :title="t('laboratory.backToAnimationsEsc')"
          @click="emit('command', { type: 'exit' })"
        >
          {{ t('laboratory.backAlt') }}
        </button>
      </div>
      <label v-if="view.single" class="line">
        {{ t('laboratory.route') }}
        <select
          :value="view.single.route"
          @change="emit('command', { type: 'route', value: field($event) as Route | 'manual' })"
        >
          <option value="manual">{{ t('laboratory.manualControl') }}</option>
          <option v-for="(label, key) in routes" :key="key" :value="key">
            {{ translateLabel(label) }}
          </option>
        </select>
      </label>
      <template v-else>
        <label class="line"
          >{{ t('laboratory.scenario') }}
          <select
            :value="view.team"
            @change="emit('command', { type: 'team', value: field($event) as TeamMode })"
          >
            <option v-for="(label, key) in teamModes" :key="key" :value="key">
              {{ translateLabel(label) }}
            </option>
          </select>
        </label>
        <label class="line"
          >{{ t('editor.player') }}
          <select
            :value="view.selected"
            @change="emit('command', { type: 'select', value: Number(field($event)) })"
          >
            <option v-for="(name, i) in view.names" :key="i" :value="i">
              {{ translateLabel(name) }}
            </option>
          </select>
        </label>
      </template>
      <label class="line"
        >{{ t('laboratory.camera') }}
        <select
          :value="view.camera"
          @change="emit('command', { type: 'camera', value: field($event) as MovementView })"
        >
          <template v-for="(label, key, i) in movementViews" :key="key">
            <option v-if="view.team || key !== 'all'" :value="key">
              {{ i + 1 }} · {{ translateLabel(label) }}
            </option>
          </template>
        </select>
      </label>
      <div class="row transport tw:justify-between">
        <button class="primary" @click="emit('command', { type: 'pause' })">
          {{ view.finished || view.paused ? t('animation.start') : t('animation.pause') }}
        </button>
        <button
          v-if="view.single && view.single.route !== 'manual'"
          :disabled="view.finished"
          @click="emit('command', { type: 'stop' })"
        >
          {{ t('laboratory.stop') }}
        </button>
        <button @click="emit('command', { type: 'repeat' })">{{ t('laboratory.repeat') }}</button>
        <button @click="emit('command', { type: 'home' })">{{ t('laboratory.rewind') }}</button>
      </div>
    </header>
    <div class="scroll tw:overflow-auto">
      <div v-if="view.single" class="fields">
        <template v-if="view.single.route === 'manual'">
          <p class="tw:m-0">
            {{ t('laboratory.wASDMoveShift') }}<br />{{ t('laboratory.qETurnBodyXTurn') }}
          </p>
          <label class="line"
            >{{ t('laboratory.direction') }}
            <select
              :value="view.single.mode"
              @change="emit('command', { type: 'mode', value: field($event) as FacingMode })"
            >
              <option v-for="(label, key) in modes" :key="key" :value="key">
                {{ translateLabel(label) }}
              </option>
            </select>
          </label>
        </template>
        <div
          v-if="view.single.route !== 'defense'"
          class="row modes tw:justify-between"
          role="group"
          :aria-label="t('laboratory.stance')"
        >
          <button
            :aria-pressed="!view.single.defensive"
            @click="view.single.defensive && emit('command', { type: 'stance' })"
          >
            {{ t('editor.standard') }}
          </button>
          <button
            :aria-pressed="view.single.defensive"
            @click="!view.single.defensive && emit('command', { type: 'stance' })"
          >
            {{ t('laboratory.defensive') }}
          </button>
        </div>
        <p class="tw:m-0" v-else>{{ t('laboratory.defensiveStanceFaceTheCentreOf') }}</p>
      </div>

      <div class="readings fields">
        <div class="row tw:justify-between">
          <strong>{{ translateLabel(stateLabels[view.state]) }}</strong>
          <span>{{ view.speed ? sectors[view.sector] : t('animation.inPlace') }}</span>
        </div>
        <dl class="tw:m-0 tw:grid">
          <dt>{{ t('animation.speed') }}</dt>
          <dd class="tw:m-0 tw:text-right">
            {{ view.speed.toFixed(2) }} {{ t('animation.mS') }} {{ (view.speed * 3.6).toFixed(1) }}
            {{ t('animation.kmH') }}
          </dd>
          <dt>{{ t('laboratory.targetAcceleration') }}</dt>
          <dd class="tw:m-0 tw:text-right">
            {{ view.target.toFixed(1) }} {{ t('animation.mS') }} {{ view.acceleration.toFixed(1) }}
            {{ t('laboratory.mS') }}
          </dd>
          <dt>{{ t('animation.cyclePhase') }}</dt>
          <dd class="tw:m-0 tw:text-right">{{ (view.phase * 100).toFixed(1) }}%</dd>
          <dt>{{ t('laboratory.pitchXZ') }}</dt>
          <dd class="tw:m-0 tw:text-right">
            {{ view.x.toFixed(2) }} / {{ view.z.toFixed(2) }} {{ t('animation.m') }}
          </dd>
          <dt>{{ t('laboratory.relativeAngle') }}</dt>
          <dd class="tw:m-0 tw:text-right">{{ view.speed ? degrees(view.relative) : '—' }}</dd>
        </dl>
        <div class="row directions tw:flex-wrap tw:justify-between tw:font-semibold">
          <span>{{ t('laboratory.motion') }} {{ view.speed ? degrees(view.movement) : '—' }}</span>
          <span>{{ t('laboratory.body') }} {{ degrees(view.facing) }}</span>
          <span>{{ t('laboratory.gaze') }} {{ degrees(view.look) }}</span>
        </div>
        <button :aria-pressed="view.arrows" @click="emit('command', { type: 'arrows' })">
          {{ view.arrows ? t('laboratory.hideArrows') : t('laboratory.showArrows') }}
        </button>
      </div>

      <template v-if="view.single">
        <details :open="view.single.route !== 'manual'">
          <summary>
            {{ t('laboratory.movementSettings') }}
            <small>{{ view.single.settings.speed.toFixed(1) }} {{ t('animation.mSAlt') }}</small>
          </summary>
          <div class="fields">
            <label v-for="([label, unit, min, max, step], key) in settings" :key="key">
              <span class="row tw:justify-between"
                >{{ translateLabel(label) }}
                <b>{{ +view.single.settings[key].toFixed(1) }} {{ translateLabel(unit) }}</b></span
              >
              <input
                type="range"
                :aria-label="label"
                :min="min"
                :max="max"
                :step="step"
                :value="view.single.settings[key]"
                @input="emit('command', { type: 'setting', key, value: Number(field($event)) })"
              />
            </label>
          </div>
        </details>
        <details>
          <summary>
            {{ t('laboratory.bodyAndGaze') }}
            <small>{{ degrees(view.facing) }} / {{ degrees(view.look) }}</small>
          </summary>
          <div class="fields">
            <template v-if="view.single.route === 'manual'">
              <div class="row transport tw:justify-between">
                <button
                  v-for="turn in [45, 90, 180, -90, -45]"
                  :key="turn"
                  @click="emit('command', { type: 'turn', value: turn })"
                >
                  {{ turn > 0 ? '+' : '' }}{{ turn }}°
                </button>
              </div>
              <label
                >{{ t('laboratory.targetBodyAngle') }} {{ degrees(view.single.facingTarget) }}
                <input
                  type="range"
                  min="-180"
                  max="180"
                  :value="Math.round(view.single.facingTarget)"
                  @input="emit('command', { type: 'face', value: Number(field($event)) })"
                />
              </label>
            </template>
            <label class="line"
              >{{ t('laboratory.gaze') }}
              <select
                :value="view.single.gaze"
                @change="
                  emit('command', { type: 'gaze', value: field($event) as keyof typeof gazeModes })
                "
              >
                <option v-for="(label, key) in gazeModes" :key="key" :value="key">
                  {{ translateLabel(label) }}
                </option>
              </select>
            </label>
            <label v-if="view.single.gaze === 'angle'"
              >{{ t('laboratory.gazeTarget') }} {{ degrees(view.single.angle) }}
              <input
                type="range"
                min="-180"
                max="180"
                :value="view.single.angle"
                @input="emit('command', { type: 'look', value: Number(field($event)) })"
              />
            </label>
            <template v-if="view.single.gaze === 'point'">
              <label v-for="(limit, axis) in axes" :key="axis"
                >{{ axis.toUpperCase() }} · {{ view.single.point[axis] }} {{ t('animation.m') }}
                <input
                  type="range"
                  :min="-limit"
                  :max="limit"
                  step="0.5"
                  :value="view.single.point[axis]"
                  @input="emit('command', { type: axis, value: Number(field($event)) })"
                />
              </label>
            </template>
            <p class="tw:m-0">{{ t('laboratory.value0AlongZ90AlongX') }}</p>
          </div>
        </details>
      </template>
      <div v-else class="fields">
        <div class="row tw:justify-between">
          <strong>{{ t('laboratory.twoTeams433') }}</strong><small>Seed {{ view.seed }}</small>
        </div>
        <p class="tw:m-0">{{ t('laboratory.selectPlayerUseCamera35') }}</p>
        <dl class="tw:m-0 tw:grid">
          <dt>{{ t('laboratory.activeControllers') }}</dt>
          <dd class="tw:m-0 tw:text-right">{{ view.active }} / 22</dd>
          <dt>{{ t('laboratory.groupUpdate') }}</dt>
          <dd class="tw:m-0 tw:text-right">
            {{ view.totalMs.toFixed(3) }} {{ t('animation.ms') }}
          </dd>
          <dt>{{ t('laboratory.averagePerPlayer') }}</dt>
          <dd class="tw:m-0 tw:text-right">
            {{ view.averageMs.toFixed(3) }} {{ t('animation.ms') }}
          </dd>
        </dl>
        <dl class="tw:m-0 tw:grid">
          <template v-for="(n, key) in view.count" :key="key">
            <dt>{{ translateLabel(stateLabels[key]) }}</dt>
            <dd class="tw:m-0 tw:text-right">{{ n }}</dd>
          </template>
        </dl>
      </div>
    </div>
  </section>
</template>

<style scoped>
.movement {
  flex-direction: column;
  font-variant-numeric: tabular-nums;
}
.scroll {
  scrollbar-width: thin;
  scrollbar-color: #50627d transparent;
  overscroll-behavior: contain;
}
header,
.movement .fields {
  display: grid;
  padding: 11px 14px;
  gap: 7px;
}
header,
.fields:not(:last-child) {
  border-bottom: 1px solid var(--line);
}
.movement .line {
  grid-template-columns: 29% 1fr;
}

.movement .heading button {
  width: auto;
  padding: 2px 8px;
  min-height: 26px;
}
.heading strong {
  font-size: 14px;
}
.movement .transport {
  gap: 4px;
}
.movement .transport button {
  padding-inline: 1px;
}
.movement button:disabled {
  opacity: 0.45;
}
.movement label {
  display: grid;
}
.movement .readings {
  background: #98c1ff09;
}
strong,
b,
dd {
  color: var(--teal);
}
.movement button[aria-pressed='true'] {
  color: var(--teal);
  border-color: #24efda70;
  background: #24efda1c;
}
p {
  color: #b7c8e0;
  line-height: 1.55;
}
dl {
  grid-template-columns: 1fr auto;
  gap: 3px;
}

.directions span:first-child {
  color: #74fd96;
}
.directions span:nth-child(2) {
  color: #80aeff;
}
.directions span:last-child {
  color: #ffe445;
}
@media (height < 510px), (width < 660px) {
  .movement {
    overflow-y: auto;
  }
  .scroll {
    overflow: visible;
  }
}
</style>
