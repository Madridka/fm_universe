<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { activeImages, withKitAssets } from '../../game/player/kit/assets'
import type { FootballKitConfig } from '../../game/player/kit/config'
import {
  exportKit,
  importKit,
  kitTypes,
  makeSavedKit,
  type KitType,
  type SavedKit,
} from '../../game/player/kit/kitFile'
import { deleteKit, listKits, savedImages, storeKit } from '../../game/player/kit/library'
import KitThumbnail from './KitThumbnail.vue'

const props = defineProps<{ kit: FootballKitConfig; goalkeeper: boolean }>()
const emit = defineEmits<{ apply: [kit: FootballKitConfig, goalkeeper: boolean] }>()
const entries = shallowRef<SavedKit[]>([])
const selectedId = ref('')
const selected = computed(() => entries.value.find((k) => k.config.id === selectedId.value))
const label = ref('')
const type = ref<KitType>('home')
const rename = ref('')
const skipped = ref(0)
const status = ref('')
const failed = ref(false)
const busy = ref(false)
const upload = ref<HTMLInputElement>()
let disposed = false
const types = computed(() =>
  Object.entries(kitTypes).filter(
    ([id]) => id === 'custom' || id.startsWith('goalkeeper') === props.goalkeeper,
  ),
)

function syncCurrent() {
  label.value = props.kit.name
  const saved = entries.value.find((k) => k.config.id === props.kit.id)
  type.value = saved?.type ?? (props.goalkeeper ? 'goalkeeperHome' : 'home')
}
watch([() => props.kit.id, () => props.goalkeeper], syncCurrent, { immediate: true })
watch(selected, (kit) => {
  rename.value = kit?.config.name ?? ''
})
onBeforeUnmount(() => {
  disposed = true
})

async function run(action: () => Promise<void>, message = '') {
  if (busy.value) return
  busy.value = true
  failed.value = false
  status.value = ''
  try {
    await action()
    status.value = message
  } catch (error) {
    failed.value = true
    if (error instanceof DOMException && error.name === 'QuotaExceededError') {
      status.value = 'В хранилище нет места. Освободите место или экспортируйте форму в JSON.'
    } else if (error instanceof Error && !(error instanceof DOMException)) {
      status.value = error.message
    } else {
      status.value = 'Библиотека недоступна. Экспорт текущей формы в JSON остаётся доступен.'
    }
  } finally {
    busy.value = false
  }
}

async function refresh(preferred = selectedId.value || props.kit.id) {
  const result = await listKits()
  entries.value = result.items
  skipped.value = result.skipped
  selectedId.value = result.items.some((k) => k.config.id === preferred)
    ? preferred
    : (result.items[0]?.config.id ?? '')
}
onMounted(() =>
  run(async () => {
    await refresh()
    syncCurrent()
  }),
)

function current() {
  return makeSavedKit(props.kit, label.value, type.value, props.goalkeeper)
}

function save() {
  run(async () => {
    const kit = current()
    await storeKit(kit, activeImages(kit.config))
    await refresh(kit.config.id)
  }, 'Комплект сохранён в этом браузере.')
}

function update(item: SavedKit) {
  if (!window.confirm('Заменить дизайн «' + item.config.name + '» текущей формой?')) return
  run(async () => {
    const kit = makeSavedKit(props.kit, item.config.name, item.type, item.goalkeeper, item)
    await storeKit(kit, activeImages(kit.config), item)
    await refresh(kit.config.id)
  }, 'Дизайн обновлён.')
}

function edit(item: SavedKit, copy: boolean) {
  run(
    async () => {
      const title = copy ? item.config.name.slice(0, 55) + ' · копия' : rename.value
      const previous = copy ? undefined : item
      const kit = makeSavedKit(item.config, title, item.type, item.goalkeeper, previous)
      await storeKit(kit, await savedImages(item), previous)
      await refresh(kit.config.id)
    },
    copy ? 'Копия сохранена.' : 'Название изменено.',
  )
}

function remove(item: SavedKit) {
  if (!window.confirm('Удалить комплект «' + item.config.name + '»?')) return
  run(async () => {
    await deleteKit(item)
    await refresh()
  }, 'Комплект удалён.')
}

