# FM Universe · Этап 4.0

В браузере открывается меню «Панорама». В правом верхнем углу доступны редактор и настройки. Лаборатория открывается по значку колбы в разработке, по прямому адресу или после включения инструментов разработчика. Режимы игры показывают будущие возможности и статус «В разработке». Игровые сохранения, симуляция и футбольная база в этот этап не входят.

## Снимки production-сборки

| Главное меню                                 | Другие разделы                                                                                   |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| [Ретро](screenshots/menu-40/retro.jpg)       | [Оформление главного меню](screenshots/menu-40/settings.jpg)                                     |
| [Панорама](screenshots/menu-40/panorama.jpg) | [Быстрый матч](screenshots/menu-40/quick-match.jpg)                                              |
| [Доска](screenshots/menu-40/tactics.jpg)     | [Редактор](screenshots/menu-40/editor.jpg)                                                       |
|                                              | [Лаборатория](screenshots/menu-40/laboratory.jpg) и [две команды](screenshots/menu-40/teams.jpg) |

Для сравнения с референсами на снимках выбраны «А что, если?», «Эволюции» и «Карьера». При первом запуске выбран «Быстрый матч».

## Навигация

[Роутер](src/router/index.ts) использует Vue Router и `createWebHashHistory(import.meta.env.BASE_URL)`. Все страницы загружаются по требованию. Знак `#` позволяет открыть ссылку или обновить страницу без настроек переадресации на статическом сервере. Для публикации под `/fm-universe/` выполните `bun run build --base /fm-universe/`. Пример адреса — `/fm-universe/#/settings`.

| Путь в Vue Router  | Имя           | Компонент                         |
| ------------------ | ------------- | --------------------------------- |
| `/`                | `menu`        | `MainMenuView`                    |
| `/quick-match`     | `quick-match` | `ModeView`                        |
| `/career`          | `career`      | `ModeView`                        |
| `/what-if`         | `what-if`     | `ModeView`                        |
| `/evolutions`      | `evolutions`  | `ModeView`                        |
| `/editor`          | `editor`      | `SceneView` с открытым редактором |
| `/settings`        | `settings`    | `SettingsView`                    |
| `/laboratory`      | `laboratory`  | `SceneView` с Performance Monitor |
| `/:pathMatch(.*)*` | `unknown`     | Переход на `menu`                 |

`App.vue` управляет переходами Vue Transition, масштабом, режимом уменьшения движения и справкой вне 3D. Внутренние страницы используют общий тёмный стиль. [Список режимов](src/config/menuItems.ts) определяет их порядок, описание, доступность и маршрут. `menuItems()` предусматривает отдельный пункт «Продолжить» для будущего игрового сохранения. Библиотека формы на список режимов не влияет.

### Управление

| Команда                        | Действие                                                                                      |
| ------------------------------ | --------------------------------------------------------------------------------------------- |
| `←` / `→` в «Панораме»         | Предыдущий / следующий режим                                                                  |
| `↑` / `↓` в «Ретро» и «Доске»  | Предыдущий / следующий режим                                                                  |
| `Enter`                        | Открыть выбранный режим или активировать элемент в фокусе                                     |
| `Tab` / `Shift + Tab`          | Перейти между ссылками и кнопками                                                             |
| `Esc`                          | Закрыть диалог или демонстрацию, затем вернуться назад. При прямом входе возврат ведёт в меню |
| `H`                            | Открыть или закрыть контекстную справку                                                       |
| `←` / `→` на вкладках настроек | Выбрать соседнюю вкладку                                                                      |

Обе пары стрелок поддерживаются во всех темах. Выбор проходит по кругу, пропуская недоступные режимы. Движение мыши синхронизирует выбор, неподвижный курсор его не сбрасывает. При вводе текста действия меню не выполняются. Команды 3D регистрируются только на время работы сцены. Описания клавиш и жестов читаются из тех же определений, что используются [реестром](src/game/core/Shortcuts.ts) и справкой. В настройках они сгруппированы по девяти категориям.

## Оформление

[MainMenu.vue](src/components/menu/MainMenu.vue) отображает действующие ссылки, подсказку и переключатель полноэкранного режима. Логотип и иконки сделаны в SVG. [Стили](src/components/menu/themes.css) задают композицию и акценты. Плавность переходов учитывает системный `prefers-reduced-motion` и настройку приложения.

