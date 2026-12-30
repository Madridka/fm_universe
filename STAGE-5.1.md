# Этап 5.1 · Характеристики футболистов и рейтинги

В [служебном редакторе](docs/football/attribute-editor.md) можно выбрать историческую версию игрока, изменить её копию, увидеть вклад каждой способности в позиционную оценку, сохранить профиль и перенести его в открытый мир. Путь в приложении — **База футбольного мира → Характеристики игроков**. Прямой адрес — `#/laboratory/football-database/attributes`. Переход из строки истории в карточке базы выбирает соответствующий срез. Сцена WebGL для редактора не нужна.

## Результаты OVR

Числа рассчитаны арифметически по [значениям тестовых профилей](src/football/domain/generation/fixtures.ts) и [весам](src/football/domain/ratings/positionWeights.ts) из исходников. Это статический расчёт. В таблице сохранено два десятичных знака, в компактном списке редактора используются целые числа. Все четыре профиля имеют источник `TEST_FIXTURE`.

| Футболист | GK | CB | LB | RB | DM | CM | AM | LW | RW | ST |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Luka Modrić | 18,43 | 77,04 | 82,59 | 82,59 | 86,28 | 96,08 | 94,40 | 88,20 | 88,20 | 85,23 |
| Toni Kroos | 18,42 | 77,02 | 77,19 | 77,19 | 86,01 | 96,87 | 93,01 | 81,13 | 81,13 | 84,69 |
| Casemiro | 18,22 | 94,35 | 86,55 | 86,55 | 93,77 | 85,20 | 78,15 | 72,20 | 72,20 | 81,92 |
| Andriy Lunin (тестовый вратарь) | 88,41 | 52,80 | 51,32 | 51,32 | 57,28 | 60,24 | 51,09 | 47,36 | 47,36 | 40,54 |

Например, сумма произведений у Модрича на CM равна 9608 при сумме весов 100. У Каземиро на CB это 9435, на DM — 9377. У тестового вратаря на GK — 8841. Ни один из этих итогов не хранится в профиле. Рейтинги относятся к игровым оценкам FM Universe.

### Что требует балансировки

- У Каземиро CB опережает DM на 0,58. Отбор, опека, выбор позиции и игра головой получают большой вес в центре обороны. После округления обе оценки равны 94. До введения позиционного опыта формула отражает только способности.
- У Модрича и Крооса ST достигает 85,23 и 84,69. Предвидение, хладнокровие, реакция и первое касание компенсируют сравнительно слабую игру головой и завершение. На более широкой выборке стоит оценить соотношение весов этих групп.
- Пары LB/RB, LWB/RWB, LM/RM и LW/RW имеют одинаковые веса. Влияние рабочей ноги и знакомства с флангом в эту версию не входит. Тестовые CM выше 96 отражают исходные авторские оценки. Данных для калибровки распределения по лигам пока нет.

## Модель и данные

[Справочник](docs/football/attributes.md) задаёт ID, порядок, диапазон, исходное значение, видимость, применимость, интерпретацию, будущие системы и ключи ru/en. Зарегистрированы 17 технических, 9 физических, 13 ментальных и 11 вратарских способностей, 18 склонностей и 15 свойств личности. Всего 83 показателя. Отдельный справочник содержит [12 способов исполнения](docs/football/special-skills.md). Числа сохраняют дробную часть. Базовая шкала 1–100, для состояний и уверенности прогноза разрешён ноль.

`PlayerIdentity` хранит биографию. У `PlayerSnapshot` есть полная версия профиля или предварительные оценки. В отсутствие обоих источников профиль формируется при запросе. Реестр замораживает вложенные данные истории. Для каждого `WorldPlayer` создаются собственные `attributeProfile` и `currentState`. Характеристики, предпочтения, личность, навыки, владение слабой ногой и прогноз развития входят в профиль. Текущая энергия и психологическое состояние относятся к экземпляру. Сыгранность хранится разреженно по парам ID экземпляров, включая два периода одного футболиста. Переход сезона не загружает будущие данные.

