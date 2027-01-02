<script setup lang="ts">
/** Объясняет записанное решение и передаёт подсветку маршрута на поле. */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import DecisionHint from '@/views/football/DecisionHint.vue'
import DecisionTechnique from '@/views/football/DecisionTechnique.vue'

import { usePositionLabels } from '@/composables/usePositionLabels'

import { matchesControl } from '@/football/simulation/decision'

import type { Report } from '@/football/simulation/engine'

const props = defineProps<{
  report: Report
  names: Record<number, string>
  identity: string
  selected?: string
}>()
defineEmits<{ select: [id: string] }>()
const { t, te, locale } = useI18n()
const code = usePositionLabels()
const tabs = ['overview', 'vision', 'options', 'rules', 'execution', 'memory']
const tab = ref('overview')
const columns = [
  'action',
  'target',
  'angle',
  'method',
  'd',
  'success',
  'actual',
  'benefit',
  'risk',
  'instruction',
  'utility',
  'probability',
] as const
type Column = (typeof columns)[number]
const sort = ref<Column>('utility')
const reverse = ref(true)
const r = computed(() => props.report)
const chosen = computed(() => r.value.decision.chosen)
const focus = computed(
  () => r.value.decision.options.find(o => o.id === props.selected) ?? chosen.value,
)
const rows = computed(() =>
  r.value.decision.options
    .map((o, i) => ({
      id: o.id,
      action: t('decision.label.' + o.action),
      target: props.names[o.target ?? -1] ?? '—',
      angle: o.angle,
      method: o.technique ? t('attributes.labels.' + o.technique) : t('decision.label.standard'),
      d: o.d,
      success: o.success * 100,
      actual: r.value.actual[i] ? r.value.actual[i].success * 100 : '—',
      benefit: o.factors.reduce((sum, f) => sum + Math.max(f.contribution, 0), 0),
      risk: o.risk * 100,
      instruction: o.factors.find(f => f.id === 'instruction')?.contribution ?? 0,
      utility: o.utility,
      probability: o.probability * 100,
    }))
    .sort((a, b) => {
      const x = a[sort.value]
      const y = b[sort.value]
      return (reverse.value ? -1 : 1) * (x < y ? -1 : x > y ? 1 : 0)
    }),
)
/** Сортирует только представление, оставляя порядок расчёта неизменным. */
const order = (key: Column) => {
  reverse.value = key === sort.value ? !reverse.value : true
  sort.value = key
}
/** Форматирует числа при выводе в компактную таблицу. */
const formatter = computed(
  () => new Intl.NumberFormat(locale.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
)
/** Оставляет текстовые результаты и локализует числовые показатели. */
const fmt = (n: number | string) => (typeof n === 'number' ? formatter.value.format(n) : n)
/** Различает варианты одной передачи по адресату, способу исполнения и направлению в градусах. */
const describe = (option: Report['decision']['chosen']) =>
  [
    t('decision.label.' + option.action),
    props.names[option.target ?? -1],
    option.tags.includes('oneTouch') && t('decision.label.oneTouch'),
    option.technique && t('attributes.labels.' + option.technique),
    fmt(option.angle) + '°',
  ]
    .filter(Boolean)
    .join(' · ')
const explanation = computed(() => {
  const { control, decision, initialDecision, decided, execution, decisionView, start, state } =
    r.value
  const c = chosen.value
  const events = state.events.filter(e => e.cycle === state.cycle)
  const lost = events.find(e => e.type === 'TEAM_POSSESSION_LOST' && e.team === start.team)
  if (!decided) {
    const interrupted = [t('decision.why.undecided', { action: describe(c) })]
    if (lost) interrupted.push(t('decision.why.lost'))
    return interrupted
  }
  const facts = []
  const target = decisionView.contacts.find(q => q.id === c.target)
  if (target)
    facts.push(
      t('decision.why.seen', {
        name: props.names[start.id],
        target: props.names[target.id],
        source: t('decision.label.' + target.source),
      }),
    )
  const strongest = c.factors
    .filter(f => f.contribution > 0)
    .sort((a, b) => b.contribution - a.contribution)[0]
  if (control.mode === 'manual') facts.push(t('decision.why.manual'))
  else {
    if (strongest)
      facts.push(
        t('decision.why.factor', {
          label: t('decision.label.' + strongest.id),
          points: fmt(strongest.contribution),
        }),
      )
    if (decision.options[0]?.utility > c.utility)
      facts.push(
        t('decision.why.draw', {
          action: describe(decision.options[0]),
          share: fmt(100 * c.probability),
        }),
      )
  }
  if (execution.reevaluations) {
    const from = describe(initialDecision.chosen)
    const to = describe(c)
    if (execution.result === 'cancelled') facts.push(t('decision.why.cancelled'))
    else
      facts.push(from === to ? t('decision.why.unchanged') : t('decision.why.review', { from, to }))
  }
  const boost = c.factors.find(f => f.id === 'instruction')?.contribution ?? 0
  if (boost > 0) facts.push(t('decision.why.boost', { points: fmt(boost) }))
  if (control.mode === 'coach' && !matchesControl(c, control)) {
    const eligible = decision.options.some(o => matchesControl(o, control))
    facts.push(t(eligible ? 'decision.why.other' : 'decision.why.unavailable'))
    if (!eligible) {
      const reason = decision.excluded.find(o => matchesControl(o, control))?.reason
      if (reason) facts.push(t('decision.label.' + reason) + '.')
      else if (
        control.target !== undefined &&
        !decisionView.contacts.some(q => q.id === control.target)
      )
        facts.push(t('decision.why.unseen'))
    }
  }
  if (!execution.released) facts.push(t('decision.why.interrupted'))
  if (execution.released && c.kick && Math.abs(execution.error) >= 0.005)
    facts.push(t('decision.why.angle', { value: fmt(Math.abs(execution.error)) }))
  const interception = events.find(e => e.type === 'PASS_INTERCEPTED')
  if (interception)
    facts.push(t('decision.why.intercept', { name: props.names[interception.actor] }))
  if (lost) facts.push(t('decision.why.lost'))
  return facts
})
const metrics = computed(() => {
  const { start, view, physical, execution: x, state } = r.value
  const allies = state.players.filter(q => q.team === start.team).length - 1
  const kick = x.released && chosen.value.kick
  const seen = view.contacts.filter(q => q.team === start.team).length
  return {
    overview: {
      position: code(start.position),
      possession: start.possession,
      pressure: t('decision.level.p' + physical.level),
      physical: physical.physical,
      felt: view.stress.felt,
      challenge: physical.challenge,
      expectedContact: view.stress.challenge,
      available: view.stress.available,
      time: r.value.decided ? view.time : '—',
      target: r.value.decided ? (props.names[chosen.value.target ?? -1] ?? '—') : '—',
      temperature: r.value.decision.temperature,
    },
    vision: {
      allies: seen + ' / ' + allies,
      rivals: view.contacts.length - seen + ' / ' + (state.players.length - allies - 1),
      scan: start.lastScan,
      attention: view.attention,
      central: view.central,
      peripheral: view.peripheral,
      missed: !r.value.actual.length
        ? t('decision.unmeasured')
        : r.value.missed.map(id => props.names[id]).join(', ') || '—',
      plan: r.value.plan ? t('decision.label.' + r.value.plan.split('/')[0]) : '—',
    },
    execution: {
      technique: chosen.value.technique
        ? t('attributes.labels.' + chosen.value.technique)
        : t('decision.label.standard'),
      prep: chosen.value.prep,
      setup: x.setup,
      angle: chosen.value.angle,
      direction: kick ? x.direction : '—',
      error: kick ? x.error : '—',
      powerError: kick ? 100 * x.powerError : '—',
      requestedSpeed: kick ? x.requestedSpeed : '—',
      ballSpeed: kick ? x.speed : '—',
      peak: kick ? x.peak : '—',
      heightError: kick ? 100 * x.heightError : '—',
      flight: kick ? x.flight : '—',
      closestDistance: kick ? x.closestDistance : '—',
      reevaluations: x.reevaluations,
      status: t('decision.label.' + x.status),
      touch: x.touch ? t('decision.label.' + x.touch.result) : '—',
      result: t('decision.label.' + x.result),
    },
  }
})
</script>
<template>
  <div class="tw:flex tw:flex-wrap tw:gap-1">
    <button v-for="key in tabs" :key="key" :class="{ active: tab === key }" @click="tab = key">
      {{ t('decision.label.' + key) }}
    </button>
  </div>
  <h3>{{ identity }}</h3>
  <strong :style="{ color: r.execution.success ? 'var(--fm-success)' : 'var(--fm-warning)' }">
    {{ r.decided ? describe(chosen) : t('decision.totals.undecided') }} →
    {{ t('decision.label.' + r.execution.result) }}
  </strong>
  <section v-if="tab === 'overview'" class="tw:my-2 tw:rounded-md tw:bg-slate-800 tw:px-3 tw:py-2">
    <h3>{{ r.decided ? t('decision.why.title') : t('decision.label.expected') }}</h3>
    <p class="tw:leading-relaxed">{{ explanation.join(' ') }}</p>
  </section>
  <template v-if="tab === 'overview' || tab === 'vision' || tab === 'execution'">
    <div v-for="(value, key) in metrics[tab]" :key="key" class="metric">
      <DecisionHint v-if="te('decision.hint.' + key)" :text="t('decision.hint.' + key)">{{
        t('decision.label.' + key)
      }}</DecisionHint>
      <span v-else>{{ t('decision.label.' + key) }}</span><b>{{ fmt(value) }}</b>
    </div>
    <template v-if="tab === 'execution'">
      <DecisionTechnique :option="chosen" :report="r" />
      <h3 v-if="r.execution.duels.length">{{ t('decision.label.duels') }}</h3>
      <div v-for="(duel, index) in r.execution.duels" :key="index" class="metric">
        <b
          >{{ fmt(duel.time) }} {{ t('decision.sec') }} · {{ names[duel.defender] }} ·
          {{ t('decision.label.' + duel.result) }}</b
        >
        <span
          >{{ t('decision.label.control') }} {{ fmt(duel.control) }} ·
          {{ t('decision.label.defence') }} {{ fmt(duel.defence) }} ·
          {{ t('decision.label.noise') }} {{ fmt(duel.noise) }}</span
        >
      </div>
    </template>
    <div v-if="tab === 'overview'">
      {{ chosen.tags.map(k => t('decision.label.' + k)).join(' · ') }}
    </div>
  </template>
  <template v-if="tab === 'options'">
    <div class="tw:max-h-[32vh] tw:overflow-auto">
      <table>
        <thead>
          <tr>
            <th v-for="key in columns" :key="key">
              <button @click="order(key)">{{ t('decision.label.' + key) }}</button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in rows"
            :key="row.id"
            :class="{ active: focus.id === row.id }"
            tabindex="0"
            @click="$emit('select', row.id)"
            @keydown.enter.stop.prevent="$emit('select', row.id)"
            @keydown.space.stop.prevent="$emit('select', row.id)"
          >
            <td v-for="key in columns" :key="key">{{ fmt(row[key]) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <h3>{{ focus.tags.map(k => t('decision.label.' + k)).join(' · ') }}</h3>
    <DecisionTechnique :option="focus" :report="r" />
    <h3>{{ t('decision.label.utility') }}</h3>
    <div v-for="f in focus.factors" :key="f.id" class="metric">
      <DecisionHint :text="t('decision.raw', { value: fmt(f.raw) })">{{
        t('decision.label.' + (f.id === 'time' ? 'factorTime' : f.id))
      }}</DecisionHint>
      <b :style="{ color: f.contribution < 0 ? 'var(--fm-danger)' : 'var(--fm-success)' }">
        {{ fmt(f.normalized) }} × {{ f.weight }} = {{ fmt(f.contribution) }}
      </b>
    </div>
    <h3>{{ t('decision.excluded') }}</h3>
    <div v-for="o in r.decision.excluded" :key="o.id">
      {{ t('decision.label.' + o.action) }} · {{ t('decision.label.' + o.reason) }}
    </div>
  </template>
  <template v-if="tab === 'rules'">
    <p v-if="!r.decision.rules.log.length">{{ t('decision.none') }}</p>
    <div v-for="row in r.decision.rules.log" :key="row.rule.id">
      <h3>
        {{ row === r.decision.rules.winner ? '★' : row.active ? '✓' : '×' }}
        {{ t('decision.label.' + row.rule.prefer) }} · {{ fmt(row.rank) }}
      </h3>
      <div class="bar">
        <span v-for="key in ['applicable', 'triggered', 'context', 'matches'] as const" :key="key">
          {{ row[key] ? '✓' : '×' }} {{ t('decision.label.' + key) }}
        </span>
      </div>
      <strong v-if="row.context && row.tag">
        {{ t('decision.label.' + row.branch) }} · {{ t('decision.label.' + row.tag) }} ·
        {{ row.ids.length }}
      </strong>
      <div v-for="(test, i) in row.trace" :key="i">
        {{ test.passed ? '✓' : '×' }} {{ t('decision.label.' + test.key) }} ·
        {{
          typeof test.actual === 'number' ? fmt(test.actual) : t('decision.label.' + test.actual)
        }}
      </div>
    </div>
  </template>
  <template v-if="tab === 'vision' || tab === 'memory'">
    <div v-for="q in r.view.contacts" :key="q.id" class="metric">
      {{ names[q.id] }} · {{ t('decision.label.' + q.source) }}
      <b>{{ fmt(q.x) }}, {{ fmt(q.y) }} · {{ Math.round(q.certainty * 100) }}%</b>
    </div>
    <div
      v-for="(h, i) in r.state.players.find(p => p.id === r.start.id)?.history"
      :key="i"
      class="metric"
    >
      {{ fmt(h.time) }} · {{ t('decision.label.' + h.action) }} · {{ names[h.other] }}
      <b>{{ h.success ? '✓' : '×' }} {{ t('attributes.labels.confidence') }} {{ fmt(h.change) }}</b>
    </div>
  </template>
</template>
