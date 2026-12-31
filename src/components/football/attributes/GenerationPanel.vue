<script setup lang="ts">
/** Собирает локальные настройки генерации выбранной копии и показывает число блокировок. */

import { storeToRefs } from 'pinia'
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { usePlayerAttributesStore } from '@/stores/football/playerAttributes'

import { ARCHETYPES, defaultArchetype } from '@/football/domain/generation'

import type { PlayerAttributeProfile } from '@/football/domain/attributes'
import type { RatedPosition } from '@/football/domain/ratings'

const props = defineProps<{
  profile: PlayerAttributeProfile
  primary: RatedPosition
  rating: number
}>()
const { t } = useI18n()
const editor = usePlayerAttributesStore()
const { session } = storeToRefs(editor)
const generation = props.profile.generation
const archetype = ref(
  props.profile.archetype ?? generation?.archetype ?? defaultArchetype(props.primary),
)
const target = ref(generation?.targetRating ?? Math.round(props.rating))
const seed = ref(generation?.seed ?? 12345)

watch(
  [
    () => props.primary,
    () => props.profile.archetype,
    () => props.profile.generation?.archetype,
    () => props.profile.generation?.seed,
    () => props.profile.generation?.targetRating,
  ],
  () => {
    const meta = props.profile.generation
    archetype.value = props.profile.archetype ?? meta?.archetype ?? defaultArchetype(props.primary)
    seed.value = meta?.seed ?? 12345
    target.value = meta?.targetRating ?? Math.round(props.rating)
  },
)
</script>

<template>
  <form class="generation tw:grid tw:gap-2" @submit.prevent="editor.generate(archetype, seed, target)">
    <label>
      {{ t('attributeEditor.archetype') }}
      <select v-model="archetype">
        <option v-for="(item, id) in ARCHETYPES" :key="id" :value="id">
          {{ item.position }} · {{ t('attributes.archetypes.' + id) }}
        </option>
      </select>
    </label>
    <div class="tw:grid tw:grid-cols-[1.4fr_1fr] tw:gap-2">
      <label>
        {{ t('attributeEditor.seed') }}
        <input v-model.number="seed" type="number" min="0" max="4294967295" step="1" required />
      </label>
      <label :title="t('attributeEditor.targetHint')">
        {{ t('attributeEditor.target') }}
        <input v-model.number="target" type="number" min="1" max="100" step="any" required />
      </label>
    </div>
    <button class="tw:justify-center" type="submit">{{ t('attributeEditor.generate') }}</button>
    <small class="tw:text-muted">
      {{ t('attributeEditor.locked', { count: session?.locks.size ?? 0 }) }}
    </small>
  </form>
</template>

<style scoped>
.generation {
  padding-top: 10px;
  margin-top: 10px;
  border-top: 1px solid var(--line);
}
</style>
