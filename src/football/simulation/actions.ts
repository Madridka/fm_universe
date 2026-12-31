import { bearing, distance, goal, inside, move, nearest, predict, relative, turn } from '@/football/simulation/geometry'
import { CONFIG } from '@/football/simulation/model'
import { pace } from '@/football/simulation/movement'

import type { AbilityId, SpecialSkillId } from '@/football/domain/attributes'
import type { Action, Control, Episode, Participant, Point, Tag } from '@/football/simulation/model'
import type { Perception } from '@/football/simulation/perception'

export const SKILLS = {
  pass: ['shortPassing','vision','curve'], shot: ['finishing','composure','curve'],
  dribble: ['dribbling','ballControl','agility','balance','creativity'],
  beat: ['dribbling','acceleration','agility','strength','firstTouch'],
  escape: ['agility','acceleration','ballControl'], carry: ['ballControl','balance','acceleration'],
  turn: ['agility','balance','ballControl'], redirect: ['balance','agility'],
  shield: ['shielding','strength','balance'], hold: ['ballControl','strength'],
  wait: ['shielding','balance'], clear: ['shotPower','balance'],
  receive: ['firstTouch','ballControl','balance','reactions'], touch: ['firstTouch','agility','ballControl'],
} satisfies Record<Action, AbilityId[]>

/** Оценивает только навыки выбранного способа исполнения. */
export const mastery = (p: Participant, keys: AbilityId[]) =>
  keys.reduce((sum, key) => sum + p.profile.abilities[key], 0) / (100 * keys.length)

