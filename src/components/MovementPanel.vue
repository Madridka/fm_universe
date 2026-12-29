<script setup lang="ts">
import { movementViews, type MovementView } from '../game/camera/CameraManager'
import { stateLabels } from '../game/core/AnimationShortcuts'
import {
  gazeModes,
  settings,
  type MovementCommand,
  type MovementSnapshot,
} from '../game/diagnostics/MovementDemo'
import { routes, type FacingMode, type Route } from '../game/movement/MovementPlayground'
import { teamModes, type TeamMode } from '../game/movement/TeamMovement'
import { pitch } from '../game/config/pitch.config'

defineProps<{ view: MovementSnapshot }>()
const emit = defineEmits<{ command: [command: MovementCommand] }>()
const sectors = {
  forward: 'Вперёд',
  forwardLeft: 'Вперёд влево',
  forwardRight: 'Вперёд вправо',
  backward: 'Назад',
  backwardLeft: 'Назад влево',
  backwardRight: 'Назад вправо',
  left: 'Влево',
  right: 'Вправо',
}
const modes = {
  locked: 'Сохранять корпус',
  free: 'Свободно по полю',
  auto: 'Поворот по движению',
}
const axes = { x: pitch.length / 2, z: pitch.width / 2 }
function field(event: Event) {
  return (event.target as HTMLSelectElement | HTMLInputElement).value
}
function degrees(value: number) {
  return Math.round(value) + '°'
}
</script>

