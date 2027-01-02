import {
  bearing,
  distance,
  gap,
  goal,
  inside,
  move,
  nearest,
  predict,
  relative,
  turn,
  xy,
} from '@/football/simulation/geometry'
import { ACTIONS, CONFIG } from '@/football/simulation/model'
import { fatigue, pace } from '@/football/simulation/movement'
import { PHYSICS } from '@/football/simulation/physics'
import { routes } from '@/football/simulation/routes'
import {
  BASE_DIFFICULTY,
  BASIC_PROFILE,
  evaluateTechnique,
  skillKeys,
  TECHNIQUES,
} from '@/football/simulation/technique'

import type { AbilityId } from '@/football/domain/attributes'
import type { Action, Control, Episode, Participant, Point, Tag } from '@/football/simulation/model'
import type { Perception } from '@/football/simulation/perception'
import type { Technique } from '@/football/simulation/technique'

/** Реестр базовых навыков выведен из тех же весов, что и детализация исполнения. */
export const SKILLS = Object.fromEntries(
  ACTIONS.map(action => [action, skillKeys(BASIC_PROFILE[action])]),
) as Record<Action, AbilityId[]>

/** Пороговые расстояния в метрах и углы в градусах. */
const RANGE = {
  control: 1.4,
  height: 1.6,
  minKick: 0.5,
  kick: 30,
  power: 0.55,
  run: 7,
  minRun: 0.4,
  carryGap: 1.4,
  marker: 8,
  shield: 4.5,
  weakAngle: 45,
  heelAngle: 135,
  heelDistance: 10,
  lateAngle: 150,
  oneTouchAngle: 120,
  firstTouchSpeed: 15,
  longShot: 21,
  diagonal: 8,
  switchWidth: 0.45,
  crossWidth: 13,
  movement: 0.8,
  forward: 2,
  through: 5,
  receiverGap: 2,
  receiverLimit: 9,
  leadSpeed: 16,
} as const
/** Параметры подготовки в секундах, скоростей в м/с и нормализованных трудностей. */
const HANDLING = {
  contact: 0.12,
  touchScale: 400,
  setup: 0.06,
  rotation: 250,
  agility: 3,
  balanceScale: 500,
  windup: 500,
  incoming: 9000,
  shot: 17,
  powerScale: 7,
  pass: 11,
  rangeScale: 3,
  maxAdded: 13,
  driven: 4,
  runFraction: 0.72,
  weak: 230,
  body: 740,
  distance: 180,
  speed: 65,
  oneTouch: 75,
  trap: 240,
  fatigue: 0.13,
  pressure: 0.17,
  technique: 0.7,
} as const

/** Для этих действий игроку не требуется траектория перемещения. */
const stationary = (action: Action) =>
  action === 'hold' || action === 'wait' || action === 'shield' || action === 'receive'

