# Позиционный рейтинг · модель 2

[Расчёт](../../src/football/domain/ratings/index.ts) · [Конфигурация](../../src/football/domain/ratings/positionWeights.ts) · [Сценарии](../../tests/football/ratings.test.ts) · [Таблицы](../../STAGE-5.1.0.1.md)

## Как получить оценку

1. **Ability Rating** показывает соответствие умений конкретной позиции. У полевого игрока на ключевые способности приходится 55%, на поддерживающие 30%, на вспомогательные 15%. У вратаря доли составляют 60%, 30% и 10%.
2. **Positional Rating** учитывает [опыт](position-familiarity.md). При знакомстве 95–100 обе оценки совпадают.
3. **Primary Rating** равен позиционной оценке для основной позиции в профиле. Другая позиция может дать более высокий результат.
4. **Performance Range** описывает [вариативность](performance-range.md) вокруг этой оценки. Состояние может сдвинуть границы текущего диапазона.
5. [Reference Rating](rating-calibration.md) сравнивается с готовым результатом. Оценку скаута формирует отдельная функция представления. Потенциал относится к будущему развитию.

Для группы g с долей S и весами w используются только указанные способности. Все доли заданы в процентах. Для каждого умения i используется ровно одна группа.

```text
score(g)     = Σ(valueᵢ × wᵢ) / Σ(wᵢ)                 внутри группы
weightᵢ      = S(g) × wᵢ / Σ(wᵢ)                      внутри группы
contribution = valueᵢ × weightᵢ / Σ(weight)             по позиции
ability      = Σ(score(g) × S(g)) / Σ(S) = Σ(contribution)
positional   = clamp(ability − penalty(familiarity), 1, 100)
primary      = positional(primaryPosition)
```

Доли нормализуются при загрузке конфигурации. Это сохраняет долю группы при настройке одного коэффициента. Указанные ниже числа в текущей конфигурации уже суммируются до доли группы. Повтор умения или неположительный вес недопустимы. Вклад в детализации и калибровка генератора используют одни и те же нормализованные строки. Округление происходит при выводе.

Сила отбора 76 при весе 12 даёт 9,12 пункта CB. Повышение до 86 добавляет 1,20 пункта до ограничения общей шкалы. В расчёте ST отбор отсутствует. Скорость получает два вспомогательных веса на CM, а вингеру она нужна для рывков и обыгрыша. Для ST завершение и движение без мяча вместе дают 32%. Параметры на флангах общие для левой и правой стороны, опыт раздельный.

Личность, репутация, клуб, возраст, рыночная стоимость, склонности, предпочтительная нога и прогноз в OVR не входят. Способности исполнения стандартов учитываются отдельно от позиционной оценки. Будущие оценки ролей и тактического соответствия обозначены только контрактом `ContextualRatingProviders`.

## Все конфигурации

### GK

- Ключевые — `gkReflexes` 15, `gkPositioning` 14, `gkDiving` 12, `gkHandling` 11, `gkOneOnOnes` 8.
- Поддерживающие — `gkAerialReach` 6, `gkCommandOfArea` 5, `reactions` 5, `concentration` 5, `decisions` 4, `gkRushingOut` 3, `gkPunching` 2.
- Вспомогательные — `composure` 3, `gkKicking` 2, `shortPassing` 2, `gkThrowing` 1, `longPassing` 1, `firstTouch` 1.

### CB

- Ключевые — `defensivePositioning` 14, `marking` 11, `standingTackle` 12, `anticipation` 10, `concentration` 8.
- Поддерживающие — `heading` 6, `jumping` 4, `strength` 5, `reactions` 5, `slidingTackle` 4, `decisions` 3, `tacticalAwareness` 3.
- Вспомогательные — `sprintSpeed` 4, `acceleration` 3, `shortPassing` 3, `ballControl` 2, `firstTouch` 2, `composure` 1.

### LB и RB

- Ключевые — `standingTackle` 12, `defensivePositioning` 11, `marking` 9, `sprintSpeed` 8, `stamina` 8, `acceleration` 7.
- Поддерживающие — `crossing` 6, `anticipation` 5, `slidingTackle` 5, `shortPassing` 4, `agility` 4, `reactions` 3, `decisions` 3.
- Вспомогательные — `ballControl` 3, `dribbling` 3, `firstTouch` 2, `strength` 2, `concentration` 2, `offTheBall` 2, `recovery` 1.

### LWB и RWB

