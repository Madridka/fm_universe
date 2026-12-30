# Стиль TypeScript

Порядок групп задаёт `eslint.config.js`. Сначала пакеты, затем компоненты, stores, composables, прикладные модули, утилиты, конфигурации, типы и импорты с побочными эффектами. Между непустыми группами одна пустая строка. Внутренние пути разрешаются через Vite и tsconfig. Сохраняй относительные URL внутри new URL и пути файловой системы.

Пример из [хранилища базы](../../src/stores/football/database.ts).

```ts
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'

import { loadFootballDatabase, validateDatabase } from '@/football'

import type { DatabaseSnapshot, FootballDatabase, SeasonId, ValidationIssue } from '@/football'
```

[Календарь](../../src/football/domain/calendar.ts) сравнивает предварительно проверенные даты YYYY-MM-DD. Чистая функция не обращается к часам и часовому поясу.

```ts
/** Проверяет принадлежность интервалу без правой границы. */
export const containsDate = (date: string, from: string, to: string) => {
  return from <= date && date < to
}
```

Стрелка в const доступна после инициализации. Перед переносом проверь немедленные вызовы, инициализаторы и циклы импортов. Для функций с asserts указывай тип переменной явно, как в [формате мира](../../src/football/infrastructure/persistence/format.ts). Методы прототипа сохраняют контекст экземпляра.

Prettier использует LF, два пробела, 100 колонок, одинарные кавычки, trailingComma all и arrowParens avoid. Плагин Tailwind сортирует полные классы. Исключения для артефактов перечислены в .prettierignore.