| Тема     | Фон                                                  | Оформление и адаптация                                                                                                                                                           |
| -------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ретро    | [1672×941](src/assets/menu/retro/background.webp)    | Кремовый курсив слева, стрелка и подчёркивание по ширине текста. На широких экранах точка кадрирования смещается, сохраняя лицо тренера.                                         |
| Панорама | [1672×941](src/assets/menu/panorama/background.webp) | Нижнее меню с разделителями, золотой точкой и линией. Локальный градиент повышает контраст на фоне стадиона.                                                                     |
| Доска    | [1372×941](src/assets/menu/tactics/background.webp)  | Панель HTML/CSS шириной 240–340 px на больших экранах. Размер доски ограничен пропорциями поля. За краями видна [дополнительная текстура](src/assets/menu/tactics/texture.webp). |

Оригинальные PNG из `references/menu/` оставлены без изменений. Встроенный инструмент `imagegen` восстановил области под текстом, иконками, разделителями и выделением. В Chromium исправленные участки совмещены с оригиналами с плавным переходом в 12 px. У «Доски» удалены 300 px левой панели. Фоны сохранены в WebP с качеством 92%, миниатюры 512×288 получены из исходных референсов с качеством 84%. Дополнительная текстура доски 1280×720 подготовлена отдельно. Запросы приведены в конце отчёта.

Меню загружает полноразмерный фон выбранной темы. При недоступности изображения сохраняются цвета и контраст интерфейса. Для выбора оформления загружаются только отдельные миниатюры. Нажатие на глаз открывает выбранный вид в диалоге без изменения сохранённой темы. В этом режиме команды меню отключены.

### Как добавить тему

1. Создайте `src/assets/menu/<id>/background.webp` без встроенных элементов управления и миниатюру `preview.webp` с пропорциями 16∶9.
2. Добавьте идентификатор в тип `MainMenuTheme` и запись с названием, описанием и направлением в [menuThemes.ts](src/config/menuThemes.ts). Список настроек и проверка сохранённых значений используют этот массив.
3. Опишите правила `.main-menu.<id>` и расположение элементов в [themes.css](src/components/menu/themes.css). При необходимости подключите дополнительные SVG-акценты в `MainMenu.vue` и `MenuLogo.vue`.
4. Обновите названия тем в подсказках [navigation.ts](src/config/navigation.ts) и ожидаемые темы в `tests/menu.test.ts`. Проверьте клавиатуру, контраст, позиционирование при разных пропорциях и восстановление после перезагрузки. Добавление темы не требует изменений маршрутов или 3D.

## Хранение

- [Настройки Pinia](src/stores/settings.ts) используют ключ `fm-universe-settings` в localStorage, версия схемы 1. Загрузка синхронная до отрисовки меню, запись автоматическая. Если отсутствует параметр или его значение некорректно, используется значение по умолчанию. При повреждении JSON или неподдерживаемой версии восстанавливается начальный профиль. При недоступности хранилища настройки действуют до перезагрузки.
- Сброс интерфейса, графики или всего профиля выполняется после подтверждения. Он не затрагивает сохранённые комплекты и изображения в IndexedDB `fm-universe-kits`.
- Выбранный игровой пункт хранится в sessionStorage под ключом `fm-universe-menu-selection`. При запрете хранения приложение запоминает выбор в памяти.
- Состав, выбранный футболист, оба комплекта и отчёты диагностики принадлежат [сессии приложения](src/components/sceneSession.ts). Они переживают переходы по маршрутам до перезагрузки. Активные эмблемы и спонсоры удерживаются до смены комплекта либо завершения сессии. Для долгосрочного хранения формы есть библиотека и экспорт JSON.
- Текущая версия приложения берётся из `package.json` при сборке. Полноэкранный режим отражает состояние браузера и требует действия пользователя.

## Жизненный цикл 3D

[SceneView](src/views/SceneView.vue) загружает общий `GameCanvas` для двух маршрутов. На экране загрузки показывается текущий этап до первого успешно отрисованного кадра. Ошибка загрузки или запуска даёт возможность повторить попытку и вернуться в меню. Если браузер сообщает о программном рендерере, появляется закрываемое предупреждение.

При входе создаётся один экземпляр [Game](src/game/core/Game.ts). Renderer, камеры, граф сцены и контроллеры остаются вне глубокой реактивности. Графика применяется при создании сцены. Размер буфера равен размеру контейнера, умноженному на меньшую из величин DPR и установленного лимита, а затем на масштаб рендеринга. Для зрителей используется время в вершинном шейдере, для рекламных щитов — смещение текстуры. Оба эффекта по умолчанию выключены. Они и компактный FPS используют существующий цикл.

При выходе отключаются `setAnimationLoop`, наблюдатели и слушатели, завершается диагностика, освобождаются камеры, контроллеры, геометрии, материалы, текстуры и контекст WebGL. Удаляется полотно сцены. Тестовые изменения слоёв в Performance Monitor локальны для текущего запуска. Benchmark запускается только по команде пользователя.

