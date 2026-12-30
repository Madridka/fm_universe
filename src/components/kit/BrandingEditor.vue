<script setup lang="ts">
/** Размещает на форме эмблемы, спонсоров и нашивки. */

import { computed, onBeforeUnmount, ref, watch, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'

import KitColor from '@/components/kit/KitColor.vue'
import KitRange from '@/components/kit/KitRange.vue'
import KitSelect from '@/components/kit/KitSelect.vue'

import { discardAsset, loadAsset } from '@/game/player/kit/assets'
import { brandingImage } from '@/game/player/kit/branding'
import { updateKit } from '@/game/player/kit/config'
import {
  crestPlacements,
  defaultBranding,
  demoAssets,
  sleevePlacements,
  sponsorLabels,
} from '@/game/player/kit/markings'
import { translateLabel } from '@/i18n'

import type { FootballKitConfig } from '@/game/player/kit/config'
import type { KitBrandingElement } from '@/game/player/kit/markings'

const { t } = useI18n()

const props = defineProps<{ kit: FootballKitConfig; crest: boolean }>()
const emit = defineEmits<{ change: [kit: FootballKitConfig] }>()
const sponsor = ref<keyof typeof sponsorLabels>('main')
const id = computed(() => (props.crest ? 'crest' : sponsor.value))
const item = computed(() => props.kit.branding.find(b => b.id === id.value)!)
const initial = computed(() => defaultBranding.find(b => b.id === id.value)!)
const originalImage = computed(() => item.value.assetId.startsWith('demo:'))
const allShown = computed(() => props.kit.branding.every(b => b.type === 'crest' || b.enabled))
const file = ref<HTMLInputElement>()
const preview = ref<HTMLCanvasElement>()
const error = ref('')
const busy = ref(false)

watchEffect(() => {
  const canvas = preview.value
  if (!canvas) return
  const image = brandingImage(props.kit, item.value.assetId)
  const ctx = canvas.getContext('2d')!
  const { width, height } = canvas
  ctx.clearRect(0, 0, width, height)
  if (image) {
    const scale = Math.min(width / image.width, height / image.height)
    const w = image.width * scale
    const h = image.height * scale
    ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h)
  }
})

/** Передаёт изменения редактора. */
const edit = (changes: Partial<KitBrandingElement>) => {
  const branding = props.kit.branding.map(b => (b.id === id.value ? { ...b, ...changes } : b))
  emit('change', updateKit(props.kit, { branding }))
}

/** Меняет видимость всей группы. */
const toggleAll = () => {
  const branding = props.kit.branding.map(b =>
    b.type === 'crest' ? b : { ...b, enabled: !allShown.value },
  )
  emit('change', updateKit(props.kit, { branding }))
}

let request = 0
/** Отменяет текущее действие. */
const cancel = () => {
  request++
  error.value = ''
  busy.value = false
}
watch(item, cancel)
onBeforeUnmount(cancel)

/** Читает выбранный файл. */
const upload = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const image = input.files?.[0]
  input.value = ''
  if (!image) return
  const current = ++request
  const target = props.kit
  busy.value = true
  error.value = ''
  try {
    const assetId = await loadAsset(image)
    if (request === current && props.kit === target) edit({ assetId, enabled: true })
    else discardAsset(assetId)
  } catch (reason) {
    if (request === current)
      error.value =
        reason instanceof Error ? translateLabel(reason.message) : t('equipment.imageUploadFailed')
  } finally {
    if (request === current) busy.value = false
  }
}
</script>

<template>
  <div class="fields branding tw:pt-3">
    <template v-if="!crest">
      <button @click="toggleAll">
        {{ allShown ? t('equipment.hideAllSponsorsAndPatches') : t('equipment.showAllSamples') }}
      </button>
      <KitSelect
        :label="t('equipment.placement')"
        :options="sponsorLabels"
        :value="sponsor"
        @change="sponsor = $event"
      />
    </template>
    <label class="check">
      <input type="checkbox" :checked="item.enabled" @change="edit({ enabled: !item.enabled })" />
      {{ crest ? t('equipment.showCrest') : t('equipment.showOnKit') }}
    </label>
    <KitSelect
      v-if="crest"
      :label="t('equipment.position')"
      :options="crestPlacements"
      :value="item.placement as keyof typeof crestPlacements"
      @change="edit({ placement: $event })"
    />
    <KitSelect
      v-else-if="id === 'tournament'"
      :label="t('equipment.sleeve')"
      :options="sleevePlacements"
      :value="item.placement as keyof typeof sleevePlacements"
      @change="edit({ placement: $event })"
    />
    <div class="row">
      <canvas
        ref="preview"
        width="216"
        height="132"
        role="img"
        :aria-label="t('equipment.imagePreview')"
      ></canvas>
      <div class="upload tw:grid">
        <input
          ref="file"
          type="file"
          hidden
          accept="image/png,image/webp,image/jpeg"
          :aria-label="t('equipment.logoFile')"
          @change="upload"
        />
        <button class="primary" :disabled="busy" @click="file?.click()">
          {{
            busy
              ? t('equipment.loading')
              : originalImage
                ? t('equipment.uploadFile')
                : t('equipment.replaceFile')
          }}
        </button>
        <button @click="edit({ enabled: false, assetId: initial.assetId })">
          {{ t('equipment.removeImage') }}
        </button>
      </div>
    </div>
    <small>{{ t('equipment.pngWebpOrJpegUpTo') }}</small>
    <span v-if="error" role="alert">{{ error }}</span>
    <label class="line">
      {{ t('equipment.sample') }}
      <select
        :value="item.assetId"
        @change="edit({ assetId: ($event.target as HTMLSelectElement).value, enabled: true })"
      >
        <option v-if="!originalImage" :value="item.assetId" disabled>
          {{ t('equipment.customImage') }}
        </option>
        <option v-for="(label, key) in demoAssets" :key="key" :value="key">
          {{ translateLabel(label) }}
        </option>
      </select>
    </label>
    <KitColor
      v-if="item.assetId === 'demo:shield'"
      :label="t('equipment.shieldColour')"
      :colors="kit.colors"
      :value="kit.badgeColor"
      @change="emit('change', updateKit(kit, { badgeColor: $event }))"
    />
    <label class="check">
      <input
        type="checkbox"
        :checked="item.keepAspect"
        @change="edit({ keepAspect: !item.keepAspect })"
      />
      {{ t('equipment.keepAspectRatio') }}
    </label>
    <KitRange
      :label="t('equipment.size')"
      :min="20"
      :max="180"
      :value="item.scale"
      @change="edit({ scale: $event })"
    />
    <KitRange
      :label="t('equipment.horizontal')"
      :min="-100"
      :max="100"
      :value="item.offsetX"
      @change="edit({ offsetX: $event })"
    />
    <KitRange
      :label="t('equipment.vertical')"
      :min="-100"
      :max="100"
      :value="item.offsetY"
      @change="edit({ offsetY: $event })"
    />
    <button @click="edit(initial)">
      {{ crest ? t('equipment.restoreDefaultCrest') : t('equipment.resetThisPatch') }}
    </button>
  </div>
</template>

<style scoped>
canvas {
  width: 35%;
  height: auto;
  padding: 4px;
  border-radius: 6px;
  background: repeating-conic-gradient(#4b566c 0 25%, #37415a 0 50%) 0 0/14px 14px;
}
.upload {
  flex: 1;
  gap: 5px;
}
[role='alert'] {
  color: #ffb49c;
}
</style>
