<script setup lang="ts">
/** Показывает пояснение при наведении или фокусе поверх прокручиваемой панели. */
import { onBeforeUnmount, ref, useId } from 'vue'

defineProps<{ text: string }>()
const id = useId()
const location = ref<{ top: string; left: string }>()

/** Убирает подсказку и отписывается от прокрутки до следующего открытия. */
const hide = () => {
  location.value = undefined
  window.removeEventListener('scroll', hide, true)
}
/** Располагает пояснение в свободной части окна в экранных пикселях. */
const show = (event: Event) => {
  if (!(event.currentTarget instanceof HTMLElement)) return
  const { left, top, bottom } = event.currentTarget.getBoundingClientRect()
  location.value = {
    left: Math.max(8, Math.min(left, window.innerWidth - 332)) + 'px',
    top: (bottom + 140 < window.innerHeight ? bottom + 5 : top - 130) + 'px',
  }
  window.addEventListener('scroll', hide, true)
}
onBeforeUnmount(hide)
</script>
<template>
  <span
    :aria-describedby="id"
    tabindex="0"
    class="tw:cursor-help tw:underline tw:decoration-dotted tw:underline-offset-4"
    @mouseenter="show"
    @mouseleave="hide"
    @focus="show"
    @blur="hide"
    @keydown.esc.stop.prevent="hide"
  >
    <slot />
    <span
      v-show="location"
      :id="id"
      role="tooltip"
      :style="location"
      class="tw:pointer-events-none tw:fixed tw:z-50 tw:box-border tw:w-[320px] tw:rounded-md tw:border tw:border-solid tw:border-cyan-400 tw:bg-slate-900 tw:p-3 tw:text-left tw:text-sm tw:font-normal tw:whitespace-normal tw:text-slate-100 tw:shadow-xl"
      >{{ text }}</span
    >
  </span>
</template>
