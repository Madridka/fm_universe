import { expect, test } from 'bun:test'
import { createServer } from 'vite'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createI18n } from 'vue-i18n'

import ru from '@/locales/ru/attributes.json'

import type { Component } from 'vue'

test('Компонент оценки отображает интервал и скрывает число при словесной оценке', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
  })
  try {
    const module = await vite.ssrLoadModule('/src/components/football/profile/ScoreValue.vue')
    const component: Component = module.default
    /** Рендерит настоящий SFC с русским словарём, без браузера и WebGL. */
    const render = (value: object) => {
      const app = createSSRApp(component, { value, bar: true })
      app.use(createI18n({ legacy: false, locale: 'ru', messages: { ru: { attributes: ru } } }))
      return renderToString(app)
    }
    const interval = await render({ kind: 'range', min: 80, max: 90 })
    expect(interval).toContain('80–90')
    expect(interval).toContain('90%')
    expect(interval).toContain('#67dd91')
    const description = await render({ kind: 'description', labelKey: 'attributes.grades.good' })
    expect(description).toContain(ru.grades.good)
    expect(description).toContain('65%')
    const hidden = await render({ kind: 'hidden' })
    expect(hidden).not.toContain('width:')
  } finally {
    await vite.close()
  }
})

test('В профиле портрет выбран первым, модель подключается лениво и освобождает ресурсы', async () => {
  const root = 'src/components/football/profile/'
  const header = await Bun.file(root + 'PlayerProfileHeader.vue').text()
  const preview = await Bun.file(root + 'PlayerModelPreview.vue').text()
  expect(header).toContain('const model = ref(false)')
  expect(header).toContain("import('@/components/football/profile/PlayerModelPreview.vue')")
  expect(header).not.toContain("from 'three'")
  expect(preview).toContain('onBeforeUnmount(dispose)')
  expect(preview).toContain('cancelAnimationFrame(frame)')
  expect(preview).toContain('resources?.dispose()')
  expect(preview).toContain('renderer?.dispose()')
})
