<script setup lang="ts">
/** Управляет локальными комплектами и обменом через JSON. */

import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import KitThumbnail from '@/components/kit/KitThumbnail.vue'

import { activeImages, withKitAssets } from '@/game/player/kit/assets'
import { exportKit, importKit, kitTypes, makeSavedKit } from '@/game/player/kit/kitFile'
import { deleteKit, listKits, savedImages, storeKit } from '@/game/player/kit/library'
import { translateLabel } from '@/i18n'

import type { FootballKitConfig } from '@/game/player/kit/config'
import type { KitType, SavedKit } from '@/game/player/kit/kitFile'

/** Выполняет операцию с обработкой результата. */
const run = async (action: () => Promise<void>, message = '') => {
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
      status.value = t('equipment.storageFullFreeUpSpaceOr')
    } else if (error instanceof Error && !(error instanceof DOMException)) {
      status.value = translateLabel(error.message)
    } else {
      status.value = t('equipment.libraryUnavailableYouCanStillExport')
    }
  } finally {
    busy.value = false
  }
}

/** Применяет выбранную конфигурацию. */
const apply = (item: SavedKit) => {
  run(async () => {
    await withKitAssets(await savedImages(item), () => {
      if (!disposed) emit('apply', item.config, item.goalkeeper)
    })
    label.value = item.config.name
    type.value = item.type
  }, t('equipment.kitApplied'))
}

const { t, locale } = useI18n()

const props = defineProps<{ kit: FootballKitConfig; goalkeeper: boolean }>()
const emit = defineEmits<{ apply: [kit: FootballKitConfig, goalkeeper: boolean] }>()
const entries = shallowRef<SavedKit[]>([])
const selectedId = ref('')
const selected = computed(() => entries.value.find(k => k.config.id === selectedId.value))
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

/** Согласует текущий выбор с данными. */
const syncCurrent = () => {
  label.value = props.kit.name
  const saved = entries.value.find(k => k.config.id === props.kit.id)
  type.value = saved?.type ?? (props.goalkeeper ? 'goalkeeperHome' : 'home')
}
watch([() => props.kit.id, () => props.goalkeeper], syncCurrent, { immediate: true })
watch(selected, kit => {
  rename.value = kit?.config.name ?? ''
})
onBeforeUnmount(() => {
  disposed = true
})

/** Обновляет список доступных записей. */
const refresh = async (preferred = selectedId.value || props.kit.id) => {
  const result = await listKits()
  entries.value = result.items
  skipped.value = result.skipped
  selectedId.value = result.items.some(k => k.config.id === preferred)
    ? preferred
    : (result.items[0]?.config.id ?? '')
}
onMounted(() =>
  run(async () => {
    await refresh()
    syncCurrent()
  }),
)

/** Определяет текущий вариант. */
const current = () => {
  return makeSavedKit(props.kit, label.value, type.value, props.goalkeeper)
}

/** Записывает текущее состояние. */
const save = () => {
  run(async () => {
    const kit = current()
    await storeKit(kit, activeImages(kit.config))
    await refresh(kit.config.id)
  }, t('equipment.kitSavedInThisBrowser'))
}

/** Согласует состояние с текущими параметрами. */
const update = (item: SavedKit) => {
  if (!window.confirm(t('common.replaceKit', { name: item.config.name }))) return
  run(async () => {
    const kit = makeSavedKit(props.kit, item.config.name, item.type, item.goalkeeper, item)
    await storeKit(kit, activeImages(kit.config), item)
    await refresh(kit.config.id)
  }, t('equipment.designUpdated'))
}

/** Передаёт изменения редактора. */
const edit = (item: SavedKit, copy: boolean) => {
  run(
    async () => {
      const title = copy ? item.config.name.slice(0, 55) + t('equipment.copy') : rename.value
      const previous = copy ? undefined : item
      const kit = makeSavedKit(item.config, title, item.type, item.goalkeeper, previous)
      await storeKit(kit, await savedImages(item), previous)
      await refresh(kit.config.id)
    },
    copy ? t('equipment.copySaved') : t('equipment.nameChanged'),
  )
}

