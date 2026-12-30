import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import { build } from 'vite'

const root = resolve(import.meta.dir, '..')
const target = join(root, 'screenshots', 'player')
const shots = [
  'broadcast',
  'front',
  'angle',
  'side',
  'back',
  'head',
  'boots',
  'skeleton',
  'joints',
  'team',
]
const browser = [
  Bun.env.CHROME_PATH,
  Bun.which('google-chrome'),
  Bun.which('chromium'),
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((path): path is string => !!path && existsSync(path))

if (!browser) throw new Error('Для снимков требуется Chrome, Chromium или Edge.')

const scratch = await mkdtemp(join(tmpdir(), 'fm-gallery-'))
try {
  // Упаковываем только модуль съёмки. Не поднимаем сервер и не меняем dist.
  await build({
    root,
    configFile: false,
    resolve: { alias: { '@': join(root, 'src') } },
    publicDir: false,
    logLevel: 'error',
    build: {
      outDir: scratch,
      emptyOutDir: false,
      minify: false,
      lib: {
        entry: join(import.meta.dir, 'player-gallery.ts'),
        name: 'PlayerGallery',
        formats: ['iife'],
        fileName: () => 'gallery.js',
      },
    },
  })
  const html = join(scratch, 'gallery.html')
  await Bun.write(
    html,
    '<!doctype html><meta charset="utf-8"><body><script src="gallery.js"></script>',
  )
  const proc = Bun.spawn(
    [
      browser,
      '--headless',
      '--no-first-run',
      '--no-default-browser-check',
      '--user-data-dir=' + join(scratch, 'profile'),
      '--dump-dom',
      pathToFileURL(html).href,
    ],
    { stdout: 'pipe', stderr: 'inherit' },
  )
  const timeout = setTimeout(() => proc.kill(), 120_000)
  let dom: string
  try {
    dom = await new Response(proc.stdout).text()
    if (await proc.exited) throw new Error('Браузер завершился до сохранения кадров.')
  } finally {
    clearTimeout(timeout)
  }
  const payload = dom.match(/<pre id="gallery">([^<]+)<\/pre>/)?.[1]
  if (!payload) throw new Error(dom.match(/<pre id="error">([^<]+)/)?.[1] ?? 'Нет кадров WebGL.')
  const frames = JSON.parse(payload) as Record<string, string>
  // Проверяем всю серию до первой записи. Имена определяет только этот список.
  const images = shots.map(name => {
    const data = frames[name]?.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/)?.[1]
    if (!data) throw new Error('Отсутствует кадр ' + name)
    const bytes = Buffer.from(data, 'base64')
    if (
      bytes.length < 50_000 ||
      bytes.readUInt16BE() !== 0xffd8 ||
      bytes.readUInt16BE(bytes.length - 2) !== 0xffd9
    ) {
      throw new Error('Некорректный JPEG ' + name)
    }
    return { name, bytes }
  })
  await mkdir(target, { recursive: true })
  for (const { name, bytes } of images) {
    const path = join(target, name + '.jpg')
    const temp = path + '.' + crypto.randomUUID() + '.tmp'
    try {
      await Bun.write(temp, bytes)
      await rename(temp, path)
    } finally {
      await rm(temp, { force: true })
    }
  }
} finally {
  if (dirname(scratch) === resolve(tmpdir())) {
    await rm(scratch, { recursive: true, force: true, maxRetries: 3 })
  }
}