/** Строит уникальные намерения, сохраняя физические отказы для диагностики. */
export const generate = (e: Episode, p: Participant, view: Perception, control: Control) => {
  const dir = e.direction[p.team]
  const g = goal(e.field, dir)
  const forward = dir > 0 ? 0 : 180
  const allies = view.contacts.filter(q => q.team === p.team)
  const rivals = view.contacts.filter(q => q.team !== p.team)
  const marker = nearest(p, rivals)
  const { abilities: a, specialSkills: skills } = p.profile
  const manual = control.mode === 'manual' ? control.point : undefined
  const seen = new Set<string>()
  /** Параметризует один маршрут и выбирает технику до оценки полезности. */
  const build = (action: Action, point: Point, target?: number, lead = false, firstTime = false) => {
    const tags: Tag[] = [action]
    const d = distance(p, point)
    const angle = bearing(p, point)
    const rotation = turn(p.body, angle)
    const offset = Math.abs(rotation)
    const weak = p.foot !== 'BOTH' && p.foot !== undefined && (p.foot === 'LEFT' ? rotation > 45 : rotation < -45)
    const progress = (point.x - p.x) * dir
    const width = Math.abs(point.y - p.y)
    const kick = action === 'pass' || action === 'shot' || action === 'clear'
    const keys: AbilityId[] = [...SKILLS[action]]
    let technique: SpecialSkillId | undefined
    if (progress > 2) tags.push('forward')
    if (action === 'pass') {
      tags.push(d < CONFIG.short ? 'short' : d >= CONFIG.long ? 'long' : 'medium')
      if (width > 8 && Math.abs(progress) > 4) tags.push('diagonal')
      if (width > e.field.width * 0.45) tags.push('switch')
      if (progress < -2) tags.push('back')
      if (lead) tags.push('space')
      if (lead && progress > 5) tags.push('through')
      if (relative(p, e.field, dir).x > e.field.length * 0.7 && width > 13 && distance(point, g) < 20)
        tags.push('cross')
      keys[0] = tags.includes('cross') ? 'crossing' : d >= CONFIG.long ? 'longPassing' : 'shortPassing'
      if (offset > 135 && d < 10 && skills.backheelPass) technique = 'backheelPass'
      else if (weak && skills.outsideFootPass) technique = 'outsideFootPass'
      else if (d > CONFIG.long && skills.drivenLongPass) technique = 'drivenLongPass'
      else if (lead && skills.disguisedPass) technique = 'disguisedPass'
    }
    if (action === 'shot' && d > 21) {
      tags.push('longShot')
      keys[0] = 'longShots'
    }
    if (firstTime) {
      tags.push('oneTouch')
      keys.push('firstTouch')
    }
    if (action === 'touch' && skills.directionalFirstTouch) technique = 'directionalFirstTouch'
    if (action === 'turn' && view.stress.felt > 0.2 && skills.pressResistantTurn) technique = 'pressResistantTurn'
    if (action === 'beat' && skills.bodyFeint) technique = 'bodyFeint'
    const skill = technique ? (skills[technique] ?? 0) / 100 : 0
    const quality = mastery(p, keys)
    const controlTime = !firstTime && !p.touches && e.ball.speed > 0 ? 0.12 + (100 - a.firstTouch) / 400 : 0
    const prep = controlTime + 0.06 + (d ? offset / (250 + a.agility * 3) : 0) * (1 - 0.6 * skill) +
      (100 - a.balance) / 500 + (kick ? d / 500 : 0) + e.ball.speed * (100 - a.firstTouch) / 9000
    const speed = action === 'shot' ? 17 + a.shotPower / 7 : kick ?
      11 + Math.min(13, d / 3) + (technique === 'drivenLongPass' ? 4 * skill : 0) : pace(p) * 0.72
    const difficulty = (weak && technique !== 'outsideFootPass' ? (100 - p.profile.weakFootAbility) / 230 : 0) +
      offset / 740 + (kick ? d / 180 : 0) + p.speed / 65 + e.ball.speed / (firstTime ? 75 : 240)
    const receiver = allies.find(q => q.id === target)
    const reason = !inside(point, e.field) ? 'boundary' :
      action === 'shot' && point.x !== g.x ? 'boundary' :
      firstTime && (offset > 120 || e.ball.speed > 15 + a.firstTouch / 5) ? 'tooLate' :
      distance(e.ball, p) > 1.4 || e.ball.height > 1.6 ? 'noBall' :
      kick && (d < 0.5 || d > (action === 'shot' ? CONFIG.shot : 30 + a.shotPower * 0.55)) ? 'range' :
      action === 'pass' && (!receiver || distance(receiver, point) > 2 + (view.time + prep + d / speed) * 9) ? 'unreachable' :
      (action === 'touch' || action === 'receive') && p.touches > 0 ? 'controlled' :
      action === 'beat' && (!marker || distance(p, marker) > 8) ? 'noRival' :
      kick && offset > 150 && prep > view.stress.available && !technique ? 'tooLate' :
      !kick && d > 7 ? 'range' : undefined
    return { id: [action, target, lead, firstTime].join('/'), action, tags, point, target, d, angle, progress,
      technique, skill, quality, keys, kick, prep, speed, difficulty, reason, marker: marker?.id }
  }
  const options: ReturnType<typeof build>[] = []
  /** Объединяет совпадающие адреса одного типа с точностью до дециметра. */
  const add = (action: Action, point: Point, target?: number, lead = false) => {
    const chosen = manual && control.tag === action && (action !== 'pass' || !control.target || target === control.target)
    const end = chosen && manual ? (action === 'shot' ? { x: g.x, y: manual.y } : manual) : point
    const key = [action, target, end.x.toFixed(1), end.y.toFixed(1)].join('/')
    if (seen.has(key)) return
    seen.add(key)
    options.push(build(action, end, target, lead))
    if ((action === 'pass' || action === 'shot') && !p.touches && e.ball.speed > 0)
      options.push(build(action, end, target, lead, true))
  }
  for (const q of allies) {
    add('pass', { x: q.x, y: q.y }, q.id)
    if (q.speed > 0.8) add('pass', predict(q, Math.min(CONFIG.horizon, distance(p, q) / 16 + view.time), e.field), q.id, true)
  }
  const keeper = rivals.find(q => q.position === 'GK')
  add('shot', { x: g.x, y: g.y + ((keeper?.y ?? p.y) >= g.y ? -2.2 : 2.2) })
  add('clear', move(p, forward, Math.min(42, Math.abs(g.x - p.x))))
  for (const action of ['hold','shield','wait','receive'] as const) add(action, { x: p.x, y: p.y })
  const inward = p.y > g.y ? -dir : dir
  add('touch', move(p, p.gaze, 1.2))
  add('carry', move(p, forward, 5))
  add('turn', move(p, p.body + 155, 1.6))
  add('dribble', move(p, forward + inward * 35, 4))
  add('beat', move(p, forward - inward * 25, 4))
  add('redirect', move(p, forward + inward * 80, 3))
  add('escape', view.stress.exits[0] ?? move(p, forward + 180, 2))
  return options
}
export type Candidate = ReturnType<typeof generate>[number]
