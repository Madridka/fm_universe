<script setup lang="ts">
import MenuLogo from '../menu/MenuLogo.vue'
import GameIcon from '../ui/GameIcon.vue'
import { pages } from '../../config/menuItems'
defineProps<{ title: string }>()
</script>
<template>
  <main class="page">
    <div class="page-inner">
      <header>
        <MenuLogo theme="tactics" />
        <RouterLink :to="{ name: 'menu' }"><GameIcon name="back" />{{ pages.menu }}</RouterLink>
      </header>
      <section class="content">
        <h1><slot name="icon" />{{ title }}</h1>
        <slot />
      </section>
    </div>
  </main>
</template>
<style scoped>
.page {
  height: 100%;
  overflow: auto;
  scrollbar-color: #485765 transparent;
  background: radial-gradient(ellipse at 60% -30%, #1c2a36, transparent 70%), #0e151d;
}
.page-inner {
  zoom: var(--ui-scale);
  padding: 0 clamp(16px, 4.2vw, 80px) 25px;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: clamp(18px, 3.2vh, 36px) 0;
}
a {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-size: 14px;
  text-decoration: none;
  color: #edf2f7;
  min-height: 32px;
}
a svg {
  font-size: 18px;
}
a:hover {
  color: var(--accent);
}
.wordmark {
  --logo-width: clamp(116px, 14vw, 178px);
  margin-top: 8px;
}
.content {
  width: min(1040px, 100%);
  margin: clamp(0px, 2vh, 32px) auto 0;
}
h1 {
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: clamp(24px, 2vw, 32px);
  font-weight: 620;
  letter-spacing: -0.03em;
  line-height: 1.2;
  margin: 0 0 20px;
}
@media (width < 460px) {
  header {
    flex-wrap: wrap;
  }
  a {
    font-size: 13px;
    gap: 5px;
  }
}
</style>
