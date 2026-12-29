import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { useRouter } from 'vue-router'
import { menuItems, type MenuSelection } from '../config/menuItems'
import { navigation } from '../config/navigation'
import { ShortcutRegistry } from '../game/core/Shortcuts'

const selectionKey = 'fm-universe-menu-selection'
const items = menuItems()
const enabled = items.filter((item) => item.status !== 'disabled')
function restore() {
  try {
    const saved = sessionStorage.getItem(selectionKey)
    return enabled.find((item) => item.id === saved)?.id ?? enabled[0].id
  } catch {
    return enabled[0].id
  }
}

const selected = ref(restore())

export function useMenuNavigation(preview: boolean) {
  const router = useRouter()
  const list = useTemplateRef<HTMLElement>('list')
  const current = preview ? ref(enabled[0].id) : selected

  function select(name: MenuSelection) {
    if (preview || current.value === name || !enabled.some((item) => item.id === name)) return
    selected.value = name
    try {
      sessionStorage.setItem(selectionKey, name)
    } catch {
      // При запрете хранилища выбор живёт до перезагрузки вкладки.
    }
  }

  function step(delta: number) {
    const index = enabled.findIndex((item) => item.id === selected.value)
    const next = enabled[(index + delta + enabled.length) % enabled.length]
    select(next.id)
    list.value
      ?.querySelector<HTMLElement>('[data-mode="' + next.id + '"]')
      ?.focus({ preventScroll: true })
  }

  function point(name: MenuSelection, event: PointerEvent) {
    // В отличие от pointerenter, pointermove не срабатывает из-за появления
    // ссылки под неподвижной мышью. Первый move может иметь нулевую дельту.
    if (event.pointerType === 'touch') return
    select(name)
    if (
      list.value?.closest('main')?.contains(document.activeElement) &&
      event.currentTarget instanceof HTMLElement
    )
      event.currentTarget.focus({ preventScroll: true })
  }

  if (!preview) {
    const keys = new ShortcutRegistry([
      ...[navigation.left, navigation.up].map((key) => ({ ...key, action: () => step(-1) })),
      ...[navigation.right, navigation.down].map((key) => ({ ...key, action: () => step(1) })),
      {
        ...navigation.open,
        enabled: () =>
          !document.activeElement?.closest('a,button') ||
          !!list.value?.contains(document.activeElement),
        action: () => {
          const item = enabled.find((entry) => entry.id === selected.value)
          if (item) void router.push({ name: item.name })
        },
      },
    ])
    const handle = (event: KeyboardEvent) => keys.dispatch(event, false)
    onMounted(() => window.addEventListener('keydown', handle))
    onBeforeUnmount(() => window.removeEventListener('keydown', handle))
  }
  return { items, current, select, point }
}
