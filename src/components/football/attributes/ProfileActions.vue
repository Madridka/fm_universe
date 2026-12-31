<script setup lang="ts">
/** Обрабатывает перенос JSON, локальную запись и явное применение к открытому миру. */

import { storeToRefs } from 'pinia'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { useGameWorldStore } from '@/stores/football/gameWorld'
import { usePlayerAttributesStore } from '@/stores/football/playerAttributes'

import type { WorldPlayerId } from '@/football'

const { t } = useI18n()
const editor = usePlayerAttributesStore()
const { changed, session, valid } = storeToRefs(editor)
const game = useGameWorldStore()
const { world } = storeToRefs(game)
const input = ref<HTMLInputElement>()
const copyState = ref(false)
const targetId = ref<WorldPlayerId>()
const targets = computed(() => {
  const snapshot = session.value?.snapshot.id
  return world.value?.players.filter(player => player.playerSnapshotId === snapshot) ?? []
})

/** Удаляет локальный профиль только по явной команде пользователя. */
const remove = () => {
  if (window.confirm(t('attributeEditor.confirmRemove'))) void editor.persist(true)
}

/** Уточняет область замены до переноса обновлённых исходных данных в черновик. */
const refreshOriginal = () => {
  if (window.confirm(t('attributeEditor.confirmRefresh'))) editor.refreshOriginal()
}

/** Формирует файл с техническим ID среза и освобождает временный URL после скачивания. */
const download = () => {
  try {
    const json = editor.exportJson()
    if (!json || !session.value) return
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    link.download = session.value.snapshot.id + '.json'
    try {
      link.click()
      editor.notify('exported')
    } finally {
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    }
  } catch {
    editor.notify('exportError', true)
  }
}

/** Сбрасывает выбор файла, чтобы после исправления можно было повторить импорт. */
const upload = (event: Event) => {
  const element = event.target as HTMLInputElement
  const file = element.files?.[0]
  element.value = ''
  if (file) void editor.importJson(file)
}

/** Переносит уже открытый в памяти профиль и его динамические показатели в черновик. */
const readWorld = () => {
  const target = targets.value.find(item => item.id === targetId.value)
  if (!target) return
  editor.copyFromWorld({ profile: target.attributeProfile, currentState: target.currentState })
}

/** Отправляет копию в выбранный экземпляр игрока без перезаписи сохранения. */
const applyToWorld = () => {
  const id = targetId.value
  if (!id || !session.value || !targets.value.some(item => item.id === id)) return
  try {
    if (game.applyProfile(id, session.value.draft, copyState.value)) {
      editor.apply()
      editor.notify('worldApplied')
    }
  } catch {
    editor.notify('invalidProfile', true)
  }
}

watch(
  [() => world.value?.id, () => session.value?.snapshot.id],
  () => {
    targetId.value = targets.value[0]?.id
    copyState.value = false
  },
  { immediate: true },
)
</script>

<template>
  <div class="actions tw:flex tw:flex-wrap tw:items-center tw:gap-1.5">
    <button class="primary" :disabled="!valid || !changed" @click="editor.apply">
      {{ t('attributeEditor.apply') }}
    </button>
    <button :disabled="!changed" @click="editor.cancel">{{ t('attributeEditor.cancel') }}</button>
    <button @click="editor.reset">{{ t('attributeEditor.resetAll') }}</button>
    <button :title="t('attributeEditor.confirmRefresh')" @click="refreshOriginal">
      {{ t('attributeEditor.refresh') }}
    </button>
    <button :disabled="!valid" @click="editor.persist()">
      {{ t('attributeEditor.save') }}
    </button>
    <button v-if="session?.stored" @click="remove">{{ t('attributeEditor.remove') }}</button>
    <button :disabled="!valid" @click="download">{{ t('laboratory.exportJson') }}</button>
    <button @click="input?.click()">{{ t('world.importJson') }}</button>
    <input ref="input" type="file" hidden accept="application/json,.json" @change="upload" />
    <template v-if="targets.length">
      <button @click="readWorld">{{ t('attributeEditor.readWorld') }}</button>
      <select v-if="targets.length > 1" v-model="targetId" :aria-label="t('football.player')">
        <option v-for="player in targets" :key="player.id" :value="player.id">
          {{ player.id }}
        </option>
      </select>
      <label>
        <input v-model="copyState" type="checkbox" />
        {{ t('attributeEditor.copyState') }}
      </label>
      <button :disabled="!valid" @click="applyToWorld">
        {{ t('attributeEditor.applyToWorld') }}
      </button>
    </template>
    <span v-if="changed" class="warning">{{ t('attributeEditor.draft') }}</span>
  </div>
</template>
