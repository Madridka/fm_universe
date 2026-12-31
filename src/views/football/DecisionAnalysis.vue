<script setup lang="ts">
/** Объясняет записанное решение и передаёт подсветку маршрута на поле. */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { usePositionLabels } from '@/composables/usePositionLabels'

import type { Report } from '@/football/simulation/engine'

const props = defineProps<{ report: Report; names: Record<number,string>; identity: string; selected?: string }>()
defineEmits<{ select: [id: string] }>()
const { t } = useI18n()
const code = usePositionLabels()
const tabs = ['overview','vision','options','rules','execution','memory']
const tab = ref('overview')
const columns = ['action','target','d','success','actual','benefit','risk','instruction','utility','probability'] as const
type Column = (typeof columns)[number]
const sort = ref<Column>('utility')
const reverse = ref(true)
const r = computed(() => props.report)
const chosen = computed(() => r.value.decision.chosen)
const focus = computed(() => r.value.decision.options.find(o => o.id === props.selected) ?? chosen.value)
const rows = computed(() => r.value.decision.options.map((o,i) => ({
  id: o.id, action: t('decision.label.' + o.action), target: props.names[o.target ?? -1] ?? '—',
  d: o.d, success: o.success * 100, actual: r.value.actual[i] ? r.value.actual[i].success * 100 : '—',
  benefit: o.factors.reduce((sum,f) => sum + Math.max(f.contribution,0),0), risk: o.risk * 100,
  instruction: o.factors.find(f => f.id === 'instruction')?.contribution ?? 0,
  utility: o.utility, probability: o.probability * 100,
})).sort((a,b) => {
  const x = a[sort.value]
  const y = b[sort.value]
  return (reverse.value ? -1 : 1) * (x < y ? -1 : x > y ? 1 : 0)
}))
/** Сортирует только представление, оставляя порядок расчёта неизменным. */
const order = (key: Column) => {
  reverse.value = key === sort.value ? !reverse.value : true
  sort.value = key
}
/** Форматирует числа при выводе в компактную таблицу. */
const fmt = (n: number | string) => typeof n === 'number' ? n.toFixed(2) : n
const metrics = computed(() => {
  const { start, view, physical, execution: x, state } = r.value
  const allies = state.players.filter(q => q.team === start.team).length - 1
  const seen = view.contacts.filter(q => q.team === start.team).length
  return {
    overview: {
      position: code(start.position), possession: start.possession, pressure: t('decision.level.p' + physical.level),
      physical: physical.physical, felt: view.stress.felt, challenge: physical.challenge,
      available: view.stress.available, time: view.time, target: props.names[chosen.value.target ?? -1] ?? '—',
      temperature: r.value.decision.temperature,
    },
    vision: {
      allies: seen + ' / ' + allies, rivals: (view.contacts.length-seen) + ' / ' + (state.players.length-allies-1),
      scan: start.lastScan, attention: view.attention, central: view.central, peripheral: view.peripheral,
      missed: r.value.missed.map(id => props.names[id]).join(', ') || '—',
      plan: r.value.plan ? t('decision.label.' + r.value.plan.split('/')[0]) : '—',
    },
    execution: {
      technique: chosen.value.technique ? t('attributes.labels.' + chosen.value.technique) : t('decision.label.standard'),
      prep: chosen.value.prep, setup: x.setup, angle: chosen.value.angle, direction: x.direction,
      error: x.error, powerError: x.powerError, speed: x.speed, flight: x.flight,
      touch: x.touch ? t('decision.label.' + x.touch.result) : '—',
      result: t('decision.label.' + x.result),
    },
  }
})
</script>
<template>
  <div class="tw:flex tw:flex-wrap tw:gap-1">
    <button v-for="key in tabs" :key="key" :class="{ active: tab === key }" @click="tab = key">{{ t('decision.label.'+key) }}</button>
  </div>
  <h3>{{ identity }}</h3>
  <strong :style="{ color: r.execution.success ? 'var(--fm-success)' : 'var(--fm-warning)' }">
    {{ t('decision.label.'+chosen.action) }} → {{ t('decision.label.'+r.execution.result) }}
  </strong>
  <template v-if="tab === 'overview' || tab === 'vision' || tab === 'execution'">
    <div v-for="(value,key) in metrics[tab]" :key="key" class="metric">
      <span>{{ t('decision.label.'+key) }}</span><b>{{ fmt(value) }}</b>
    </div>
    <template v-if="tab === 'execution'">
      <div v-for="key in chosen.keys" :key="key" class="metric">
        {{ t('attributes.labels.' + key) }} <b>{{ fmt(r.start.profile.abilities[key]) }}</b>
      </div>
    </template>
    <div v-if="tab === 'overview'">{{ chosen.tags.map(k => t('decision.label.' + k)).join(' · ') }}</div>
  </template>
  <template v-if="tab === 'options'">
    <div class="tw:overflow-auto">
      <table>
        <thead><tr><th v-for="key in columns" :key="key"><button @click="order(key)">{{ t('decision.label.'+key) }}</button></th></tr></thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id" :class="{ active: focus.id === row.id }" @click="$emit('select',row.id)">
            <td v-for="key in columns" :key="key">{{ fmt(row[key]) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <h3>{{ focus.tags.map(k => t('decision.label.'+k)).join(' · ') }}</h3>
    <div v-for="f in focus.factors" :key="f.id" class="metric">
      <span :title="fmt(f.raw)">{{ t('decision.label.' + f.id) }}</span>
      <b :style="{ color: f.contribution < 0 ? 'var(--fm-danger)' : 'var(--fm-success)' }">
        {{ fmt(f.normalized) }} × {{ f.weight }} = {{ fmt(f.contribution) }}
      </b>
    </div>
    <h3>{{ t('decision.excluded') }}</h3>
    <div v-for="o in r.decision.excluded" :key="o.id">{{ t('decision.label.'+o.action) }} · {{ t('decision.label.'+o.reason) }}</div>
  </template>
  <template v-if="tab === 'rules'">
    <p v-if="!r.decision.rules.log.length">{{ t('decision.none') }}</p>
    <div v-for="row in r.decision.rules.log" :key="row.rule.id">
      <h3>{{ row === r.decision.rules.winner ? '★' : row.active ? '✓' : '×' }} {{ t('decision.label.' + row.rule.prefer) }} · {{ fmt(row.rank) }}</h3>
      <div v-for="(test,i) in row.trace" :key="i">{{ test.passed ? '✓' : '×' }} {{ t('decision.label.'+test.key) }} · {{ typeof test.actual === 'number' ? fmt(test.actual) : t('decision.label.'+test.actual) }}</div>
    </div>
  </template>
  <template v-if="tab === 'vision' || tab === 'memory'">
    <div v-for="q in r.view.contacts" :key="q.id" class="metric">
      {{ names[q.id] }} · {{ t('decision.label.' + q.source) }}
      <b>{{ fmt(q.x) }}, {{ fmt(q.y) }} · {{ Math.round(q.certainty*100) }}%</b>
    </div>
    <div v-for="(h,i) in r.state.players.find(p => p.id === r.start.id)?.history" :key="i" class="metric">
      {{ fmt(h.time) }} · {{ t('decision.label.' + h.action) }} · {{ names[h.other] }}
      <b>{{ h.success ? '✓' : '×' }} {{ t('attributes.labels.confidence') }} {{ fmt(h.change) }}</b>
    </div>
  </template>
</template>
