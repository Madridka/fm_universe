import assert from 'node:assert/strict'

import { loadFootballDatabase } from '@/football'
import { ABILITY_IDS } from '@/football/domain/attributes'
import { SKILLS } from '@/football/simulation/actions'
import { WEIGHTS } from '@/football/simulation/decision'
import { batch, simulate } from '@/football/simulation/engine'
import { EMPHASIS, EXPERIMENTS } from '@/football/simulation/experiments'
import { parseScenario } from '@/football/simulation/format'
import { ACTIONS, CONFIG, EVENTS, owner, TAGS, VERSIONS } from '@/football/simulation/model'
import { PHYSICS } from '@/football/simulation/physics'
import { scenario, SCENARIOS, substitute } from '@/football/simulation/scenarios'
import { collectTrial } from '@/football/simulation/statistics'
import { PROFILE_WEIGHTS } from '@/football/simulation/technique'

import en from '@/locales/en/decision.json'
import enExperiments from '@/locales/en/experiments.json'
import ru from '@/locales/ru/decision.json'
import ruExperiments from '@/locales/ru/experiments.json'

for (const value of [...Object.values(CONFIG), ...Object.values(PHYSICS)])
  assert.ok(Number.isFinite(value) && value > 0)
for (const weights of Object.values(PROFILE_WEIGHTS)) {
  assert.equal(
    Object.values(weights).reduce((sum, w) => sum + w, 0),
    100,
  )
  for (const [id, w] of Object.entries(weights))
    assert.ok(Number.isFinite(w) && w > 0 && ABILITY_IDS.some(a => a === id))
}
assert.ok(VERSIONS.engine && VERSIONS.balance && VERSIONS.events && VERSIONS.scenario)
for (const messages of [ruExperiments, enExperiments]) {
  for (const key of EXPERIMENTS) {
    assert.ok(messages.name[key] && messages.change[key] && messages.purpose[key])
    for (const id of EMPHASIS[key]) assert.ok(messages.metric[id])
  }
}
assert.ok(CONFIG.short < CONFIG.long && CONFIG.central < CONFIG.peripheral)
assert.equal(new Set(TAGS).size, TAGS.length)
for (const action of ACTIONS) {
  assert.ok(SKILLS[action].length)
  for (const id of SKILLS[action]) assert.ok(ABILITY_IDS.includes(id))
}
for (const [id, weight] of Object.entries(WEIGHTS)) {
  assert.ok(Number.isFinite(weight) && Math.abs(weight) <= 100, id)
}
for (const key of [...TAGS, ...EVENTS, ...Object.keys(WEIGHTS), ...Object.keys(PROFILE_WEIGHTS)]) {
  assert.ok(Object.hasOwn(ru.label, key) && Object.hasOwn(en.label, key), key)
}
for (const id of SCENARIOS) {
  const e = scenario(id)
  const copy = parseScenario(JSON.stringify(e))
  const report = simulate(e)
  const second = simulate(copy)
  assert.equal(JSON.stringify(report), JSON.stringify(second), id)
  assert.ok(Math.abs(report.decision.options.reduce((s, c) => s + c.probability, 0) - 1) < 1e-10)
  assert.ok(report.frames.every(f => Number.isFinite(f.ball.x + f.ball.y)))
  assert.deepEqual(batch(e, 1).records[0], collectTrial(report))
  assert.deepEqual(simulate(e, { mode: 'auto' }, false, false).state, report.state)
  for (const c of report.decision.options) {
    assert.ok(Math.abs(c.probability - c.intentProbability * c.variantProbability) < 1e-10)
    assert.ok(Math.abs(c.weights.reduce((s, w) => s + w.weight, 0) - 1) < 1e-10)
  }
  for (const [i, event] of report.state.events.entries()) {
    assert.ok(!i || event.time >= report.state.events[i - 1].time)
    assert.equal(report.state.players.find(p => p.id === event.actor)?.team, event.team)
    if (event.type === 'DECISION_MADE') assert.ok(Math.abs(event.time - report.view.time) < 1e-8)
  }
}
const database = await loadFootballDatabase()
for (const id of ['player-luka-modric', 'player-toni-kroos', 'player-casemiro']) {
  const snapshot = database.data.playerSnapshots.find(
    s => s.playerId === id && s.effectiveFrom === '2018-05-26',
  )
  assert.ok(snapshot)
  const e = scenario('press', 512)
  substitute(owner(e), snapshot)
  const { counts, successful, executed } = batch(e, 100)
  console.log(snapshot.id, { counts, successful, executed })
}
for (const control of [
  { mode: 'coach', tag: 'pass', target: 2, strength: 'STRICT' },
  { mode: 'manual', tag: 'beat' },
] as const) {
  const e = scenario('wing')
  assert.deepEqual(batch(e, 1, control).records[0], collectTrial(simulate(e, control)))
}
assert.equal(batch(scenario('press'), 10, { mode: 'manual', tag: 'shot' }).unavailable, 10)
console.log(VERSIONS)