function apply(item: SavedKit) {
  run(async () => {
    await withKitAssets(await savedImages(item), () => {
      if (!disposed) emit('apply', item.config, item.goalkeeper)
    })
    label.value = item.config.name
    type.value = item.type
  }, 'Форма применена.')
}

function download(item?: SavedKit) {
  run(async () => {
    const kit = item ?? current()
    const files = item ? await savedImages(item) : activeImages(kit.config)
    const blob = await exportKit(kit, files)
    const link = document.createElement('a')
    link.download = 'fm-' + kit.config.name.replace(/[^\p{L}\p{N} -]/gu, '_') + '.json'
    link.href = URL.createObjectURL(blob)
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }, 'JSON подготовлен для скачивания.')
}

function importFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  run(async () => {
    const { kit, blobs } = await importKit(file)
    await storeKit(kit, blobs)
    await refresh(kit.config.id)
  }, 'Добавлен новый комплект. Нажмите «Применить», чтобы надеть форму.')
}
</script>

<template>
  <section class="kit-editor library" aria-label="Сохранённые комплекты" :aria-busy="busy">
    <fieldset class="fields current" :disabled="busy">
      <div class="row">
        <strong>Текущая форма</strong>
        <small>{{ goalkeeper ? 'Вратарь' : 'Полевой игрок' }}</small>
      </div>
      <label class="line"
        >Название
        <input v-model="label" maxlength="64" required />
      </label>
      <label class="line"
        >Тип
        <select v-model="type">
          <option v-for="[key, text] in types" :key="key" :value="key">{{ text }}</option>
        </select>
      </label>
      <button class="primary" @click="save">Сохранить новый комплект</button>
      <div class="row">
        <button @click="download()">Экспорт JSON</button>
        <button @click="upload?.click()">Импорт JSON</button>
        <input
          ref="upload"
          hidden
          type="file"
          accept=".json,application/json"
          @change="importFile"
        />
      </div>
      <small>В комплект входят дизайн и логотипы. При импорте создаётся новая запись.</small>
    </fieldset>
    <fieldset class="fields saved" :disabled="busy">
      <div class="row">
        <strong>В библиотеке · {{ entries.length }}</strong>
        <button class="reload" @click="run(() => refresh())">Обновить список</button>
      </div>
      <div v-if="busy || status" role="status" :class="{ warning: failed }">
        {{ busy ? 'Обработка…' : status }}
      </div>
      <div v-if="skipped" class="warning">
        Пропущено повреждённых или несовместимых записей — {{ skipped }}.
      </div>
      <template v-if="selected">
        <div class="samples">
          <KitThumbnail
            v-for="item in entries"
            :key="item.config.id"
            :kit="item.config"
            :label="item.config.name"
            :selected="selected === item"
            @click="selectedId = item.config.id"
          />
        </div>
        <div class="row">
          {{ kitTypes[selected.type] }}
          <small>{{ new Date(selected.updatedAt).toLocaleString('ru-RU') }}</small>
        </div>
        <button class="primary" @click="apply(selected)">Применить</button>
        <small v-if="selected.goalkeeper !== goalkeeper">
          Игрок перейдёт в {{ selected.goalkeeper ? 'режим вратаря' : 'режим полевого игрока' }}.
        </small>
        <button v-else @click="update(selected)">Обновить из текущей формы</button>
        <div class="row">
          <input v-model="rename" maxlength="64" aria-label="Новое название" />
          <button @click="edit(selected, false)">Переименовать</button>
        </div>
        <div class="row">
          <button @click="edit(selected, true)">Копия</button>
          <button @click="download(selected)">В JSON</button>
          <button class="warning" @click="remove(selected)">Удалить</button>
        </div>
      </template>
    </fieldset>
  </section>
</template>

<style scoped>
.library fieldset {
  padding-top: 12px;
  margin: 0;
  border: none;
}
.library .current {
  border-bottom: 1px solid var(--line);
}
.library .reload {
  width: auto;
  margin-left: auto;
  font-size: 11px;
}
.library [role='status'] {
  color: var(--teal);
}
.library .warning {
  color: #ffad99;
}
.samples {
  display: grid;
  gap: 6px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  max-height: 200px;
  overflow: auto;
  scrollbar-width: thin;
}
</style>
