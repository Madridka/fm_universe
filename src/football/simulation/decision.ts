import { generate } from '@/football/simulation/actions'
import {
  aperture,
  clamp,
  distance,
  goal,
  lane,
  predict,
  space,
} from '@/football/simulation/geometry'
import { instructions } from '@/football/simulation/instructions'
import { rankIntentions } from '@/football/simulation/intentions'
import { adaptation } from '@/football/simulation/memory'
import { CONFIG, stream, STRENGTH } from '@/football/simulation/model'
import { fatigue } from '@/football/simulation/movement'
import { PHYSICS } from '@/football/simulation/physics'

import type { Candidate } from '@/football/simulation/actions'
import type { Contact, Control, Episode, Participant } from '@/football/simulation/model'
import type { Perception } from '@/football/simulation/perception'

export { rankIntentions }

/** Веса вкладов при единичной нормализованной величине. */
export const WEIGHTS = {
  retention: 17,
  progress: 20,
  threat: 26,
  room: 10,
  relief: 9,
  continuation: 6,
  difficulty: -7,
  interception: -23,
  counter: -12,
  preference: 15,
  psychology: 7,
  time: -9,
  tactics: 10,
  instruction: CONFIG.instructionCap,
  recent: 8,
  preparation: 4,
}
/** Прогнозирует опасность по переданному снимку, не обращаясь к составу мира. */
export const forecast = (
  e: Episode,
  p: Participant,
  c: Candidate,
  contacts: Contact[],
  delay: number,
) => {
  const rivals = contacts.filter(q => q.team !== p.team)
  const deceleration = c.lofted ? PHYSICS.airDeceleration : PHYSICS.rollDeceleration
  const endSpeed = Math.sqrt(Math.max(0, c.speed ** 2 - 2 * deceleration * c.d))
  const speed = c.kick ? (c.speed + endSpeed) / 2 : c.speed
  const t = Math.min(CONFIG.horizon, delay + c.prep + c.d / speed)
  const future = rivals.map(q => predict(q, t, e.field))
  const room = space(c.point, future)
  const path = lane(
    p,
    c.point,
    rivals.map(q => ({ ...q, ...predict(q, delay + c.prep, e.field) })),
    speed,
  )
  const disguise = c.technique === 'disguisedPass' ? 1 - c.skill * 0.2 : 1
  const crossing = c.lofted ? 0.55 : 1
  const risk = c.kick
    ? path.risk * crossing * disguise
    : clamp(1 - room / 4) * (1 - c.quality * 0.6)
  const success = clamp((0.42 + c.quality * 0.62 - c.difficulty * 0.45) * (1 - risk))
  return { risk, room, success, intercept: path.point, t }
}
/** Отделяет желание применить приём от способности его выполнить. */
const preference = (p: Participant, c: Candidate, width: number) => {
  const t = p.profile.tendencies
  if (c.tags.includes('switch')) return t.switchPlay
  if (c.tags.includes('cross')) return t.crossFrequency
  if (c.tags.includes('through')) return t.throughBalls
  if (c.action === 'shot')
    return c.tags.includes('longShot') ? t.longShotFrequency : t.shootingFrequency
  if (c.action === 'dribble' || c.action === 'beat') return t.dribbleFrequency
  if (c.action === 'carry') return t.forwardRuns
  if (c.action === 'redirect')
    return Math.abs(c.point.y - width / 2) < Math.abs(p.y - width / 2) ? t.cutInside : t.stayWide
  if (c.action === 'wait' || c.action === 'hold') return t.holdBall
  return 50
}
/** Проверяет команду относительно конкретного способа исполнения после фильтра доступности. */
export const matchesControl = (c: Candidate, control: Control) =>
  !!(control.tag || control.target || control.candidate) &&
  (!control.tag || c.tags.includes(control.tag)) &&
  (control.target === undefined || control.target === c.target) &&
  (!control.candidate || control.candidate === c.id) &&
  (!control.standard ||
    (!c.technique && (control.tag === 'oneTouch' || !c.tags.includes('oneTouch'))))

