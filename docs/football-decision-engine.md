# Football Decision Engine · 5.1.2.1

[Ядро](../src/football/simulation/engine.ts) принимает начальный Episode и Control. Вход не меняется. Функция simulate создаёт копию, обновляет наблюдения и память, оценивает кандидатов, исполняет выбранное намерение и возвращает Report. Его state можно передать следующему вызову. sequence прекращает серию при свободном мяче и по лимитам CONFIG. Течение времени эпизода измеряется в секундах, игровая минута увеличивается на прошедшие секунды, делённые на 60.

Владелец задаётся через ball.owner. Участник имеет номер слота, команду, позицию и необязательный ID исторического среза. Профиль и временное состояние скопированы. Нет связи с жизненным циклом мира, сценой или редактором. В истории может быть несколько версий одной личности.

1. [Восприятие](player-perception.md) и [память](player-memory.md) дают неполный снимок.
2. [Оценка](action-evaluation.md) использует только этот снимок, контекст матча и [установки](tactical-instructions.md).
3. [Исполнение](action-execution.md) работает с физическими позициями. Оценка по полному составу относится к диагностике.
4. [Лаборатория](decision-laboratory.md) читает события и кадры. [Конфигурация](simulation-configuration.md) определяет единицы и воспроизводимость.

## Границы расчёта

Предварительный обзор может начаться до нулевой отметки. В момент получения строится `view`. Выбор сравнивает намерения, маршруты и способы исполнения. Пока игрок думает, защитник может отобрать мяч. Поэтому `initialDecision` содержит и предварительные предложения. Только `decided` подтверждает сделанный выбор. При значимом изменении обстановки новый снимок до завершения подготовки может изменить решение. `decisionView`, `decision` и `execution` описывают итог этой попытки. Полный прогноз доступен отдельно в `actual`.

`ball.owner` хранит контролирующий слот, `ball.team` — последнюю команду с подтверждённым контролем. Полёт, борьба и свободный мяч различаются по фазе. Подробный [протокол событий](simulation-events.md) задаёт время, участников, исходы и правила переходов.

`simulate(source, control, details, capture)` позволяет независимо отключить разбор по полному составу и запись кадров. `batch` и `batchAsync` начинают каждый повтор с исходной расстановки и используют тот же `Control`. [Эксперименты](simulation-experiments.md) хранят компактные результаты. При открытии одного эпизода сверяется новый расчёт по тому же seed. С этого момента проигрыватель работает только с готовыми кадрами.

## Характеристики, влияющие на расчёт

Идентификаторы соответствуют [справочнику](football/attributes.md). Перечень относится к вычислениям локального эпизода. Наличие поля в профиле или в редакторе само по себе не означает влияния на каждое действие.

| Область                       | Используемые поля                                                                                                                                                                                          |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Техника и защита мяча         | firstTouch, ballControl, dribbling, shortPassing, longPassing, crossing, finishing, longShots, shotPower, standingTackle, shielding, curve, weakFootAbility и рабочая нога                                 |
| Движение и контакты           | acceleration, sprintSpeed, agility, balance, strength, stamina, jumping                                                                                                                                    |
| Наблюдение, решение и реакция | vision, scanning, decisionSpeed, decisions, anticipation, offTheBall, defensivePositioning, creativity, concentration, tacticalAwareness, composure, reactions                                             |
| Вратарь                       | gkReflexes, gkDiving, gkHandling, gkPositioning, gkOneOnOnes                                                                                                                                               |
| Склонности                    | riskTaking, tempoPreference, holdBall, dribbleFrequency, oneTouchPlay, switchPlay, throughBalls, longShotFrequency, forwardRuns, cutInside, stayWide, pressingFrequency, crossFrequency, shootingFrequency |
| Личность                      | consistency, importantMatches, tacticalDiscipline, ambition, teamwork, aggression, adaptability, stressResistance, determination, selfControl, workRate                                                    |
| Состояние                     | energy, accumulatedFatigue, matchSharpness, physicalCondition, morale, confidence, nervousness, motivation, frustration, tacticalFamiliarity, roleFamiliarity, managerTrust                                |
| Способы исполнения            | outsideFootPass, disguisedPass, bodyFeint, pressResistantTurn, drivenLongPass, directionalFirstTouch, backheelPass                                                                                         |

Знакомство с конкретной позицией участвует в тактической оценке. `offTheBall` ограничивает скорость движения партнёра. `roleFamiliarity` участвует в соблюдении инструкции. Самостоятельного выбора роли и полноценного поиска открываний пока нет. Оценка OVR, ориентир профиля, имя, клуб, возраст, репутация и идентификатор среза в выборе и исполнении не используются.

Следующие поля пока не имеют самостоятельной механики.

- heading, slidingTackle, freeKicks, penalties, corners, repeatedSprints, recovery, marking, gkAerialReach, gkPunching, gkRushingOut, gkThrowing, gkKicking и gkCommandOfArea.
- coverTeammates, tackleIntensity, roaming, dropDeep, professionalism, leadership, injuryProneness, loyalty, recentForm и статус травмы.
- outsideFootShot, volley, bicycleKick, longThrow и chipShot.

## Интеграция с Match Engine

Оркестратор матча должен подать снимок в момент владения, сохранить возвращённое состояние и передать последовательность SimulationEvent потребителям статистики и комментариев. Для 2D и 3D предназначены одни и те же кадры с индексами участников. Ускоренный просмотр может пропускать кадры. Расчёт свободного мяча, стандартов, возобновления после гола и координация всех линий пока остаются за пределами цикла.