Редакция базы `2026.12.30.1` расширяет точечную выборку до 13 игроков и 18 регистраций на 8 датах. В пакет финала 26 мая 2018 года добавлены Luka Modrić, Toni Kroos и Casemiro. Номера соответствуют [протоколу УЕФА](https://www.uefa.com/newsfiles/UCL/2018/2021711_LU.pdf), биографические источники указаны в [реестре](docs/football/historical-data.md). Значения технических, физических, ментальных показателей, предпочтений и навыков трёх полузащитников перенесены из задания. Для вратарского примера взят имеющийся срез Andriy Lunin от 25 октября 2026 года. Его оценки заданы для демонстрации. В четырёх профилях неизвестные черты личности и владение слабой ногой равны 50. Уверенность прогноза равна нулю. У трёх полевых игроков вратарские способности равны 10.

## Формула и генератор

[Расчёт OVR](docs/football/ratings.md) использует сумму произведений значений и весов, делённую на сумму весов. Все коэффициенты приведены в этом документе по каждой из 15 позиций. Для CB наибольшие веса имеют позиция в обороне 18, отбор 17 и опека 16. Для CM ведущий вес у короткого паса 16, для ST у завершения 24, для GK у рефлексов 20. Номер игрока, репутация, энергия, мораль, навыки, личность и склонности не влияют на базовый OVR. Обобщённые позиции DF, MF, FW и CF сопоставляются с CB, CM, ST и ST соответственно.

[18 архетипов](docs/football/player-generation.md) задают сильные, обычные и слабые качества, диапазоны, предпочтения и возможные навыки. Версия 1 генератора использует существующий алгоритм Mulberry32, выделенный в общую утилиту. Учитываются ID, seed, возраст на дату среза, рост, вес, позиция и целевой рейтинг. При отсутствии индивидуальной оценки исходная цель 65–75 детерминированно зависит от ID среза. Это условный уровень для демонстрации. Психология реальных игроков без оценки остаётся нейтральной.

Генератор фиксирует `overrides` и корректирует только незакреплённые способности с положительным весом. Число шагов ограничено их количеством. При недостижимой цели возвращаются фактический рейтинг и предупреждение. Сохраняются значения, источники, версия генератора, шаблон, seed, цель и первоначальные ограничения.

## Работа с редактором

1. В сезоне 2017/18 выберите дату 26 мая и Модрича. Включите точные значения и доступ разработчика. В разделе техники измените отбор с 76 до 86 через числовое поле или ползунок.
2. Выберите CB. Вклад отбора вырастет с 12,92 до 14,62, общий CB — с 77,04 до 78,74. На ST останется 85,23. Изменение частоты дальних ударов сохраняет оба OVR.
3. Установите флажок у нужной характеристики перед генерацией. Поля шаблона, seed и цели находятся слева. Сброс доступен для одного показателя, категории и всей копии. «Применить» фиксирует точку отмены в сеансе. «Сохранить профиль» записывает копию для этого среза в браузере.
4. Экспорт JSON переносит профиль и текущее состояние. Импорт полностью валидирует входной документ до подмены черновика. В открытом мире профиль меняется только явной командой. Перенос состояния включается отдельно.
5. В режимах диапазонов и словесных оценок числа профиля остаются прежними. Без доступа разработчика скрыты приватные поля. Переключение ru/en обновляет подписи, описания и сообщения. Хранилище Pinia удерживает активный сеанс через `shallowRef` и запоминает изменённые черновики по срезам.

## Расширение и совместимость

- [Добавление футболиста](docs/football/adding-players.md) начинается с поиска существующей идентичности. Новую запись связывают с клубом через исторический пакет. Для готовых данных используется `attributeProfile`, для неполных — `attributeEstimates.values`. Подтверждённые измерения отделены от проектных оценок.
- [Добавление навыка](docs/football/special-skills.md) требует записи в `TECHNIQUES`, связанных базовых умений, контекста, названия и описания на обоих языках. В редакторе навык можно добавить, удалить или изменить его уровень.
- [Сохранения](docs/football/game-world.md) версии 1 дополняются в памяти. Для редакции 2026.12.29.1 сохранён прежний состав финала 2018 года. Формат 2 хранит полный профиль, состояние и связи. Новые версии шаблонов не подменяют данные при чтении. Схема IndexedDB 2 добавляет `playerProfiles` без пересоздания старых таблиц.
- [Правила будущей симуляции](docs/football/architecture.md) закреплены также в AGENTS.md. Позиционный OVR не определяет исход футбольного действия. 3D, 2D, текст и ускоренный режим должны воспроизводить результаты одного движка без повторного случайного выбора.

## Статическая приёмка и ограничения

Прослежены связи импортов и типов, порядок инициализации, исходные значения, веса, границы шкал, форматы JSON, переходы между срезами, работа с черновиками, сохранение и миграция. По исходным числам рассчитана матрица OVR. В соответствии с правилами рабочего каталога приёмка ограничена статическим анализом. Результаты выполнения Bun, TypeScript, ESLint, Prettier, валидаторов базы и словарей, production-сборки и браузерные замеры в отчёте не заявляются.

Подготовлены сценарии для [справочника, видимости и JSON](tests/football/attributes.test.ts), [весов и рейтингов](tests/football/ratings.test.ts), [генератора и исторических профилей](tests/football/generation.test.ts), [редактора](tests/football/attributeEditor.test.ts), [неизменяемости базы](tests/football/database.test.ts), [изолированных миров](tests/football/world.test.ts) и [совместимости сохранений](tests/football/persistence.test.ts).

Адаптивная сетка рассчитана на настольные окна, фактические размеры и работа IndexedDB в браузере требуют отдельного наблюдения. Доступ разработчика служит демонстрационным переключателем видимости. Ролевые и тактические оценки, эффективность в матче, механика усталости, навыков, травм, сыгранности, полноценного скаутинга и развития остаются за рамками 5.1. Работа над 5.1.1 и 5.2 не начиналась. Отдельного файла Roadmap в рабочем дереве не обнаружено. Границы взяты из задания и существующих отчётов.

## Созданные файлы (37)

```text
STAGE-5.1.md
docs/football/attribute-editor.md
docs/football/attributes.md
docs/football/player-generation.md
docs/football/player-personality.md
docs/football/player-state.md
docs/football/ratings.md
docs/football/special-skills.md
src/components/football/attributes/AttributeFields.vue
src/components/football/attributes/AttributeValue.vue
src/components/football/attributes/GenerationPanel.vue
src/components/football/attributes/PlayerPicker.vue
src/components/football/attributes/PositionRatings.vue
src/components/football/attributes/ProfileActions.vue
src/components/football/attributes/indicator.ts
src/football/domain/attributes/index.ts
src/football/domain/attributes/profile.ts
src/football/domain/attributes/registry.ts
src/football/domain/attributes/validation.ts
src/football/domain/generation/archetypes.ts
src/football/domain/generation/fixtures.ts
src/football/domain/generation/index.ts
src/football/domain/ratings/index.ts
src/football/domain/ratings/positionWeights.ts
src/football/domain/scouting.ts
src/football/infrastructure/playerProfiles.ts
src/locales/en/attributeEditor.json
src/locales/en/attributes.json
src/locales/ru/attributeEditor.json
src/locales/ru/attributes.json
src/stores/football/playerAttributes.ts
src/utils/random.ts
src/views/football/PlayerAttributesView.vue
tests/football/attributeEditor.test.ts
tests/football/attributes.test.ts
tests/football/generation.test.ts
tests/football/ratings.test.ts
```

## Изменённые файлы (38)

```text
AGENTS.md
README.md
docs/development/localization.md
docs/development/stores.md
docs/football/adding-players.md
docs/football/architecture.md
docs/football/game-world.md
docs/football/historical-data.md
scripts/validate-i18n.ts
src/components/football/PlayerTable.vue
src/config/menuItems.ts
src/data/football/catalog.ts
src/data/football/historical/2017-18.ts
src/data/football/historical/2026-27.ts
src/data/football/historical/cuts.ts
src/data/football/index.ts
src/data/football/players.ts
src/football/database/validation.ts
src/football/domain/history.ts
src/football/domain/world.ts
src/football/index.ts
src/football/infrastructure/persistence/format.ts
src/football/infrastructure/persistence/indexedDb.ts
src/football/integration/playerVisuals.ts
src/football/world/creation.ts
src/football/world/services.ts
src/game/player/appearance.ts
src/i18n/index.ts
src/locales/en/errors.json
src/locales/en/validation.json
src/locales/ru/errors.json
src/locales/ru/validation.json
src/router/index.ts
src/stores/football/gameWorld.ts
src/views/football/FootballDatabaseView.vue
tests/football/database.test.ts
tests/football/persistence.test.ts
tests/football/world.test.ts
```

Версии зависимостей и `bun.lock` сохранены.
