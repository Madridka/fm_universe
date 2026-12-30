<script setup lang="ts">
/** Управляет воспроизведением поз и диагностическими метками выбранного игрока. */

import { useI18n } from 'vue-i18n'

import { animationLabels, stateLabels } from '@/game/core/AnimationShortcuts'
import { translateLabel } from '@/i18n'

import type {
  AnimationCommand,
  AnimationView,
  Marker,
} from '@/game/player/animations/AnimationView'

const { t } = useI18n()

defineProps<{ view: AnimationView; team: boolean }>()
const emit = defineEmits<{ command: [command: AnimationCommand]; demo: [team: boolean] }>()
const rates = [0.1, 0.25, 0.5, 1, 1.5, 2]
const support = {
  get left() {
    return t('animation.left')
  },
  get right() {
    return t('animation.right')
  },
  get both() {
    return t('animation.both')
  },
  get flight() {
    return t('animation.airborne')
  },
}
const markers = {
  skeleton: t('animation.skeleton'),
  joints: t('animation.jointCentres'),
  contacts: t('animation.footContacts'),
  direction: t('animation.movementDirection'),
  surface: t('animation.groundPlane'),
} satisfies Record<Marker, string>

/** Передаёт скорость или фазу с ползунка в контроллер анимации. */
const slide = (type: 'speed' | 'phase', event: Event) => {
  emit('command', { type, value: (event.target as HTMLInputElement).valueAsNumber })
}
</script>

