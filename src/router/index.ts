import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import { modes, pages } from '../config/menuItems'

const scene = () => import('../views/SceneView.vue')
const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'menu',
    component: () => import('../views/MainMenuView.vue'),
    meta: { title: pages.menu },
  },
  ...modes.map((mode) => ({
    path: '/' + mode.name,
    name: mode.name,
    component: () => import('../views/ModeView.vue'),
    props: { mode },
    meta: { title: mode.title },
  })),
  {
    path: '/settings',
    name: 'settings',
    component: () => import('../views/SettingsView.vue'),
    meta: { title: pages.settings },
  },
  {
    path: '/laboratory/football-database',
    name: 'football-database',
    component: () => import('../views/football/FootballDatabaseView.vue'),
    meta: { title: pages.database },
  },
  ...(['editor', 'laboratory'] as const).map((mode) => ({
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

router.afterEach((to) => {
  document.title = to.name === 'menu' ? 'FM Universe' : to.meta.title + ' — FM Universe'
})

export function back() {
  if (router.options.history.state.back) router.back()
  else void router.replace({ name: 'menu' })
}
