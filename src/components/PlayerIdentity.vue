<script setup lang="ts">
import { shirtNumbers, type PlayerData, type PlayerIdentity } from '../game/player/appearance'
import KitSelect from './kit/KitSelect.vue'

const props = defineProps<{ player: PlayerData }>()
const emit = defineEmits<{ change: [player: PlayerData] }>()
const positionLabels = {
  auto: 'Не задана',
  goalkeeper: 'Вратарь',
  defender: 'Защитник',
  midfielder: 'Полузащитник',
  forward: 'Нападающий',
}

function update(changes: Partial<PlayerIdentity>) {
  emit('change', { ...props.player, ...changes })
}

function changeNumber(event: Event) {
  const field = event.target as HTMLInputElement
  if (field.validity.valid && Number.isInteger(field.valueAsNumber)) {
    update({ number: field.valueAsNumber })
  } else field.value = String(props.player.number)
}
</script>

<template>
  <div class="row identity">
    <label>
      Имя
      <input
        :value="player.firstName"
        maxlength="32"
        @input="update({ firstName: ($event.target as HTMLInputElement).value })"
      />
    </label>
    <label>
      Фамилия
      <input
        :value="player.surname"
        maxlength="32"
        @input="update({ surname: ($event.target as HTMLInputElement).value })"
      />
    </label>
    <label>
      Номер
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
    Имя на футболке
    <input
      :value="player.shirtName"
      :placeholder="player.surname || 'Как в поле «Фамилия»'"
      maxlength="32"
      @input="update({ shirtName: ($event.target as HTMLInputElement).value })"
    />
  </label>
  <KitSelect
    label="Позиция"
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
