<script setup lang="ts">
import { animationLabels, stateLabels } from '../game/core/AnimationShortcuts'
import type {
  AnimationCommand,
  AnimationView,
  Marker,
} from '../game/player/animations/AnimationView'

defineProps<{ view: AnimationView; team: boolean }>()
const emit = defineEmits<{ command: [command: AnimationCommand]; demo: [team: boolean] }>()
const rates = [0.1, 0.25, 0.5, 1, 1.5, 2]
const support = { left: 'Левая', right: 'Правая', both: 'Обе', flight: 'Полёт' }
const markers = {
  skeleton: 'Скелет',
  joints: 'Центры суставов',
  contacts: 'Контакты стоп',
  direction: 'Направление движения',
  surface: 'Опорная поверхность',
} satisfies Record<Marker, string>

function slide(type: 'speed' | 'phase', event: Event) {
  emit('command', { type, value: (event.target as HTMLInputElement).valueAsNumber })
}
</script>

<template>
  <section class="animation-editor" aria-label="Анимации">
    <div class="fields">
      <button class="primary" @click="emit('demo', false)">Тестирование движения</button>
      <button @click="emit('demo', true)">Team Movement Demo · 22 игрока</button>
    </div>
    <div class="fields">
      <div class="poses modes" role="group" aria-label="Состояние">
        <button
          v-for="(label, value) in animationLabels"
          :key="value"
          :aria-pressed="view.choice === value"
          @click="emit('command', { type: 'state', value })"
        >
          {{ label }}
        </button>
      </div>
      <label>
        <span class="row">
          Скорость
          <strong
            >{{ view.targetSpeed.toFixed(1) }} м/с ·
            {{ (view.targetSpeed * 3.6).toFixed(1) }} км/ч</strong
          >
        </span>
        <input
          type="range"
          aria-label="Скорость перемещения, м/с"
          title="Изменение скорости включает автовыбор"
          min="0"
          max="10"
          step="0.1"
          :value="view.targetSpeed"
          @input="slide('speed', $event)"
        />
      </label>
      <div class="row modes" role="group" aria-label="Скорость воспроизведения">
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
          {{ !view.paused ? 'Пауза' : view.finished || !view.phase ? 'Запуск' : 'Продолжить' }}
        </button>
        <button
          :disabled="!view.paused || view.finished"
          @click="emit('command', { type: 'step' })"
        >
          +1 кадр
        </button>
        <button title="Остановить и вернуть в начало" @click="emit('command', { type: 'reset' })">
          Сброс
        </button>
      </div>
      <label>
        <span class="row">
          Фаза цикла
          <small v-if="!view.paused">Меняется на паузе</small>
          <strong>{{ (view.phase * 100).toFixed(1) }}%</strong>
        </span>
        <input
          type="range"
          aria-label="Фаза цикла"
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
      <div class="row modes" role="group" aria-label="Демонстрация">
        <button
          :aria-pressed="!view.straight"
          @click="view.straight && emit('command', { type: 'mode' })"
        >
          На месте
        </button>
        <button
          :aria-pressed="view.straight"
          :disabled="team"
          @click="!view.straight && emit('command', { type: 'mode' })"
        >
          По прямой
        </button>
      </div>
      <span v-if="team">Для движения по прямой выберите «Игрок» (6).</span>
      <template v-if="view.straight">
        <label class="check">
          <input
            type="checkbox"
            :checked="view.follow"
            @change="emit('command', { type: 'follow' })"
          />
          Камера следует за игроком (5 и 6)
        </label>
        <div class="row">
          <span>{{ view.finished ? 'Финиш' : 'Пройдено' }} · {{ view.distance.toFixed(2) }} м</span>
          <button @click="emit('command', { type: 'repeat' })">Повторить проход</button>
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
        Показатели анимации
      </label>
      <dl v-if="view.diagnostics">
        <dt>Состояние</dt>
        <dd>{{ stateLabels[view.state] }}</dd>
        <dt>Цель</dt>
        <dd>{{ stateLabels[view.target] }}</dd>
        <dt>Вес цели</dt>
        <dd>{{ (view.blend * 100).toFixed(0) }}%</dd>
        <dt>Скорость</dt>
        <dd>{{ view.speed.toFixed(2) }} м/с</dd>
        <dt>Частота шагов</dt>
        <dd>{{ view.cadence.toFixed(2) }} шаг/с</dd>
        <dt>Длина шага</dt>
        <dd>{{ view.stepLength.toFixed(2) }} м</dd>
        <dt>Опорная нога</dt>
        <dd>{{ support[view.support] }}</dd>
        <dt>Обновление</dt>
        <dd>{{ view.updateMs.toFixed(3) }} мс</dd>
      </dl>
      <label v-for="(label, value) in markers" :key="value" class="check">
        <input
          type="checkbox"
          :checked="view.markers[value]"
          @change="emit('command', { type: 'marker', value })"
        />
        {{ label }}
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
  display: grid;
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
  display: grid;
  grid-template-columns: 1fr auto;
  margin: 0;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 6px;
  gap: 3px;
}
dd {
  margin: 0;
  text-align: right;
  color: var(--teal);
}
</style>
