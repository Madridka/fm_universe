# Архитектура и границы

[main.ts](../../src/main.ts) подключает Pinia, vue-i18n и Router до монтирования App. Оболочка синхронизирует язык документа, заголовок, масштаб и глобальную справку. Страницы загружаются динамически. SceneView отдельно импортирует GameCanvas, поэтому вход в меню не требует создания WebGL.

| Каталог | Обязанность |
| --- | --- |
| src/views, src/components | Навигация, формы, отображение и события |
| src/composables | Реактивная логика с жизненным циклом |
| src/stores | Общее состояние и координация действий |
| src/football, src/data/football | Правила, история, индексы, миры, данные и хранение |
| src/game | Сцена, модели, анимация и инструменты диагностики |

## Подключение ядра

Пример сервиса из [точки входа](../../src/football/index.ts).

```ts
/** Загружает пакеты и создаёт индексированный репозиторий. */
export const loadFootballDatabase = async (seasonIds?: readonly SeasonId[]) => {
  return createFootballDatabase(await loadFootballData(seasonIds))
}
```

В UI вызови load у useDatabaseStore и получи db и point через storeToRefs. Перед запросом убедись, что оба значения определены. Метод db.getClubSquadAtDate принимает ID клуба и игровую дату. Для изменения клуба в мире используй moveWorldPlayer. Исторический репозиторий остаётся замороженным. Ошибки FootballError содержат code и params. Их перевод выполняет WorldPanel.

## Новая страница и маршрут

Создай представление PascalCase с суффиксом View в src/views. Подключи PageLayout, добавь заголовок на обоих языках. В [Router](../../src/router/index.ts) помести маршрут перед catch-all и задай уникальное имя, path и ленивый component. Образец загрузчика — `() => import('@/views/SettingsView.vue')`. Добавь RouterLink по имени, проверь поведение Back, Escape, H и заголовок вкладки. Не импортируй сцену из меню.

Подробности в [документации ядра](../football/architecture.md).