## Проверки

| Проверка                                              | Результат                                                                                                                                                                                                             |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bun run type-check`, `bun run lint`, `bun run build` | Успешно                                                                                                                                                                                                               |
| `bun test ./tests`                                    | 150 тестов в 30 файлах, 0 ошибок                                                                                                                                                                                      |
| `bun run format:check`                                | Остались замечания к 18 старым файлам, включая различия окончаний строк. Массовое переформатирование не проводилось.                                                                                                  |
| Статическое размещение                                | Проверены корень и подпапка `/fm-universe/`, прямой вход, обновление, назад и вперёд, переход с неизвестного адреса                                                                                                   |
| Chromium без WebGL                                    | Работают все темы, игровые страницы, настройки и справка. На обоих 3D-маршрутах доступен экран ошибки. Проверены повторная попытка и возврат.                                                                         |
| Меню и настройки                                      | Проверены мышь, стрелки, Enter, Tab, Esc, H, переключение и предпросмотр, перезагрузка, повреждённое хранилище, полноэкранный режим, отмена и подтверждение сброса. Доступ к лаборатории проверен в dev и production. |
| Редактор                                              | Генерация, ввод данных, смена игрока, экипировка и загрузка эмблемы. Тестовый комплект и изображение сохранены и повторно применены после перезагрузки в отдельном профиле Chromium.                                  |
| Анимации и лаборатория                                | Бег, пауза, шаг на один кадр, ручное движение, Team Movement Demo с 22 игроками и сменой выбранного игрока. Проверены справка и выход из демонстрации.                                                                |
| Quick Benchmark                                       | Завершены пять базовых сценариев для 0, 1, 11, 22 и 25 персонажей. Результаты сохранились при переходе из лаборатории в редактор и обратно.                                                                           |

### Визуальная проверка

Все три темы сопоставлены с референсами на 1280×720, 1366×768, 1440×900, 1920×919, 1920×1080, 2560×1279, 2560×1440 и 3440×1440. Проверены габариты ссылок и кнопок, пересечения с подсказками и отсутствие горизонтальной прокрутки. После корректировки текстуры на нестандартных пропорциях видны оба края поля. На 320×568, 390×844 и 844×390 проверена доступность навигации. В узких окнах «Панорама» переходит на две строки.

### Повторные переходы

Каждый маршрут проверен пять раз подряд в общей серии.

| Последовательность                                | Повторений |
| ------------------------------------------------- | ---------- |
| Главное меню → Редактор → Главное меню            | 5          |
| Главное меню → Лаборатория → Главное меню         | 5          |
| Редактор → Лаборатория → Настройки → Главное меню | 5          |

Всего 20 запусков 3D и 15 возвратов в меню. В каждом 3D-разделе наблюдались один WebGL-контекст и один активный запрос кадра. В меню после каждого возврата не осталось активных контекстов, ожидающих кадров и ResizeObserver сцены, счётчик вызовов отрисовки не менялся. Набор обработчиков вернулся к исходному. Правки футболиста сверены при 19 последующих входах. При окне 1024×680, DPR 2, лимите 1 и масштабе 25% фактический буфер составил 256×170. Проверены отключение сглаживания, теней и зрителей, а также видимость рекламы.

### Ограничения

Браузерные проверки выполнены в Chromium. Для 3D использован SwiftShader. Полученные значения FPS не описывают скорость на Intel UHD Graphics 630 и RTX 3050. Для проверки Benchmark выбрана группа Baseline. Полная серия Stress и длительные аппаратные замеры не выполнялись. Максимальная исходная детализация ограничена разрешением PNG. На портретных экранах часть иллюстрации за пределами навигации обрезается.

## Файлы

### Изменённые

```text
README.md
bun.lock
index.html
package.json
src/App.vue
src/components/AppearanceEditor.vue
src/components/ControlsHelp.vue
src/components/GameCanvas.vue
src/components/PerformancePanel.vue
src/game/camera/CameraManager.ts
src/game/config/camera.config.ts
src/game/core/AnimationShortcuts.ts
src/game/core/Game.ts
src/game/core/MovementShortcuts.ts
src/game/core/Renderer.ts
src/game/core/Scene.ts
src/game/core/Shortcuts.ts
src/game/diagnostics/Diagnostics.ts
src/game/diagnostics/SceneDiagnostics.ts
src/game/player/PlayerGroup.ts
src/game/player/kit/assets.ts
src/game/stadium/AdvertisingBoards.ts
src/game/stadium/Crowd.ts
src/game/stadium/Stands.ts
src/main.ts
vite.config.ts
```

### Созданные

```text
STAGE-4.0.md
screenshots/menu-40/editor.jpg
screenshots/menu-40/laboratory.jpg
screenshots/menu-40/panorama.jpg
screenshots/menu-40/quick-match.jpg
screenshots/menu-40/retro.jpg
screenshots/menu-40/settings.jpg
screenshots/menu-40/tactics.jpg
screenshots/menu-40/teams.jpg
src/assets/menu/panorama/background.webp
src/assets/menu/panorama/preview.webp
src/assets/menu/retro/background.webp
src/assets/menu/retro/preview.webp
src/assets/menu/tactics/background.webp
src/assets/menu/tactics/preview.webp
src/assets/menu/tactics/texture.webp
src/components/layout/PageLayout.vue
src/components/menu/MainMenu.vue
src/components/menu/MenuLogo.vue
src/components/menu/themes.css
src/components/sceneSession.ts
src/components/settings/ControlsSettings.vue
src/components/settings/SettingSwitch.vue
src/components/settings/ThemeSelector.vue
src/components/settings/text.ts
src/components/ui/GameIcon.vue
src/composables/useFullscreen.ts
src/composables/useMenuNavigation.ts
src/config/controls.ts
src/config/menuItems.ts
src/config/menuThemes.ts
src/config/navigation.ts
src/env.d.ts
src/game/core/SceneShortcuts.ts
src/router/index.ts
src/stores/settings.ts
src/views/MainMenuView.vue
src/views/ModeView.vue
src/views/SceneView.vue
src/views/SettingsView.vue
tests/menu.test.ts
tests/settings.test.ts
```

Исходные файлы в `references/` не изменялись. Временные браузерные проверки и промежуточные снимки находятся в игнорируемой папке `.qa/`.

## Запросы для подготовки фонов

**retro**

```text
Use case: precise-object-edit. Image 1 is the edit target. Produce the clean landscape 16:9 artwork by inpainting only the UI overlays. Remove the FM Universe logo and curve in the upper left, Editor and Settings buttons at the upper right, all four menu labels with arrow and underline in the lower left and the controls and fullscreen icons in both bottom corners. Preserve absolutely everything else in the provided frame unchanged, notably the chalk tactical diagram (including its arrows), coach, face, stadium, and distressed red paper grain, scratch marks and color. The empty area at lower left needs to look exactly like the surrounding red paper. Do not crop or recompose, preserve original scale and placement. No words, lettering, branding, buttons, interface, or added elements anywhere.
```

**panorama**

```text
Use case: precise-object-edit. Image 1 is the edit target. Produce the clean landscape 16:9 artwork by inpainting only the UI overlays. Remove the FM Universe logo from roof in top left, Editor and Settings in top right sky, all bottom labels and their dividers, amber dot, underline, help and fullscreen icons. Inpaint only the text, icons and dividers using matching natural background textures, e.g. roof, sky, lower railing and crowd in shadow. Preserve the subject, coach silhouette, city, sun, stadium, railing and crowd, and their exact framing, position and colors. Preserve dark bottom edge in shadow. Do not crop or recompose, preserve original scale and placement. No words, lettering, branding, buttons, interface, or added elements anywhere.
```

**tactics**

```text
Use case: precise-object-edit. Image 1 is the edit target. Produce the clean landscape 16:9 artwork by inpainting only the UI overlays. Remove the Editor and Settings UI, two icons and divider in the upper right plus fullscreen icon in lower right. Seamlessly restore the original dark green board grain behind them. Clear the dark charcoal sidebar on the far left to blank charcoal, remove its text and all icons and lines, preserving panel width exactly. Preserve the rest of the image pixel for pixel. Preserve positions of all chalk lines, arrows, pitch dimensions, all yellow and white magnets, chalk and board grain. Keep original board corners and edges. Do not crop or recompose, preserve original scale and placement. No words, lettering, branding, buttons, interface, or added elements anywhere.
```

**tactics texture**

```text
Use case: precise-object-edit. Image 1 is the edit target. Extract just the empty, very dark green blackboard surface by inpainting away the football pitch and all its markings, arrows, white and yellow magnets and their shadows, the stick of chalk, and all edges, borders, corner chips and frame. Preserve the original green texture, faint scratches, patina and subtle lighting across the entire panel, slightly lighter at the upper left, darker on the right. Full bleed landscape texture to extend the original board seamlessly on wide screens. No lines, shapes, icons, text, chalk, figures, objects, border or UI anywhere.
```