<template>
  <section class="animation-editor" :aria-label="t('animation.animations')">
    <div class="fields">
      <button class="primary" @click="emit('demo', false)">
        {{ t('animation.movementTesting') }}
      </button>
      <button @click="emit('demo', true)">{{ t('animation.teamMovementDemo22Players') }}</button>
    </div>
    <div class="fields">
      <div class="poses modes tw:grid" role="group" :aria-label="t('animation.state')">
        <button
          v-for="(label, value) in animationLabels"
          :key="value"
          :aria-pressed="view.choice === value"
          @click="emit('command', { type: 'state', value })"
        >
          {{ translateLabel(label) }}
        </button>
      </div>
      <label>
        <span class="row">
          {{ t('animation.speed') }}
          <strong
            >{{ view.targetSpeed.toFixed(1) }} {{ t('animation.mS') }}
            {{ (view.targetSpeed * 3.6).toFixed(1) }} {{ t('animation.kmH') }}</strong
          >
        </span>
        <input
          type="range"
          :aria-label="t('animation.movementSpeedMS')"
          :title="t('animation.changingSpeedEnablesAutomaticSelection')"
          min="0"
          max="10"
          step="0.1"
          :value="view.targetSpeed"
          @input="slide('speed', $event)"
        />
      </label>
      <div class="row modes" role="group" :aria-label="t('animation.playbackSpeed')">
        <button
          v-for="value in rates"
          :key="value"
          :aria-pressed="view.rate === value"
          @click="emit('command', { type: 'rate', value })"
        >
          {{ value }}×
        </button>
      </div>
      <div class="row transport">
        <button class="primary" @click="emit('command', { type: view.paused ? 'play' : 'pause' })">
          {{
            !view.paused
              ? t('animation.pause')
              : view.finished || !view.phase
                ? t('animation.start')
                : t('animation.continue')
          }}
        </button>
        <button
          :disabled="!view.paused || view.finished"
          @click="emit('command', { type: 'step' })"
        >
          {{ t('animation.value1Frame') }}
        </button>
        <button :title="t('animation.stopAndRewind')" @click="emit('command', { type: 'reset' })">
          {{ t('animation.reset') }}
        </button>
      </div>
      <label>
        <span class="row">
          {{ t('animation.cyclePhase') }}
          <small v-if="!view.paused">{{ t('animation.adjustWhilePaused') }}</small>
          <strong>{{ (view.phase * 100).toFixed(1) }}%</strong>
        </span>
        <input
          type="range"
          :aria-label="t('animation.cyclePhase')"
          min="0"
          max="1"
          step="0.001"
          :value="view.phase"
          :disabled="!view.paused"
          @input="slide('phase', $event)"
        />
      </label>
    </div>
    <div class="fields">
      <div class="row modes" role="group" :aria-label="t('animation.demo')">
        <button
          :aria-pressed="!view.straight"
          @click="view.straight && emit('command', { type: 'mode' })"
        >
          {{ t('animation.inPlace') }}
        </button>
        <button
          :aria-pressed="view.straight"
          :disabled="team"
          @click="!view.straight && emit('command', { type: 'mode' })"
        >
          {{ t('animation.straightLine') }}
        </button>
      </div>
      <span v-if="team">{{ t('animation.selectPlayer6ToMoveIn') }}</span>
      <template v-if="view.straight">
        <label class="check">
          <input
            type="checkbox"
            :checked="view.follow"
            @change="emit('command', { type: 'follow' })"
          />
          {{ t('animation.followPlayer5And6') }}
        </label>
        <div class="row">
          <span
            >{{ view.finished ? t('animation.finish') : t('animation.distanceTravelled') }} ·
            {{ view.distance.toFixed(2) }} {{ t('animation.m') }}</span
          >
          <button @click="emit('command', { type: 'repeat' })">
            {{ t('animation.repeatRun') }}
          </button>
        </div>
      </template>
    </div>
    <div class="fields">
      <label class="check">
        <input
          type="checkbox"
          :checked="view.diagnostics"
          @change="emit('command', { type: 'diagnostics' })"
        />
        {{ t('animation.animationMetrics') }}
      </label>
      <dl class="tw:m-0 tw:grid tw:rounded-md tw:px-2.5 tw:py-2" v-if="view.diagnostics">
        <dt>{{ t('animation.state') }}</dt>
        <dd class="tw:m-0 tw:text-right">{{ translateLabel(stateLabels[view.state]) }}</dd>
        <dt>{{ t('animation.target') }}</dt>
        <dd class="tw:m-0 tw:text-right">{{ translateLabel(stateLabels[view.target]) }}</dd>
        <dt>{{ t('animation.targetWeight') }}</dt>
        <dd class="tw:m-0 tw:text-right">{{ (view.blend * 100).toFixed(0) }}%</dd>
        <dt>{{ t('animation.speed') }}</dt>
        <dd class="tw:m-0 tw:text-right">{{ view.speed.toFixed(2) }} {{ t('animation.mSAlt') }}</dd>
        <dt>{{ t('animation.stepRate') }}</dt>
        <dd class="tw:m-0 tw:text-right">
          {{ view.cadence.toFixed(2) }} {{ t('animation.stepsS') }}
        </dd>
        <dt>{{ t('animation.stepLength') }}</dt>
        <dd class="tw:m-0 tw:text-right">
          {{ view.stepLength.toFixed(2) }} {{ t('animation.m') }}
        </dd>
        <dt>{{ t('animation.supportingFoot') }}</dt>
        <dd class="tw:m-0 tw:text-right">{{ support[view.support] }}</dd>
        <dt>{{ t('animation.update') }}</dt>
        <dd class="tw:m-0 tw:text-right">{{ view.updateMs.toFixed(3) }} {{ t('animation.ms') }}</dd>
      </dl>
      <label v-for="(label, value) in markers" :key="value" class="check">
        <input
          type="checkbox"
          :checked="view.markers[value]"
          @change="emit('command', { type: 'marker', value })"
        />
        {{ translateLabel(label) }}
      </label>
    </div>
  </section>
</template>

<style scoped>
.animation-editor {
  font-variant-numeric: tabular-nums;
}
.animation-editor .fields {
  padding-block: 12px;
  gap: 7px;
}
.fields + .fields {
  border-top: 1px solid var(--line);
}
.poses {
  grid-template-columns: repeat(3, 1fr);
}
.poses button:last-child {
  grid-column: 1 / -1;
}
.animation-editor .row {
  justify-content: space-between;
}
.animation-editor .row button {
  flex: 1;
  padding-inline: 3px;
}
.animation-editor .transport button:first-child {
  flex-grow: 1.45;
}
.animation-editor :disabled {
  cursor: default;
}
button:disabled {
  opacity: 0.5;
}
strong {
  color: var(--teal);
}
.animation-editor .check {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  min-height: 23px;
}
.animation-editor input[type='checkbox'] {
  width: 16px;
  height: 16px;
  min-height: 0;
  margin: 0;
  cursor: pointer;
}
dl {
  grid-template-columns: 1fr auto;
  border: 1px solid var(--line);
  gap: 3px;
}
dd {
  color: var(--teal);
}
</style>
