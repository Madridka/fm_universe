# Pinia Setup Stores

| Хранилище | Границы |
| --- | --- |
| [settings](../../src/stores/settings.ts) | Интерфейс, язык, графика и параметры разработчика в fm-universe-settings версии 1 |
| [interface](../../src/stores/interface.ts) | Видимость общей справки оболочки |
| [footballDatabase](../../src/stores/football/database.ts) | Загрузка, срез, сезон, замечания валидатора и счётчики |
| [gameWorld](../../src/stores/football/gameWorld.ts) | Открытый мир, выбранный игрок, несохранённые изменения и список сохранений |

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

Для чтения используй `const { help } = storeToRefs(useInterfaceStore())`. Методы можно вызывать напрямую. Для крупных структур применяй shallowRef. После изменения состава через ядро movePlayer обновляет внешнюю ссылку мира, чтобы пересчитать представление. Данные попадают в IndexedDB только через createWorldStorage.

Параметры графики остаются внутри версионного объекта настроек. Сеанс редактора и отчёты живут в [useSceneSession](../../src/components/sceneSession.ts) в пределах приложения. Инстансы движка принадлежат GameCanvas. Фильтры и ссылки на DOM принадлежат соответствующим компонентам.
