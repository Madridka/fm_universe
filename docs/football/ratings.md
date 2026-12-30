# Позиционные рейтинги

[Расчёт](../../src/football/domain/ratings/index.ts) · [Конфигурация](../../src/football/domain/ratings/positionWeights.ts) · [Сценарии](../../tests/football/ratings.test.ts) · [Таблица этапа](../../STAGE-5.1.md)

У игрока нет обязательного сохранённого поля OVR. Рейтинг формируется при запросе из текущих способностей и позиции. Для каждой позиции формула одна.

```text
OVR = Σ(значение × вес) / Σ(вес)
Вклад способности в пунктах OVR = значение × вес / Σ(вес)
```

Все веса конечны и неотрицательны, сумма положительна. У стартовых конфигураций сумма равна 100, алгоритм использует фактическую сумму. Нулевой вес исключает строку из детализации. Округление происходит в интерфейсе. Репутация, личность, склонности, знакомство с ролью, состояние, особые навыки и прогноз не входят в формулу. Исход отдельного действия определяется будущей симуляцией по профильным параметрам, а не по сводному OVR.

## Веса

- **GK** — `gkReflexes` 20, `gkHandling` 15, `gkDiving` 14, `gkPositioning` 16, `gkOneOnOnes` 10, `gkAerialReach` 9, `gkCommandOfArea` 4, `gkRushingOut` 2, `reactions` 4, `concentration` 3, `decisions` 3.
- **CB** — `defensivePositioning` 18, `marking` 16, `standingTackle` 17, `anticipation` 10, `strength` 9, `heading` 8, `jumping` 6, `concentration` 6, `reactions` 5, `slidingTackle` 5.
- **LB и RB** — `standingTackle` 15, `defensivePositioning` 14, `marking` 10, `slidingTackle` 8, `anticipation` 6, `sprintSpeed` 10, `acceleration` 8, `stamina` 10, `crossing` 8, `shortPassing` 6, `agility` 5.
- **LWB и RWB** — `crossing` 15, `stamina` 14, `sprintSpeed` 12, `acceleration` 9, `repeatedSprints` 8, `dribbling` 9, `shortPassing` 7, `offTheBall` 6, `standingTackle` 9, `defensivePositioning` 7, `marking` 4.
- **DM** — `defensivePositioning` 16, `standingTackle` 15, `anticipation` 12, `marking` 10, `tacticalAwareness` 10, `shortPassing` 9, `decisions` 7, `strength` 6, `concentration` 6, `stamina` 5, `longPassing` 4.
- **CM** — `shortPassing` 16, `longPassing` 12, `firstTouch` 10, `ballControl` 9, `vision` 11, `decisions` 12, `scanning` 9, `tacticalAwareness` 8, `composure` 7, `stamina` 6.
- **AM** — `vision` 15, `creativity` 14, `shortPassing` 10, `firstTouch` 10, `ballControl` 10, `dribbling` 9, `decisions` 8, `offTheBall` 7, `decisionSpeed` 6, `finishing` 6, `composure` 5.
- **LM и RM** — `crossing` 16, `shortPassing` 12, `dribbling` 11, `ballControl` 8, `firstTouch` 7, `stamina` 10, `sprintSpeed` 9, `acceleration` 8, `offTheBall` 7, `vision` 6, `defensivePositioning` 6.
- **LW и RW** — `dribbling` 18, `acceleration` 13, `sprintSpeed` 11, `ballControl` 11, `firstTouch` 9, `crossing` 10, `agility` 8, `offTheBall` 8, `finishing` 7, `decisions` 5.
- **SS** — `firstTouch` 12, `ballControl` 10, `finishing` 15, `offTheBall` 14, `vision` 9, `shortPassing` 9, `dribbling` 8, `anticipation` 7, `composure` 7, `acceleration` 5, `longShots` 4.
- **ST** — `finishing` 24, `offTheBall` 16, `anticipation` 11, `reactions` 9, `composure` 10, `firstTouch` 9, `acceleration` 7, `shotPower` 6, `heading` 8.

Для общего обозначения DF используется CB, MF — CM, FW и CF — ST. Если основная позиция отсутствует, берётся первая позиция среза. При полном отсутствии сведений рабочая позиция редактора — CM. Номер на футболке не участвует. Парные фланги разделяют конфигурации, пока нет обоснованного влияния рабочей ноги.

## Применение и изменение

```ts
import {
  calculateAllPositionRatings,
  calculatePositionRating,
  calculatePrimaryRating,
  getBestPositions,
  getRatingBreakdown,
} from '@/football'

const player = world.players[0]
const primary = calculatePrimaryRating(player)
const centreBack = calculatePositionRating(player.attributeProfile, 'CB')
const all = calculateAllPositionRatings(player.attributeProfile)
const bestThree = getBestPositions(player.attributeProfile)
const { entries, totalWeight, rating } = getRatingBreakdown(player.attributeProfile, 'CB')
```

У Модрича `standingTackle` даёт 76 × 17 / 100 = 12,92 пункта CB. Повышение отбора до 86 добавляет 1,70 пункта. На ST вес равен нулю. Склонность `tackleIntensity` описывает выбор жёсткости и в обе формулы не входит.

Чтобы изменить приоритеты, отредактируйте `WEIGHTS`. Меняйте общую формулу в `weightedRating` вместе с детализацией и калибровкой генератора. Сопоставьте направление изменений с тестовыми профилями и обновите таблицу отчёта. Контракт `ContextualRatingProviders` обозначает будущие оценки роли, совместимости с тактикой и эффективности в матче. На экране этих чисел пока нет.
