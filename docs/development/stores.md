# Pinia Setup Stores

| Хранилище | Границы |
| --- | --- |
| [settings](../../src/stores/settings.ts) | Интерфейс, язык, графика и параметры разработчика в fm-universe-settings версии 1 |
| [interface](../../src/stores/interface.ts) | Видимость общей справки оболочки |
| [footballDatabase](../../src/stores/football/database.ts) | Загрузка, срез, сезон, замечания валидатора и счётчики |
| [gameWorld](../../src/stores/football/gameWorld.ts) | Открытый мир, выбранный игрок, несохранённые изменения и список сохранений |
| [playerAttributes](../../src/stores/football/playerAttributes.ts) | Срез, независимый черновик, точка отмены, блокировки, режим просмотра и локальные копии |

Создай файл camelCase в предметной области, выбери уникальный ID и экспортируй useNameStore. Пример из interface.ts.

```ts
import { defineStore } from 'pinia'
import { ref } from 'vue'

/** Общее окно справки закрывается при переходе между страницами. */
export const useInterfaceStore = defineStore('interface', () => {
  const help = ref(false)
  return { help }
})
```

Для чтения используй `const { help } = storeToRefs(useInterfaceStore())`. Методы можно вызывать напрямую. Для крупных структур применяй shallowRef. После изменения состава через ядро movePlayer обновляет внешнюю ссылку мира, чтобы пересчитать представление.

Для миров используется `createWorldStorage`, для пользовательских копий — [адаптер профилей](../../src/football/infrastructure/playerProfiles.ts). Оба используют общий механизм транзакций IndexedDB. Локальная копия адресуется по ID исторического состояния, изменения в мире — по ID отдельного экземпляра. Выбор исторического среза остаётся у footballDatabase.

Параметры графики остаются внутри версионного объекта настроек. Сеанс редактора и отчёты живут в [useSceneSession](../../src/components/sceneSession.ts) в пределах приложения. Инстансы движка принадлежат GameCanvas. Фильтры и ссылки на DOM принадлежат соответствующим компонентам.