<template>
  <section class="movement" aria-label="Тестирование движения">
    <header>
      <div class="row heading">
        <strong>{{ view.team ? 'Team Movement Demo' : 'Тестирование движения' }}</strong>
        <button title="Вернуться к анимациям (Esc)" @click="emit('command', { type: 'exit' })">
          ← Назад
        </button>
      </div>
      <label v-if="view.single" class="line">
        Маршрут
        <select
          :value="view.single.route"
          @change="emit('command', { type: 'route', value: field($event) as Route | 'manual' })"
        >
          <option value="manual">Ручное управление</option>
          <option v-for="(label, key) in routes" :key="key" :value="key">{{ label }}</option>
        </select>
      </label>
      <template v-else>
        <label class="line"
          >Сценарий
          <select
            :value="view.team"
            @change="emit('command', { type: 'team', value: field($event) as TeamMode })"
          >
            <option v-for="(label, key) in teamModes" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>
        <label class="line"
          >Игрок
          <select
            :value="view.selected"
            @change="emit('command', { type: 'select', value: Number(field($event)) })"
          >
            <option v-for="(name, i) in view.names" :key="i" :value="i">{{ name }}</option>
          </select>
        </label>
      </template>
      <label class="line"
        >Камера
        <select
          :value="view.camera"
          @change="emit('command', { type: 'camera', value: field($event) as MovementView })"
        >
          <template v-for="(label, key, i) in movementViews" :key="key">
            <option v-if="view.team || key !== 'all'" :value="key">
              {{ i + 1 }} · {{ label }}
            </option>
          </template>
        </select>
      </label>
      <div class="row transport">
        <button class="primary" @click="emit('command', { type: 'pause' })">
          {{ view.finished || view.paused ? 'Запуск' : 'Пауза' }}
        </button>
        <button
          v-if="view.single && view.single.route !== 'manual'"
          :disabled="view.finished"
          @click="emit('command', { type: 'stop' })"
        >
          Стоп
        </button>
        <button @click="emit('command', { type: 'repeat' })">Повтор</button>
        <button @click="emit('command', { type: 'home' })">В начало</button>
      </div>
    </header>
    <div class="scroll">
      <div v-if="view.single" class="fields">
        <template v-if="view.single.route === 'manual'">
          <p>
            W A S D · движение &nbsp; Shift · ускорение<br />Q / E · поворот корпуса &nbsp; X ·
            разворот
          </p>
          <label class="line"
            >Направление
            <select
              :value="view.single.mode"
              @change="emit('command', { type: 'mode', value: field($event) as FacingMode })"
            >
              <option v-for="(label, key) in modes" :key="key" :value="key">{{ label }}</option>
            </select>
          </label>
        </template>
        <div
          v-if="view.single.route !== 'defense'"
          class="row modes"
          role="group"
          aria-label="Стойка"
        >
          <button
            :aria-pressed="!view.single.defensive"
            @click="view.single.defensive && emit('command', { type: 'stance' })"
          >
            Обычная
          </button>
          <button
            :aria-pressed="view.single.defensive"
            @click="!view.single.defensive && emit('command', { type: 'stance' })"
          >
            Защитная
          </button>
        </div>
        <p v-else>Защитная стойка · корпус направлен к центру поля</p>
      </div>

      <div class="readings fields">
        <div class="row">
          <strong>{{ stateLabels[view.state] }}</strong>
          <span>{{ view.speed ? sectors[view.sector] : 'На месте' }}</span>
        </div>
        <dl>
          <dt>Скорость</dt>
          <dd>{{ view.speed.toFixed(2) }} м/с · {{ (view.speed * 3.6).toFixed(1) }} км/ч</dd>
          <dt>Цель · ускорение</dt>
          <dd>{{ view.target.toFixed(1) }} м/с · {{ view.acceleration.toFixed(1) }} м/с²</dd>
          <dt>Фаза цикла</dt>
          <dd>{{ (view.phase * 100).toFixed(1) }}%</dd>
          <dt>Поле X / Z</dt>
          <dd>{{ view.x.toFixed(2) }} / {{ view.z.toFixed(2) }} м</dd>
          <dt>Отн. угол</dt>
          <dd>{{ view.speed ? degrees(view.relative) : '—' }}</dd>
        </dl>
        <div class="row directions">
          <span>Ход {{ view.speed ? degrees(view.movement) : '—' }}</span>
          <span>Корпус {{ degrees(view.facing) }}</span>
          <span>Взгляд {{ degrees(view.look) }}</span>
        </div>
        <button :aria-pressed="view.arrows" @click="emit('command', { type: 'arrows' })">
          {{ view.arrows ? 'Скрыть стрелки' : 'Показать стрелки' }}
        </button>
      </div>

      <template v-if="view.single">
        <details :open="view.single.route !== 'manual'">
          <summary>
            Параметры движения <small>{{ view.single.settings.speed.toFixed(1) }} м/с</small>
          </summary>
          <div class="fields">
            <label v-for="([label, unit, min, max, step], key) in settings" :key="key">
              <span class="row"
                >{{ label }} <b>{{ +view.single.settings[key].toFixed(1) }} {{ unit }}</b></span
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
            Корпус и взгляд <small>{{ degrees(view.facing) }} / {{ degrees(view.look) }}</small>
          </summary>
          <div class="fields">
            <template v-if="view.single.route === 'manual'">
              <div class="row transport">
                <button
                  v-for="turn in [45, 90, 180, -90, -45]"
                  :key="turn"
                  @click="emit('command', { type: 'turn', value: turn })"
                >
                  {{ turn > 0 ? '+' : '' }}{{ turn }}°
                </button>
              </div>
              <label
                >Целевой угол корпуса · {{ degrees(view.single.facingTarget) }}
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
              >Взгляд
              <select
                :value="view.single.gaze"
                @change="
                  emit('command', { type: 'gaze', value: field($event) as keyof typeof gazeModes })
                "
              >
                <option v-for="(label, key) in gazeModes" :key="key" :value="key">
                  {{ label }}
                </option>
              </select>
            </label>
            <label v-if="view.single.gaze === 'angle'"
              >Цель взгляда · {{ degrees(view.single.angle) }}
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
                >{{ axis.toUpperCase() }} · {{ view.single.point[axis] }} м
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
            <p>0° вдоль +Z, 90° вдоль +X. Поворот шеи ограничен.</p>
          </div>
        </details>
      </template>
      <div v-else class="fields">
        <div class="row">
          <strong>Две команды · 4-3-3</strong><small>Seed {{ view.seed }}</small>
        </div>
        <p>← / → · выбрать игрока. Для слежения используйте камеру 3, 5 или 6.</p>
        <dl>
          <dt>Активных контроллеров</dt>
          <dd>{{ view.active }} / 22</dd>
          <dt>Обновление всей группы</dt>
          <dd>{{ view.totalMs.toFixed(3) }} мс</dd>
          <dt>В среднем на игрока</dt>
          <dd>{{ view.averageMs.toFixed(3) }} мс</dd>
        </dl>
        <dl>
          <template v-for="(n, key) in view.count" :key="key">
            <dt>{{ stateLabels[key] }}</dt>
            <dd>{{ n }}</dd>
          </template>
        </dl>
      </div>
    </div>
  </section>
</template>

<style scoped>
.movement {
  display: flex;
  flex-direction: column;
  min-height: 0;
  font-variant-numeric: tabular-nums;
}
.scroll {
  overflow: auto;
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
.row {
  justify-content: space-between;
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
  margin: 0;
}
dl {
  display: grid;
  grid-template-columns: 1fr auto;
  margin: 0;
  gap: 3px;
}
dd {
  text-align: right;
  margin: 0;
}
.directions {
  font-weight: 600;
  flex-wrap: wrap;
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