/** Строит только наблюдаемые маршруты. Для каждого сохраняются обычная техника и доступные альтернативы. */
export const generate = (e: Episode, p: Participant, view: Perception, control: Control) => {
  const dir = e.direction[p.team]
  const g = goal(e.field, dir)
  const forward = dir > 0 ? 0 : 180
  const allies = view.contacts.filter(q => q.team === p.team)
  const rivals = view.contacts.filter(q => q.team !== p.team)
  const marker = nearest(p, rivals)
  const proximity = marker ? distance(p, marker) : Infinity
  const { abilities: a, specialSkills: skills } = p.profile
  const manual = control.mode === 'manual' ? control.point : undefined
  const seen = new Set<string>()

  /** Задаёт параметры конкретного приёма до прогноза и выбора. */
  const build = (
    action: Action,
    point: Point,
    target: number | undefined,
    lead: boolean,
    slot: number,
    firstTime: boolean,
    technique?: Technique,
  ) => {
    const tags: Tag[] = [action]
    const d = distance(p, point)
    const angle = d ? bearing(p, point) : p.body
    const rotation = turn(p.body, angle)
    const offset = Math.abs(rotation)
    const weak =
      p.foot === 'LEFT'
        ? rotation > RANGE.weakAngle
        : p.foot === 'RIGHT' && rotation < -RANGE.weakAngle
    const progress = (point.x - p.x) * dir
    const width = Math.abs(point.y - p.y)
    const kick = action === 'pass' || action === 'shot' || action === 'clear'
    if (progress > RANGE.forward) tags.push('forward')
    if (action === 'pass') {
      tags.push(d < CONFIG.short ? 'short' : d >= CONFIG.long ? 'long' : 'medium')
      if (width > RANGE.diagonal && Math.abs(progress) > 4) tags.push('diagonal')
      if (width > e.field.width * RANGE.switchWidth) tags.push('switch')
      if (progress < -RANGE.forward) tags.push('back')
      if (lead) tags.push('space')
      if (lead && progress > RANGE.through) tags.push('through')
      if (
        relative(p, e.field, dir).x > e.field.length * 0.7 &&
        width > RANGE.crossWidth &&
        distance(point, g) < 20
      )
        tags.push('cross')
    }
    if (action === 'shot' && d > RANGE.longShot) tags.push('longShot')
    if (firstTime) tags.push('oneTouch')
    const ability = evaluateTechnique(p, action, tags, technique)
    const method = technique ? TECHNIQUES[technique] : undefined
    const skill = technique ? (skills[technique] ?? 0) / 100 : 0
    const rotationCost = offset * (1 - (method?.rotationSaving ?? 0) * skill)
    const controlTime =
      !firstTime && !p.touches && e.ball.speed > 0
        ? HANDLING.contact + (100 - a.firstTouch) / HANDLING.touchScale
        : 0
    const prep =
      controlTime +
      HANDLING.setup +
      rotationCost / (HANDLING.rotation + a.agility * HANDLING.agility) +
      (100 - a.balance) / HANDLING.balanceScale +
      (kick ? d / HANDLING.windup : 0) +
      (e.ball.speed * (100 - a.firstTouch)) / HANDLING.incoming +
      (method?.delay ?? 0)
    const lofted =
      action === 'clear' ||
      (technique !== 'drivenLongPass' && (tags.includes('cross') || tags.includes('long')))
    const speed =
      action === 'shot'
        ? HANDLING.shot + a.shotPower / HANDLING.powerScale
        : !kick
          ? pace(p) * HANDLING.runFraction
          : lofted || technique === 'drivenLongPass'
            ? HANDLING.pass +
              Math.min(HANDLING.maxAdded, d / HANDLING.rangeScale) +
              (technique === 'drivenLongPass' ? HANDLING.driven * skill : 0)
            : Math.sqrt(PHYSICS.rollingArrivalSpeed ** 2 + 2 * PHYSICS.rollDeceleration * d)
    const adjustments = {
      base: BASE_DIFFICULTY[ability.profile],
      foot: weak
        ? ((100 - p.profile.weakFootAbility) / HANDLING.weak) *
          (technique === 'outsideFootPass' || technique === 'backheelPass' ? 1 - skill : 1)
        : 0,
      body: rotationCost / HANDLING.body,
      distance: kick ? d / HANDLING.distance : 0,
      speed:
        p.speed / HANDLING.speed + e.ball.speed / (firstTime ? HANDLING.oneTouch : HANDLING.trap),
      fatigue: fatigue(p) * HANDLING.fatigue,
      pressure: view.stress.felt * (1 - a.composure / 100) * HANDLING.pressure,
      technique: (method?.difficulty ?? 0) * (1 - HANDLING.technique * skill),
    }
    const difficulty = Object.values(adjustments).reduce((sum, value) => sum + value, 0)
    const receiver = allies.find(q => q.id === target)
    /** Проверяет последовательно геометрию, физическую доступность и игровой смысл варианта. */
    const unavailable = () => {
      if (!inside(point, e.field) || (action === 'shot' && point.x !== g.x)) return 'boundary'
      if (
        firstTime &&
        (rotationCost > RANGE.oneTouchAngle ||
          e.ball.speed > RANGE.firstTouchSpeed + a.firstTouch / 5)
      )
        return 'tooLate'
      if (!canReachBall(e, p)) return 'noBall'
      const limit = action === 'shot' ? CONFIG.shot : RANGE.kick + a.shotPower * RANGE.power
      if (kick && (d < RANGE.minKick || d > limit)) return 'range'
      if (!kick && (d > RANGE.run || (!stationary(action) && d < RANGE.minRun))) return 'range'
      const reach = RANGE.receiverGap + (view.time + prep + d / speed) * RANGE.receiverLimit
      if (action === 'pass' && (!receiver || distance(receiver, point) > reach))
        return 'unreachable'
      if ((action === 'touch' || action === 'receive') && p.touches > 0) return 'controlled'
      if (action === 'beat' && proximity > RANGE.marker) return 'noRival'
      if (action === 'carry' && rivals.some(q => gap(q, p, point) < RANGE.carryGap))
        return 'noSpace'
      if ((action === 'dribble' || action === 'escape') && !view.stress.count) return 'noPressure'
      if (action === 'shield' && proximity > RANGE.shield) return 'noThreat'
      if (action === 'wait' && !allies.some(q => q.speed > RANGE.movement)) return 'noOpening'
      if (kick && rotationCost > RANGE.lateAngle && prep > view.stress.available) return 'tooLate'
    }
    const reason = unavailable()
    const id = [action, target, lead, firstTime, slot, technique].join('/')
    return {
      id,
      action,
      tags,
      point,
      target,
      d,
      angle,
      progress,
      ...ability,
      weak,
      technique,
      skill,
      kick,
      prep,
      speed,
      lofted,
      adjustments,
      difficulty,
      reason,
      marker: marker?.id,
    }
  }
  const options: ReturnType<typeof build>[] = []
  /** Объединяет совпадающие адреса одного типа с точностью до дециметра. */
  const add = (action: Action, point: Point, target?: number, lead = false, slot = 0) => {
    const chosen =
      !stationary(action) &&
      (control.tag === action ||
        (action === 'pass' &&
          (control.target === target || (control.tag && !ACTIONS.some(id => id === control.tag)))))
    const aimed = manual && chosen && (!control.target || target === control.target)
    const end = aimed && manual ? (action === 'shot' ? { x: g.x, y: manual.y } : xy(manual)) : point
    const key = [action, target, end.x.toFixed(1), end.y.toFixed(1)].join('/')
    if (seen.has(key)) return
    seen.add(key)
    const firstTouch = (action === 'pass' || action === 'shot') && !p.touches && e.ball.speed > 0
    for (const quick of firstTouch ? [false, true] : [false]) {
      const normal = build(action, end, target, lead, slot, quick)
      options.push(normal)
      const rotation = Math.abs(turn(p.body, normal.angle))
      /** Сохраняет отдельный вариант, если навык освоен и уместен для маршрута. */
      const special = (id: Technique, condition: boolean) => {
        if (condition && skills[id]) options.push(build(action, end, target, lead, slot, quick, id))
      }
      if (action === 'pass') {
        special('backheelPass', rotation > RANGE.heelAngle && normal.d < RANGE.heelDistance)
        special('outsideFootPass', normal.weak && rotation <= RANGE.heelAngle)
        special('drivenLongPass', normal.tags.includes('long') && !normal.tags.includes('cross'))
        special('disguisedPass', lead && view.stress.count > 0 && rotation < RANGE.oneTouchAngle)
      } else if (action === 'touch') special('directionalFirstTouch', e.ball.speed > 0)
      else if (action === 'turn') special('pressResistantTurn', view.stress.felt > 0.2)
      else if (action === 'beat') special('bodyFeint', proximity < RANGE.shield)
    }
  }
  for (const q of allies) {
    const aimedLead =
      !!manual &&
      (control.tag === 'through' || control.tag === 'space') &&
      (!control.target || control.target === q.id)
    add('pass', xy(q), q.id, aimedLead)
    if (q.speed > RANGE.movement)
      add(
        'pass',
        predict(q, Math.min(CONFIG.horizon, distance(p, q) / RANGE.leadSpeed + view.time), e.field),
        q.id,
        true,
      )
  }
  const keeper = rivals.find(q => q.position === 'GK')
  add('shot', { x: g.x, y: g.y + ((keeper?.y ?? p.y) >= g.y ? -2.2 : 2.2) })
  add('clear', move(p, forward, Math.min(42, Math.abs(g.x - p.x))))
  for (const action of ['hold', 'shield', 'wait', 'receive'] as const) add(action, xy(p))
  for (const route of routes(e, p, allies, rivals, marker, view.stress.exits))
    add(route.action, route.point, undefined, false, route.slot)
  return options
}
export type Candidate = ReturnType<typeof generate>[number]

/** Проверяет горизонтальную досягаемость и высоту мяча в метрах до построения плана. */
export const canReachBall = (e: Episode, p: Participant) =>
  distance(e.ball, p) <= RANGE.control && e.ball.height <= RANGE.height
