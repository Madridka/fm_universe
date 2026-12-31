<script setup lang="ts">
/** Показывает биографические факты и ленивый просмотр экипировки для одной версии. */
import { storeToRefs } from 'pinia'
import { computed, defineAsyncComponent, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import FootballImage from '@/components/football/FootballImage.vue'
import CountryFlag from '@/components/football/profile/CountryFlag.vue'
import PlayerAvatar from '@/components/football/profile/PlayerAvatar.vue'
import ScoreValue from '@/components/football/profile/ScoreValue.vue'

import { usePlayerAttributesStore } from '@/stores/football/playerAttributes'
import { usePortraitStore } from '@/stores/football/portraits'
import { useSettingsStore } from '@/stores/settings'

import { usePositionLabels } from '@/composables/usePositionLabels'

import { ratingPreview } from '@/components/football/attributes/indicator'
import { displayDate } from '@/components/football/display'
import { resolveClubCrest } from '@/football/integration/assets'

import type { Profile } from '@/components/football/profile/analysis'
import type { FootballDatabase } from '@/football'

const props = defineProps<{ item: Profile; db: FootballDatabase }>()
defineEmits<{ compare: [] }>()
const { t, locale } = useI18n()
const code = usePositionLabels()
const { mode, developer } = storeToRefs(usePlayerAttributesStore())
const { developer: tools } = storeToRefs(useSettingsStore())
const portraits = usePortraitStore()
const upload = ref<HTMLInputElement>()
const photoError = ref(false)
const busy = ref(false)
/** Сохраняет фотографию только для открытого исторического экземпляра. */
const savePhoto = async (file: File | null) => {
  if (busy.value) return
  busy.value = true
  photoError.value = false
  try {
    await portraits.save(props.item.id, file)
  } catch {
    photoError.value = true
  } finally {
    busy.value = false
    if (upload.value) upload.value.value = ''
  }
}
const model = ref(false)
const failed = ref(false)
const country = computed(() => props.db.data.countries.find(c => c.id === props.item.player.nationalities[0]))
const facts = computed(() => {
  const { player, snapshot, registration, season, profile, primary } = props.item
  return [
    [primary, ...(profile.secondaryPositions ?? [])].map(code).join(', '),
    season, player.birthDate && displayDate(player.birthDate),
    snapshot.heightCm && t('attributeEditor.height', { value: snapshot.heightCm }),
    snapshot.weightKg && t('attributeEditor.bodyWeight', { value: snapshot.weightKg }),
    snapshot.preferredFoot && t('attributeEditor.foot.' + snapshot.preferredFoot),
    registration?.shirtNumber && '№ ' + registration.shirtNumber,
    registration?.contractClubId && t('profile.contract', {
      name: props.db.getClubById(registration.contractClubId)?.name,
    }),
  ].filter(Boolean).join('  ·  ')
})
/** При ошибке импорта или контекста возвращает портрет и показывает причину. */
const fallback = () => {
  model.value = false
  failed.value = true
}
const PlayerModelPreview = defineAsyncComponent({
  loader: () => import('@/components/football/profile/PlayerModelPreview.vue'),
  onError: (_error, _retry, fail) => {
    fallback()
    fail()
  },
  errorComponent: { render: () => null },
  delay: 0,
})
</script>
<template>
  <header class="fm-bio">
    <div class="fm-visual">
      <PlayerModelPreview v-if="model" :item="item" @failed="fallback" />
      <PlayerAvatar v-else :item="item" />
      <div class="fm-switch">
        <button :aria-pressed="!model" @click="model = false">{{ t('profile.photo') }}</button>
        <button :aria-pressed="model" @click="failed = false; model = true">{{ t('profile.model') }}</button>
      </div>
    </div>
    <div class="tw:min-w-0 tw:self-center tw:p-3">
      <div class="fm-headline">
        <div>
          <h1>{{ item.player.displayName }}</h1>
          <div class="tw:my-2 tw:flex tw:flex-wrap tw:items-center tw:gap-2">
            <template v-if="country">
              <CountryFlag :country="country" /> {{ country.localizedNames?.[locale] ?? country.name }}
            </template>
            <span v-if="item.age !== undefined"> · {{ t('profile.years', item.age) }}</span>
          </div>
          <strong v-if="item.club">
            <FootballImage :asset="resolveClubCrest(item.club, item.team)" crest />
            {{ item.team?.displayName ?? item.club.name }}
          </strong>
        </div>
        <div class="fm-range">
          {{ t(mode === 'EXACT' ? 'profile.efficiency' : 'attributeEditor.scouting') }}
          <ScoreValue :class="{ words: mode === 'DESCRIPTIVE' }" :value="ratingPreview(item.assessment.currentRange, mode)" />
        </div>
        <div class="tw:grid tw:gap-2 tw:self-start">
          <button @click="$emit('compare')">{{ t('profile.compare') }}</button>
          <RouterLink v-if="developer && tools.showTools" :to="{ name: 'player-attributes', query: { snapshot: item.id } }">
            {{ t('profile.edit') }}
          </RouterLink>
        </div>
      </div>
      <div class="fm-facts">{{ facts }}</div>
      <details v-if="!model" class="fm-photo-tools">
        <summary>{{ t('profile.local') }}</summary>
        <input ref="upload" type="file" accept="image/png,image/jpeg,image/webp" :disabled="busy"
          :aria-label="t('profile.local')" @change="upload?.files?.[0] && savePhoto(upload.files[0])" />
        <button :disabled="busy" @click="savePhoto(null)">{{ t('profile.restore') }}</button>
        <small v-if="photoError" role="alert">{{ t('profile.photoError') }}</small>
      </details>
      <small v-if="failed" role="alert">{{ t('profile.noModel') }}</small>
    </div>
  </header>
</template>
