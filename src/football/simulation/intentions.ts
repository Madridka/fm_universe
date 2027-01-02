import { distance } from '@/football/simulation/geometry'

import type { Action, Point, Tag } from '@/football/simulation/model'

/** Методы одного намерения конкурируют внутри группы, число техник не меняет её базовый вес. */
export const INTENT = {
  pass: 'pass',
  shot: 'finish',
  clear: 'clear',
  receive: 'protect',
  touch: 'protect',
  carry: 'advance',
  dribble: 'beat',
  beat: 'beat',
  redirect: 'escape',
  escape: 'escape',
  turn: 'escape',
  wait: 'protect',
  hold: 'protect',
  shield: 'protect',
} as const satisfies Record<Action, string>

interface Alternative {
  id: string
  action: Action
  point: Point
  target?: number
  technique?: string
  tags?: readonly Tag[]
  utility: number
}

/** Радиус объединения в метрах и верхняя граница добавки за второго адресата в очках полезности. */
const VARIETY = { radius: 1.2, secondReceiver: 2.5 } as const

/** Строит группы по идентичности намерения или способа исполнения без изменения входного массива. */
const groups = <T>(rows: T[], key: (row: T) => string) => {
  const values = new Map<string, T[]>()
  for (const row of rows) {
    const id = key(row)
    const group = values.get(id)
    if (group) group.push(row)
    else values.set(id, [row])
  }
  return [...values.values()]
}

/** Вычитает лучший результат для численной устойчивости Softmax. */
const probabilities = (scores: number[], temperature: number) => {
  const best = Math.max(...scores)
  const weights = scores.map(value => Math.exp((value - best) / temperature))
  const total = weights.reduce((sum, w) => sum + w, 0)
  return weights.map(w => w / total)
}

/** Нормирует сначала намерения, затем маршруты и способы. Копии делят вероятность одного способа. */
export const rankIntentions = <T extends Alternative>(options: T[], temperature: number) => {
  const rows = options.map(option => ({
    ...option,
    intent: INTENT[option.action],
    intentProbability: 0,
    variantProbability: 0,
    probability: 0,
  }))
  const intents = groups(rows, row => row.intent).map(members => {
    members.sort((a, b) => b.utility - a.utility)
    const routes: (typeof rows)[] = []
    for (const row of members) {
      const match = routes.find(route => distance(route[0].point, row.point) < VARIETY.radius)
      if (match) match.push(row)
      else routes.push([row])
    }
    const best = members[0]
    const alternative =
      best.intent === 'pass'
        ? routes.find(route => route[0].target !== best.target)?.[0]
        : undefined
    const bonus = alternative
      ? VARIETY.secondReceiver * Math.exp((alternative.utility - best.utility) / temperature)
      : 0
    return { routes, utility: best.utility + bonus }
  })
  const intentWeights = probabilities(
    intents.map(group => group.utility),
    temperature,
  )
  for (const [i, { routes }] of intents.entries()) {
    const routeWeights = probabilities(
      routes.map(route => route[0].utility),
      temperature,
    )
    for (const [j, route] of routes.entries()) {
      const methods = groups(route, row =>
        [row.action, row.target, row.technique, row.tags?.includes('oneTouch')].join('/'),
      )
      const methodWeights = probabilities(
        methods.map(method => method[0].utility),
        temperature,
      )
      for (const [k, method] of methods.entries()) {
        const shares = probabilities(
          method.map(row => row.utility),
          temperature,
        )
        for (const [n, row] of method.entries()) {
          row.intentProbability = intentWeights[i]
          row.variantProbability = routeWeights[j] * methodWeights[k] * shares[n]
          row.probability = row.intentProbability * row.variantProbability
        }
      }
    }
  }
  return rows
}
