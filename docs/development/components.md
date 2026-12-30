# Компоненты и composables

Создай PascalCase.vue в каталоге предметной области. Сначала опиши назначение, затем размести импорты, типы, props, emits, model, composables, stores, состояние, computed, методы, наблюдатели и хуки. Учитывай порядок немедленных вызовов. Ниже сокращённый вариант [KitSelect](../../src/components/kit/KitSelect.vue).

```vue
<script setup lang="ts" generic="T extends string">
/** Выбор параметра формы по его техническому идентификатору. */
import { translateLabel } from '@/i18n'

defineProps<{ label: string; value: T; options: Record<T, string> }>()
const emit = defineEmits<{ change: [value: T] }>()
</script>

<template>
  <label class="tw:flex tw:items-center tw:gap-3">
    {{ label }}
    <select :value="value" @change="emit('change', ($event.target as HTMLSelectElement).value as T)">
      <option v-for="(name, id) in options" :key="id" :value="id">
        {{ translateLabel(name) }}
      </option>
    </select>
  </label>
</template>
```

Для новой логики с подпиской создай src/composables/useName.ts. Зарегистрируй подписку после монтирования и сними тем же обработчиком. Пример выделения состояния из [useFullscreen](../../src/composables/useFullscreen.ts).

```ts
import { onBeforeUnmount, onMounted, ref } from 'vue'

/** Отслеживает выход из полноэкранного режима средствами браузера. */
export const useFullscreen = () => {
  const active = ref(!!document.fullscreenElement)
  /** Сверяет индикатор с фактическим режимом документа. */
  const update = () => {
    active.value = !!document.fullscreenElement
  }
  onMounted(() => document.addEventListener('fullscreenchange', update))
  onBeforeUnmount(() => document.removeEventListener('fullscreenchange', update))
  return { active }
}
```
