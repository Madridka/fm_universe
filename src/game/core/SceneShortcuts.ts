import { testCameraNames } from '../config/camera.config'
import { helpKey, type Gesture, type Shortcut } from './Shortcuts'

type Binding = Omit<Shortcut, 'action'>

// Описания доступны в настройках без импорта движка и создания сцены.
export const sceneKeys = {
  help: helpKey,
  closeHelp: {
    code: 'Escape',
    category: 'Общие',
    label: 'Назад',
    description: 'Закрыть справку. Вне панелей — вернуться к предыдущей странице',
    context: 'help',
  },
  hide: {
    code: 'KeyU',
    category: 'Общие',
    label: 'Интерфейс',
    description: 'Скрыть или вернуть панели',
  },
  fullscreen: {
    code: 'KeyF',
    category: 'Общие',
    label: 'На весь экран',
    description: 'Войти или выйти из режима',
  },
  face: {
    code: 'KeyC',
    category: 'Камера',
    label: 'Лицо',
    description: 'Приблизить выбранного игрока',
  },
  turn: {
    code: 'KeyX',
    category: 'Персонаж',
    label: 'Разворот',
    description: 'Повернуть игрока на 180°',
  },
  reset: {
    code: 'KeyR',
    category: 'Камера',
    label: 'Сброс',
    description: 'Вернуть исходный ракурс камеры',
  },
  rotate: {
    gesture: 'ЛКМ',
    category: 'Камера',
    label: 'Вращение',
    description: 'Тяните мышью или одним пальцем',
  },
  pan: {
    gesture: 'ПКМ',
    category: 'Камера',
    label: 'Перенос',
    description: 'Сместить центр обзора',
  },
  zoom: {
    gesture: 'Колесо',
    category: 'Камера',
    label: 'Масштаб',
    description: 'Приблизить или отдалить',
  },
  touch: {
    gesture: '2 пальца',
    category: 'Камера',
    label: 'Жесты',
    description: 'Масштаб и перенос',
  },
  editor: {
    code: 'KeyE',
    category: 'Персонаж',
    label: 'Редактор',
    description: 'Внешность, экипировка и анимации',
  },
  previous: {
    code: 'ArrowLeft',
    category: 'Персонаж',
    label: 'Предыдущий',
    description: 'Выбрать игрока слева',
  },
  next: {
    code: 'ArrowRight',
    category: 'Персонаж',
    label: 'Следующий',
    description: 'Выбрать игрока справа',
  },
  select: {
    gesture: 'ЛКМ',
    category: 'Персонаж',
    label: 'Выбор игрока',
    description: 'Нажмите на фигуру в ряду',
  },
  player: {
    code: 'KeyG',
    category: 'Персонаж',
    label: 'Случайный игрок',
    description: 'Обновить внешность выбранного',
  },
  team: {
    code: 'KeyG',
    shift: true,
    category: 'Персонаж',
    label: 'Случайный состав',
    description: 'Обновить внешность всех',
  },
  kit: {
    code: 'KeyK',
    category: 'Экипировка',
    label: 'Случайная форма',
    description: 'Сменить рисунок и цвета',
  },
  colors: {
    code: 'KeyK',
    shift: true,
    category: 'Экипировка',
    label: 'Случайные цвета',
    description: 'Сохранить текущий рисунок',
  },
  role: {
    code: 'KeyO',
    category: 'Экипировка',
    label: 'Роль',
    description: 'Полевой игрок или вратарь',
  },
  sleeves: {
    code: 'KeyL',
    category: 'Экипировка',
    label: 'Рукава',
    description: 'Короткие или длинные',
  },
  enter: {
    code: 'Enter',
    category: 'Редактор',
    label: 'Завершить ввод',
    description: 'В однострочном поле',
    context: 'editor',
  },
  closeEditor: {
    code: 'Escape',
    category: 'Редактор',
    label: 'Закрыть редактор',
    description: 'Когда фокус внутри панели',
    context: 'editor',
  },
  monitor: {
    code: 'KeyH',
    shift: true,
    category: 'Диагностика',
    label: 'Производительность',
    context: 'global',
    description: 'Монитор, слои сцены и тесты',
  },
  test: {
    code: 'KeyM',
    category: 'Диагностика',
    label: 'Нагрузочная сцена',
    description: 'Войти в нагрузочную сцену',
  },
  skeleton: {
    code: 'KeyB',
    category: 'Диагностика',
    label: 'Скелет',
    description: 'Кости и суставы',
  },
  mesh: { code: 'KeyV', category: 'Диагностика', label: 'Сетка', description: 'Каркас модели' },
  bind: {
    code: 'KeyT',
    category: 'Диагностика',
    label: 'Привязка',
    description: 'Исходная поза скелета',
  },
  joints: {
    code: 'KeyJ',
    category: 'Диагностика',
    label: 'Суставы',
    description: 'Проверочная поза',
  },
} satisfies Record<string, Binding | Gesture>

export const sceneCameras = [
  ['Broadcast', 'Телевизионный план'],
  ['Tactical', 'Всё поле сверху'],
  ['Behind Goal', 'Из-за ворот'],
  ['Corner', 'От углового флажка'],
  ['Free', 'Свободный осмотр'],
  ['Player Preview', 'Игрок в полный рост'],
  ['Team Preview', 'Команда в один ряд'],
].map(([label, description], i): Binding => ({
  code: 'Digit' + (i + 1),
  label,
  description,
  category: 'Камера',
}))

const testDescriptions = [
  'Центр поля',
  'Всё поле сверху',
  'Стадион целиком',
  'С уровня поля',
  'Свободный осмотр',
  'Первый игрок',
  'Все 22 в кадре',
]
export const testCameras = testCameraNames.map((label, i): Binding => ({
  code: 'Digit' + (i + 1),
  label,
  description: testDescriptions[i],
  category: 'Лаборатория',
}))
