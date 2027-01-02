import { xy } from '@/football/simulation/geometry'

import type { Episode, Participant, SimulationEvent } from '@/football/simulation/model'

/** Записывает факт от лица его участника. Для раннего обзора время отсчитывается до получения мяча. */
export const recorder =
  (e: Episode, actor: Participant) =>
  (
    type: SimulationEvent['type'],
    other?: number,
    detail?: string | number,
    result?: SimulationEvent['result'],
    time = e.time,
  ) => {
    e.events.push({
      id: e.events.length + 1,
      time,
      cycle: e.cycle,
      actor: actor.id,
      team: actor.team,
      type,
      other,
      detail,
      result,
      point: xy(e.ball),
      action: actor.action,
    })
  }

/** Инициализирует два независимых счётчика контроля при первом получении. */
export const initialControl = (e: Episode, p: Participant) => {
  e.ball.team = p.team
  e.ball.phase = 'controlled'
  const emit = recorder(e, p)
  emit('BALL_CONTROL_GAINED')
  emit('TEAM_POSSESSION_GAINED')
}

/** Передача отделяет мяч от ноги без автоматической потери командой. */
export const releaseControl = (e: Episode, p: Participant, target?: number) => {
  if (e.ball.owner === p.id) recorder(e, p)('BALL_CONTROL_RELEASED', target)
  e.ball.owner = null
}

/** Регистрирует свободный мяч после контакта или остановки. Подбор находится вне горизонта цикла. */
export const looseBall = (e: Episode, p: Participant) => {
  releaseControl(e, p)
  e.ball.phase = 'loose'
  e.ball.speed = 0
  e.ball.height = 0
  recorder(e, p)('BALL_LOOSE')
}

/** Подтверждает индивидуальный контроль. Только новый соперник завершает владение команды. */
export const gainControl = (e: Episode, p: Participant, source: Participant) => {
  releaseControl(e, source, p.id)
  const emit = recorder(e, p)
  e.ball.owner = p.id
  e.ball.phase = 'controlled'
  emit('BALL_CONTROL_GAINED', source.id)
  if (p.team !== e.ball.team) {
    recorder(e, source)('TEAM_POSSESSION_LOST', p.id)
    e.ball.team = p.team
    emit('TEAM_POSSESSION_CHANGED', source.id)
    emit('TEAM_POSSESSION_GAINED', source.id)
  }
}

/** Снимает только изменяемые координаты и ориентацию для повтора. */
export const frame = (e: Episode) => ({
  time: e.time,
  ball: { ...e.ball },
  players: e.players.map(({ x, y, id, gaze, body, heading, speed }) => ({
    x,
    y,
    id,
    gaze,
    body,
    heading,
    speed,
  })),
})
export type Frame = ReturnType<typeof frame>