/** Вычисляет вклад каждого фактора и выбирает намерение независимо от числа вариантов техники. */
export const decide = (
  e: Episode,
  p: Participant,
  view: Perception,
  control: Control,
  plan?: string,
  triggeredRules: string[] = [],
) => {
  const all = generate(e, p, view, control)
  const available = all.filter(c => !c.reason)
  const { abilities: a, tendencies: t, personality: m } = p.profile
  const s = p.state
  const g = goal(e.field, e.direction[p.team])
  const deficit = e.score[1 - p.team] - e.score[p.team]
  const urgency =
    clamp((e.minute - 55) / 35) * Math.sign(deficit) * (Math.abs(deficit) === 1 ? 0.8 : 1)
  const judgement = (a.decisions + a.anticipation + a.tacticalAwareness) / 300
  const reports = available.map(c => {
    const f = forecast(e, p, c, view.contacts, view.time)
    const error = (stream(e, 'estimate' + c.id)() - 0.5) * (1 - judgement) * 0.6
    const certainty = view.contacts.find(q => q.id === c.target)?.certainty ?? 1
    const success = clamp(f.success + error - (1 - certainty) * 0.24)
    if (success > 0.72 && c.action === 'pass') c.tags.push('safe')
    return { ...c, ...f, success }
  })
  const rules = instructions(e, p, view, reports, triggeredRules)
  const impulse = (s.frustration / 100) * (1 - m.selfControl / 100)
  const temperature =
    CONFIG.temperature +
    (1 - judgement) * 7 +
    (fatigue(p) + impulse) * 2 +
    view.stress.felt * (1 - a.composure / 100) * 4 +
    (300 - m.consistency - m.tacticalDiscipline - s.confidence) / 100
  const scores = reports
    .map(c => {
      const shot = c.action === 'shot'
      const progress = c.progress / 28
      const loss = 1 - c.success
      const riskTaste = (t.riskTaking + s.confidence + e.risk) / 300
      const rule = rules.winner
      const boost = rule?.ids.includes(c.id) ? STRENGTH[rule.rule.strength] : 0
      const advice =
        control.mode === 'coach' && matchesControl(c, control)
          ? STRENGTH[control.strength ?? 'PRIORITY'] *
            clamp(view.stress.available / Math.max(CONFIG.step, view.time))
          : 0
      const familiar = p.profile.positionFamiliarity?.[p.position] ?? 35
      const raw: Record<keyof typeof WEIGHTS, number> = {
        retention: shot || c.action === 'clear' ? 0 : c.success * (1 - urgency * 0.35),
        progress: progress * (1 + urgency * 0.5),
        threat: shot
          ? c.success * clamp(aperture(p, g) / 25) * 1.8
          : c.action === 'clear'
            ? -0.8
            : (distance(p, g) - distance(c.point, g)) / 45,
        room: shot ? 0 : c.room / 12,
        relief: view.stress.felt * (c.kick || c.action === 'shield' ? 1 : c.room / 8),
        continuation: c.target ? (c.success * c.room) / 10 : 0,
        difficulty: c.difficulty,
        interception: c.risk * (1.3 - riskTaste * 0.65),
        counter: loss * clamp(distance(p, g) / e.field.length) * (1 - riskTaste),
        preference:
          (preference(p, c, e.field.width) - 50) / 50 +
          (c.tags.includes('oneTouch') ? (t.oneTouchPlay - 50) / 75 : 0),
        psychology: c.target
          ? (m.teamwork - 50) / 50
          : (loss *
              (s.morale +
                s.motivation +
                m.ambition +
                (m.importantMatches * e.importance) / 100 -
                200)) /
            150,
        time:
          (c.prep + (c.action === 'wait' ? 0.6 : 0)) * (t.tempoPreference / 100 + view.stress.felt),
        tactics:
          (progress *
            (e.phase === 'transition' ? 1 : e.phase === 'defence' ? -0.25 : 0.2) *
            familiar) /
          100,
        instruction: ((boost + advice) * rules.compliance) / rules.cap,
        recent: adaptation(p, e.time, c.target ?? c.marker ?? -1, c.action),
        preparation: Number(c.id === plan),
      }
      const factors = (Object.keys(raw) as (keyof typeof raw)[]).map(id => {
        const normalized = clamp(raw[id], -1, 1)
        return {
          id,
          raw: raw[id],
          normalized,
          weight: WEIGHTS[id],
          contribution: normalized * WEIGHTS[id],
        }
      })
      const utility = factors.reduce((sum, f) => sum + f.contribution, 0)
      return { ...c, factors, utility }
    })
    .sort((a, b) => b.utility - a.utility)
  const options = rankIntentions(scores, temperature)
  const groups = [...new Map(options.map(c => [c.intent, c.intentProbability])).entries()]
  let draw = stream(e, 'choice')()
  const intent = (groups.find(([, probability]) => (draw -= probability) <= 0) ??
    groups.at(-1))?.[0]
  const variants = options.filter(c => c.intent === intent)
  let method = stream(e, 'variant')()
  const chosen =
    control.mode === 'manual'
      ? options.find(c => matchesControl(c, control))
      : (variants.find(c => (method -= c.variantProbability) <= 0) ?? variants.at(-1))
  if (!chosen) {
    const excluded = all.find(c => matchesControl(c, control))
    const invisible =
      control.target !== undefined && !view.contacts.some(q => q.id === control.target)
    throw new RangeError(excluded?.reason ?? (invisible ? 'unreachable' : 'unavailable'))
  }
  return { chosen, options, rules, temperature, excluded: all.filter(c => c.reason) }
}
export type Decision = ReturnType<typeof decide>
