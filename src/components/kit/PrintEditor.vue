<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  updateKit,
  type FootballKitConfig,
  type KitColorSource,
} from '../../game/player/kit/config'
import { kitFonts, type KitPrinting, type PrintStyle } from '../../game/player/kit/markings'
import BrandingEditor from './BrandingEditor.vue'
import KitColor from './KitColor.vue'
import KitRange from './KitRange.vue'
import KitSelect from './KitSelect.vue'

const props = defineProps<{ kit: FootballKitConfig; section: 'print' | 'crest' | 'sponsors' }>()
const emit = defineEmits<{ change: [kit: FootballKitConfig] }>()
const area = ref<keyof KitPrinting>('back')
const areas = {
  back: 'Номер на спине',
  chest: 'Номер на груди',
  shorts: 'Номер на шортах',
  name: 'Фамилия',
}
const current = computed(() => props.kit.printing[area.value])
const ink = computed(() => {
  const { kit } = props
  if (area.value === 'shorts') return kit.shortsNumberColor
  if (area.value === 'back') return kit.numberColor
  return kit.printing[area.value].color
})

function edit(changes: Partial<PrintStyle>) {
  emit('change', updateKit(props.kit, { printing: { [area.value]: changes } }))
}

function editName(changes: Partial<KitPrinting['name']>) {
  emit('change', updateKit(props.kit, { printing: { name: changes } }))
}

function setInk(color: KitColorSource | 'number') {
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
  <div v-if="section === 'print'" class="fields lettering">
    <KitSelect label="Область печати" :value="area" :options="areas" @change="area = $event" />
    <label class="check">
      <input
        type="checkbox"
        :checked="current.enabled"
        @change="edit({ enabled: !current.enabled })"
      />
      {{ area === 'name' ? 'Показывать фамилию' : 'Показывать номер' }}
    </label>
    <template v-if="current.enabled">
      <KitSelect
        label="Шрифт"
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
          Прописные буквы
        </label>
        <label class="check">
          <input
            type="checkbox"
            :checked="kit.printing.name.arc"
            @change="editName({ arc: !kit.printing.name.arc })"
          />
          По дуге
        </label>
      </template>
      <label v-if="area === 'name' || area === 'chest'" class="check">
        <input
          type="checkbox"
          :checked="ink === 'number'"
          @change="setInk(ink === 'number' ? kit.numberColor : 'number')"
        />
        Цвет номера на спине
      </label>
      <KitColor
        v-if="ink !== 'number'"
        label="Цвет печати"
        :colors="kit.colors"
        :value="ink"
        @change="setInk"
      />
      <KitRange
        label="Размер"
        :min="30"
        :max="160"
        :value="current.size"
        @change="edit({ size: $event })"
      />
      <KitRange
        label="Интервал"
        :min="0"
        :max="40"
        :value="current.spacing"
        @change="edit({ spacing: $event })"
      />
      <KitRange
        label="Толщина обводки"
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
          Контрастная обводка
        </label>
        <KitColor
          v-if="current.outlineColor !== 'auto'"
          label="Обводка"
          :colors="kit.colors"
          :value="current.outlineColor"
          @change="edit({ outlineColor: $event })"
        />
      </template>
      <KitRange
        label="По горизонтали"
        :min="-100"
        :max="100"
        :value="current.offsetX"
        @change="edit({ offsetX: $event })"
      />
      <KitRange
        label="По вертикали"
        :min="-100"
        :max="100"
        :value="current.offsetY"
        @change="edit({ offsetY: $event })"
      />
      <small
        >Размер ограничен полем печати. Смещение измеряется от центра до свободного края.</small
      >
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

<style scoped>
.lettering {
  padding-top: 12px;
}
</style>
