<script setup lang="ts">
/** Настраивает нанесение имени и номера на форму. */

import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import BrandingEditor from '@/components/kit/BrandingEditor.vue'
import KitColor from '@/components/kit/KitColor.vue'
import KitRange from '@/components/kit/KitRange.vue'
import KitSelect from '@/components/kit/KitSelect.vue'

import { updateKit } from '@/game/player/kit/config'
import { kitFonts } from '@/game/player/kit/markings'

import type { FootballKitConfig, KitColorSource } from '@/game/player/kit/config'
import type { KitPrinting, PrintStyle } from '@/game/player/kit/markings'

const { t } = useI18n()

const props = defineProps<{ kit: FootballKitConfig; section: 'print' | 'crest' | 'sponsors' }>()
const emit = defineEmits<{ change: [kit: FootballKitConfig] }>()
const area = ref<keyof KitPrinting>('back')
const areas = {
  get back() {
    return t('equipment.backNumber')
  },
  get chest() {
    return t('equipment.chestNumber')
  },
  get shorts() {
    return t('equipment.shortsNumber')
  },
  get name() {
    return t('player.lastName')
  },
}
const current = computed(() => props.kit.printing[area.value])
const ink = computed(() => {
  const { kit } = props
  if (area.value === 'shorts') return kit.shortsNumberColor
  if (area.value === 'back') return kit.numberColor
  return kit.printing[area.value].color
})

/** Передаёт изменения редактора. */
const edit = (changes: Partial<PrintStyle>) => {
  emit('change', updateKit(props.kit, { printing: { [area.value]: changes } }))
}

/** Редактирует имя. */
const editName = (changes: Partial<KitPrinting['name']>) => {
  emit('change', updateKit(props.kit, { printing: { name: changes } }))
}

/** Настраивает цвет печати. */
const setInk = (color: KitColorSource | 'number') => {
  if (area.value === 'name' || area.value === 'chest') {
    emit('change', updateKit(props.kit, { printing: { [area.value]: { color } } }))
  } else if (color !== 'number') {
    emit(
      'change',
      updateKit(
        props.kit,
        area.value === 'back' ? { numberColor: color } : { shortsNumberColor: color },
      ),
    )
  }
}
</script>

<template>
  <div v-if="section === 'print'" class="fields lettering tw:pt-3">
    <KitSelect
      :label="t('equipment.printArea')"
      :value="area"
      :options="areas"
      @change="area = $event"
    />
    <label class="check">
      <input
        type="checkbox"
        :checked="current.enabled"
        @change="edit({ enabled: !current.enabled })"
      />
      {{ area === 'name' ? t('equipment.showSurname') : t('equipment.showNumber') }}
    </label>
    <template v-if="current.enabled">
      <KitSelect
        :label="t('equipment.font')"
        :options="kitFonts"
        :value="current.font"
        @change="edit({ font: $event })"
      />
      <template v-if="area === 'name'">
        <label class="check">
          <input
            type="checkbox"
            :checked="kit.printing.name.uppercase"
            @change="editName({ uppercase: !kit.printing.name.uppercase })"
          />
          {{ t('equipment.uppercase') }}
        </label>
        <label class="check">
          <input
            type="checkbox"
            :checked="kit.printing.name.arc"
            @change="editName({ arc: !kit.printing.name.arc })"
          />
          {{ t('equipment.curved') }}
        </label>
      </template>
      <label v-if="area === 'name' || area === 'chest'" class="check">
        <input
          type="checkbox"
          :checked="ink === 'number'"
          @change="setInk(ink === 'number' ? kit.numberColor : 'number')"
        />
        {{ t('equipment.backNumberColour') }}
      </label>
      <KitColor
        v-if="ink !== 'number'"
        :label="t('equipment.printColour')"
        :colors="kit.colors"
        :value="ink"
        @change="setInk"
      />
      <KitRange
        :label="t('equipment.size')"
        :min="30"
        :max="160"
        :value="current.size"
        @change="edit({ size: $event })"
      />
      <KitRange
        :label="t('equipment.spacing')"
        :min="0"
        :max="40"
        :value="current.spacing"
        @change="edit({ spacing: $event })"
      />
      <KitRange
        :label="t('equipment.outlineWidth')"
        :min="0"
        :max="8"
        :step="0.5"
        :value="current.outline"
        @change="edit({ outline: $event })"
      />
      <template v-if="current.outline">
        <label class="check">
          <input
            type="checkbox"
            :checked="current.outlineColor === 'auto'"
            @change="edit({ outlineColor: current.outlineColor === 'auto' ? 'accent' : 'auto' })"
          />
          {{ t('equipment.contrastOutline') }}
        </label>
        <KitColor
          v-if="current.outlineColor !== 'auto'"
          :label="t('equipment.outline')"
          :colors="kit.colors"
          :value="current.outlineColor"
          @change="edit({ outlineColor: $event })"
        />
      </template>
      <KitRange
        :label="t('equipment.horizontal')"
        :min="-100"
        :max="100"
        :value="current.offsetX"
        @change="edit({ offsetX: $event })"
      />
      <KitRange
        :label="t('equipment.vertical')"
        :min="-100"
        :max="100"
        :value="current.offsetY"
        @change="edit({ offsetY: $event })"
      />
      <small>{{ t('equipment.sizeIsLimitedByThePrint') }}</small>
    </template>
  </div>
  <BrandingEditor
    v-else
    :key="section"
    :kit="kit"
    :crest="section === 'crest'"
    @change="emit('change', $event)"
  />
</template>

<style scoped></style>
