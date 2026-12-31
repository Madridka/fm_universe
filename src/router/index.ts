import { createRouter, createWebHashHistory } from 'vue-router'

import { modes, pages } from '@/config/menuItems'

import type { RouteRecordRaw } from 'vue-router'

/** Загружает представление сцены по требованию. */
const scene = () => import('@/views/SceneView.vue')
const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'menu',
    component: () => import('@/views/MainMenuView.vue'),
    meta: { title: pages.menu },
  },
  ...modes.map(mode => ({
    path: '/' + mode.name,
    name: mode.name,
    component: () => import('@/views/ModeView.vue'),
    props: { mode },
    meta: { title: mode.title },
  })),
  {
    path: '/settings',
    name: 'settings',
    component: () => import('@/views/SettingsView.vue'),
    meta: { title: pages.settings },
  },
  {
    path: '/football/players/:playerId?',
    name: 'football-players',
    component: () => import('@/views/football/PlayerProfileView.vue'),
    meta: { title: pages.database },
  },
  {
    path: '/laboratory/football-database',
    name: 'football-database',
    component: () => import('@/views/football/FootballDatabaseView.vue'),
    meta: { title: pages.database },
  },
  {
    path: '/laboratory/decisions',
    name: 'decision-lab',
    component: () => import('@/views/football/DecisionLab.vue'),
    meta: { title: pages.database },
  },
  {
    path: '/laboratory/football-database/attributes',
    name: 'player-attributes',
    component: () => import('@/views/football/PlayerAttributesView.vue'),
    meta: { title: pages.attributes },
  },
  ...(['editor', 'laboratory'] as const).map(mode => ({
    path: '/' + mode,
    name: mode,
    component: scene,
    props: { mode },
    meta: { scene: true, title: pages[mode] },
  })),
  { path: '/:pathMatch(.*)*', name: 'unknown', redirect: { name: 'menu' } },
]

export const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes,
})

/** Возвращает на предыдущую страницу или в меню. */
export const back = () => {
  if (router.options.history.state.back) router.back()
  else void router.replace({ name: 'menu' })
}
