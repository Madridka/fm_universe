<script setup lang="ts">
/** Редактирует имя, номер и позицию игрока. */

import { useI18n } from 'vue-i18n'

import KitSelect from '@/components/kit/KitSelect.vue'

import { shirtNumbers } from '@/game/player/appearance'

import type { PlayerData, PlayerIdentity } from '@/game/player/appearance'

const { t } = useI18n()

const props = defineProps<{ player: PlayerData }>()
const emit = defineEmits<{ change: [player: PlayerData] }>()
const positionLabels = {
  get auto() {
    return t('player.unspecified')
  },
  get goalkeeper() {
    return t('player.goalkeeper')
  },
  get defender() {
    return t('player.defender')
  },
  get midfielder() {
    return t('player.midfielder')
  },
  get forward() {
    return t('player.forward')
  },
}

/** Согласует состояние с текущими параметрами. */
const update = (changes: Partial<PlayerIdentity>) => {
  emit('change', { ...props.player, ...changes })
}

/** Меняет игровой номер. */
const changeNumber = (event: Event) => {
  const field = event.target as HTMLInputElement
  if (field.validity.valid && Number.isInteger(field.valueAsNumber)) {
    update({ number: field.valueAsNumber })
  } else field.value = String(props.player.number)
}
</script>

<template>
  <div class="row identity">
    <label>
      {{ t('player.firstName') }}
      <input
        :value="player.firstName"
        maxlength="32"
        @input="update({ firstName: ($event.target as HTMLInputElement).value })"
      />
    </label>
    <label>
      {{ t('player.lastName') }}
      <input
        :value="player.surname"
        maxlength="32"
        @input="update({ surname: ($event.target as HTMLInputElement).value })"
      />
    </label>
    <label>
      {{ t('player.number') }}
      <input
        type="number"
        :min="shirtNumbers.min"
        :max="shirtNumbers.max"
        required
        :value="player.number"
        @change="changeNumber"
      />
    </label>
  </div>
  <label>
    {{ t('player.shirtName') }}
    <input
      :value="player.shirtName"
      :placeholder="player.surname || t('player.sameAsLastName')"
      maxlength="32"
      @input="update({ shirtName: ($event.target as HTMLInputElement).value })"
    />
  </label>
  <KitSelect
    :label="t('player.position')"
    :value="player.position"
    :options="positionLabels"
    @change="update({ position: $event })"
  />
</template>

<style scoped>
.identity label {
  flex: 1;
}
.identity label:last-child {
  flex: 0 0 55px;
}
</style>
