import assert from 'node:assert/strict'

import { loadFootballDatabase } from '@/football'
import { ABILITY_IDS } from '@/football/domain/attributes'
import { SKILLS } from '@/football/simulation/actions'
import { WEIGHTS } from '@/football/simulation/decision'
import { batch, simulate } from '@/football/simulation/engine'
import { parseScenario } from '@/football/simulation/format'
import { ACTIONS, CONFIG, EVENTS, owner, TAGS } from '@/football/simulation/model'
import { scenario, SCENARIOS, substitute } from '@/football/simulation/scenarios'
import en from '@/locales/en/decision.json'
import ru from '@/locales/ru/decision.json'

for (const value of Object.values(CONFIG)) assert.ok(Number.isFinite(value) && value > 0)
assert.ok(CONFIG.short < CONFIG.long && CONFIG.central < CONFIG.peripheral)
assert.equal(new Set(TAGS).size, TAGS.length)
for (const action of ACTIONS) {
  assert.ok(SKILLS[action].length)
  for (const id of SKILLS[action]) assert.ok(ABILITY_IDS.includes(id))
}
for (const [id, weight] of Object.entries(WEIGHTS)) {
  assert.ok(Number.isFinite(weight) && Math.abs(weight) <= 100, id)
}
for (const key of [...TAGS, ...EVENTS, ...Object.keys(WEIGHTS)]) {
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
}
const database = await loadFootballDatabase()
for (const id of ['player-luka-modric','player-toni-kroos','player-casemiro']) {
  const snapshot = database.data.playerSnapshots.find(s => s.playerId === id && s.effectiveFrom === '2018-05-26')
  assert.ok(snapshot)
  const e = scenario('press',512)
  substitute(owner(e),snapshot)
  console.log(snapshot.id,batch(e,100))
}
