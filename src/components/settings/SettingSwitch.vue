<script setup lang="ts">
const enabled = defineModel<boolean>({ required: true })
</script>

<template>
  <button class="row" role="switch" :aria-checked="enabled" @click="enabled = !enabled">
    <slot />
    <span class="track" aria-hidden="true"></span>
  </button>
</template>

<style scoped>
button {
  border: none;
  background: none;
  cursor: pointer;
  color: inherit;
  text-align: left;
  font: inherit;
}
.track {
  display: flex;
  align-items: center;
  flex: 0 0 36px;
  height: 20px;
  border-radius: 12px;
  background: #435161;
}
.track::after {
  content: '';
  width: 14px;
  height: 14px;
  margin-left: 3px;
  border-radius: 50%;
  background: white;
  transition: transform 150ms ease;
}
[aria-checked='true'] .track {
  background: var(--accent);
}
[aria-checked='true'] .track::after {
  transform: translateX(16px);
  background: #10191e;
}
</style>