/** Удаляет выбранную запись. */
const remove = (item: SavedKit) => {
  if (!window.confirm(t('common.deleteKit', { name: item.config.name }))) return
  run(async () => {
    await deleteKit(item)
    await refresh()
  }, t('equipment.kitDeleted'))
}

/** Подготавливает файл к скачиванию. */
const download = (item?: SavedKit) => {
  run(async () => {
    const kit = item ?? current()
    const files = item ? await savedImages(item) : activeImages(kit.config)
    const blob = await exportKit(kit, files)
    const link = document.createElement('a')
    link.download = 'fm-' + kit.config.name.replace(/[^\p{L}\p{N} -]/gu, '_') + '.json'
    link.href = URL.createObjectURL(blob)
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }, t('equipment.jsonReadyToDownload'))
}

/** Загружает выбранный файл. */
const importFile = (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  run(async () => {
    const { kit, blobs } = await importKit(file)
    await storeKit(kit, blobs)
    await refresh(kit.config.id)
  }, t('equipment.newKitAddedClickApplyTo'))
}
</script>

<template>
  <section class="kit-editor library" :aria-label="t('equipment.savedKits')" :aria-busy="busy">
    <fieldset class="fields current" :disabled="busy">
      <div class="row">
        <strong>{{ t('equipment.currentKit') }}</strong>
        <small>{{ goalkeeper ? t('player.goalkeeper') : t('equipment.outfieldPlayerAlt') }}</small>
      </div>
      <label class="line"
        >{{ t('equipment.name') }}
        <input v-model="label" maxlength="64" required />
      </label>
      <label class="line"
        >{{ t('equipment.type') }}
        <select v-model="type">
          <option v-for="[key, text] in types" :key="key" :value="key">
            {{ translateLabel(text) }}
          </option>
        </select>
      </label>
      <button class="primary" @click="save">{{ t('equipment.saveNewKit') }}</button>
      <div class="row">
        <button @click="download()">{{ t('laboratory.exportJson') }}</button>
        <button @click="upload?.click()">{{ t('world.importJson') }}</button>
        <input
          ref="upload"
          hidden
          type="file"
          accept=".json,application/json"
          @change="importFile"
        />
      </div>
      <small>{{ t('equipment.kitsIncludeDesignAndLogosImport') }}</small>
    </fieldset>
    <fieldset class="fields saved" :disabled="busy">
      <div class="row">
        <strong>{{ t('equipment.inLibrary') }} {{ entries.length }}</strong>
        <button class="reload" @click="run(() => refresh())">{{ t('world.refreshList') }}</button>
      </div>
      <div v-if="busy || status" role="status" :class="{ warning: failed }">
        {{ busy ? t('equipment.processing') : status }}
      </div>
      <div v-if="skipped" class="warning">
        {{ t('equipment.damagedOrIncompatibleEntriesSkipped') }} {{ skipped }}.
      </div>
      <template v-if="selected">
        <div class="samples tw:grid tw:gap-1.5 tw:overflow-auto">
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
          {{ translateLabel(kitTypes[selected.type]) }}
          <small>{{ new Date(selected.updatedAt).toLocaleString(locale) }}</small>
        </div>
        <button class="primary" @click="apply(selected)">{{ t('laboratory.apply') }}</button>
        <small v-if="selected.goalkeeper !== goalkeeper">
          {{ t('equipment.playerWillSwitchTo') }}
          {{ selected.goalkeeper ? t('equipment.goalkeeperMode') : t('equipment.outfieldMode') }}.
        </small>
        <button v-else @click="update(selected)">{{ t('equipment.updateFromCurrentKit') }}</button>
        <div class="row">
          <input v-model="rename" maxlength="64" :aria-label="t('equipment.newName')" />
          <button @click="edit(selected, false)">{{ t('equipment.rename') }}</button>
        </div>
        <div class="row">
          <button @click="edit(selected, true)">{{ t('equipment.copyAlt') }}</button>
          <button @click="download(selected)">{{ t('equipment.toJson') }}</button>
          <button class="warning" @click="remove(selected)">{{ t('world.delete') }}</button>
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
  grid-template-columns: repeat(3, minmax(0, 1fr));
  max-height: 200px;
  scrollbar-width: thin;
}
</style>