- Ключевые — `crossing` 11, `stamina` 10, `sprintSpeed` 9, `acceleration` 8, `dribbling` 9, `repeatedSprints` 8.
- Поддерживающие — `offTheBall` 6, `standingTackle` 6, `shortPassing` 5, `defensivePositioning` 5, `ballControl` 4, `firstTouch` 4.
- Вспомогательные — `marking` 3, `decisions` 3, `agility` 3, `vision` 2, `anticipation` 2, `recovery` 2.

### DM

- Ключевые — `defensivePositioning` 12, `standingTackle` 11, `anticipation` 9, `tacticalAwareness` 8, `decisions` 7, `shortPassing` 8.
- Поддерживающие — `strength` 5, `stamina` 5, `ballControl` 5, `concentration` 5, `marking` 4, `firstTouch` 3, `longPassing` 3.
- Вспомогательные — `acceleration` 3, `agility` 2, `scanning` 3, `composure` 2, `vision` 2, `dribbling` 2, `reactions` 1.

### CM

- Ключевые — `shortPassing` 12, `longPassing` 8, `vision` 9, `decisions` 10, `firstTouch` 8, `ballControl` 8.
- Поддерживающие — `scanning` 4, `tacticalAwareness` 4, `composure` 3, `stamina` 5, `dribbling` 5, `anticipation` 3, `decisionSpeed` 3, `reactions` 3.
- Вспомогательные — `acceleration` 2, `sprintSpeed` 2, `balance` 1, `agility` 1, `strength` 3, `standingTackle` 2, `defensivePositioning` 2, `offTheBall` 2.

### AM

- Ключевые — `vision` 11, `creativity` 10, `shortPassing` 9, `firstTouch` 8, `ballControl` 9, `decisions` 8.
- Поддерживающие — `dribbling` 7, `offTheBall` 6, `finishing` 5, `decisionSpeed` 4, `composure` 4, `scanning` 4.
- Вспомогательные — `acceleration` 3, `agility` 3, `longShots` 2, `longPassing` 2, `anticipation` 2, `balance` 2, `stamina` 1.

### LM и RM

- Ключевые — `crossing` 11, `dribbling` 10, `shortPassing` 9, `sprintSpeed` 8, `stamina` 9, `ballControl` 8.
- Поддерживающие — `acceleration` 6, `firstTouch` 5, `offTheBall` 5, `vision` 5, `creativity` 4, `defensivePositioning` 5.
- Вспомогательные — `decisions` 3, `agility` 3, `standingTackle` 2, `finishing` 2, `repeatedSprints` 2, `balance` 2, `curve` 1.

### LW и RW

- Ключевые — `dribbling` 13, `acceleration` 11, `sprintSpeed` 9, `ballControl` 8, `offTheBall` 8, `agility` 6.
- Поддерживающие — `firstTouch` 6, `finishing` 8, `creativity` 5, `crossing` 3, `decisions` 4, `reactions` 4.
- Вспомогательные — `vision` 2, `shortPassing` 1, `composure` 4, `balance` 1, `repeatedSprints` 2, `anticipation` 5.

### SS

- Ключевые — `finishing` 11, `offTheBall` 10, `ballControl` 9, `firstTouch` 9, `vision` 8, `decisions` 8.
- Поддерживающие — `shortPassing` 6, `dribbling` 6, `anticipation` 5, `composure` 5, `reactions` 4, `creativity` 4.
- Вспомогательные — `acceleration` 3, `agility` 2, `sprintSpeed` 2, `longShots` 3, `shotPower` 2, `shielding` 2, `balance` 1.

### ST

- Ключевые — `finishing` 20, `offTheBall` 12, `reactions` 8, `composure` 8, `anticipation` 7.
- Поддерживающие — `acceleration` 5, `sprintSpeed` 5, `firstTouch` 6, `ballControl` 4, `shotPower` 6, `decisions` 4.
- Вспомогательные — `strength` 2, `heading` 4, `jumping` 2, `dribbling` 2, `balance` 1, `shortPassing` 2, `agility` 2.

## API

```ts
import {
  calculateAbilityRating,
  calculateAllPositionRatings,
  calculatePrimaryRating,
  getPositionAssessment,
  getRatingBreakdown,
} from '@/football'

const player = world.players[0]
const profile = player.attributeProfile
const primary = calculatePrimaryRating(player)
const ability = calculateAbilityRating(profile, 'CB')
const all = calculateAllPositionRatings(profile)
const cb = getPositionAssessment(profile, 'CB', player.currentState)
const { entries, positionalRating } = getRatingBreakdown(profile, 'CB')
```

Для настройки меняют исходные коэффициенты в `WEIGHTS`. Достаточно пересчитать вклад строк и сопоставить полученные оценки с [ориентирами](rating-calibration.md). Исторические результаты первоначального этапа сохранены в [отчёте 5.1](../../STAGE-5.1.md).
