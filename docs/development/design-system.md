# Внутренние экраны FM Universe

Ориентир для desktop — профиль Mbappé в `references/player-profile`. Lunin задаёт вариант вратаря, Casemiro — вид с моделью. Изображения служат только для сопоставления композиции.

[FootballLayout](../../src/components/layout/FootballLayout.vue) размещает сверху навигацию, поиск, сезон и точку базы. В режиме workspace слоты left, основной и right располагаются в сетке. Можно возвращать несколько элементов из основного слота. Для модальных окон предусмотрен dialogs. Смена даты использует общий database store. Обычные разделы занимают прокручиваемую область fm-page.

[Токены и композиция](../../src/views/football/interface.css) ограничены классом fm-shell. Утилиты Tailwind v4 с префиксом tw получают цвета через [тему](../../src/assets/styles/main.css).

| Назначение | Переменные |
| --- | --- |
| Фон и поверхности | --fm-bg, --fm-side, --surface, --fm-raised |
| Линии и фокус | --line, --fm-divider, --fm-focus, --fm-cyan |
| Текст | --fm-text, --muted, --fm-muted, --fm-ink |
| Выбор и наведение | --accent, --fm-selected, --fm-hover |
| Статусы | --fm-success, --fm-warning, --fm-danger, --fm-orange |
| Сравнение | --series-0 … --series-3 |

Основной шрифт Segoe UI с табличными цифрами. Текст 13–16 px до пользовательского масштаба, заголовки групп 16–18 px, имя до 42 px, диапазон до 46 px. При ширине до 1480 или высоте до 820 px уменьшаются отступы. Список, профиль и аналитика прокручиваются отдельно.

[ScoreValue](../../src/components/football/profile/ScoreValue.vue) получает только AttributePresentation. Изменения границ вносятся в [attributeColor](../../src/components/football/attributes/indicator.ts) и граничные примеры в playerProfile.test.ts. Начала полос — 1, 40, 55, 70, 80, 90 и 95. Для интервала берётся середина, для обратной шкалы цвет читается в противоположном направлении. У склонностей постоянная нейтральная окраска. Словесные оценки используют только код категории. Скрытая оценка не создаёт полосы.
