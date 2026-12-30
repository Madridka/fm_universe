import { defineStore } from 'pinia'
import { ref } from 'vue'

/** Общее окно справки закрывается при переходе между страницами. */
export const useInterfaceStore = defineStore('interface', () => {
  const help = ref(false)
  return { help }
})
