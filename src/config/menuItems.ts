export type ModeName = 'quick-match' | 'career' | 'what-if' | 'evolutions'

export interface MenuItem {
  name: ModeName
  title: string
  description: string
  status: 'preview' | 'available' | 'disabled'
  features: string[]
}

export const modes: MenuItem[] = [
  {
    name: 'quick-match',
    title: 'Быстрый матч',
    status: 'preview',
    description:
      'Выберите команды, определите стартовые составы и проверьте свою тактику в отдельном матче.',
    features: [
      'Выбор команд, сезонов и формы',
      'Стартовые составы и скамейка запасных',
      'Тактические схемы и инструкции игрокам',
      'Тренерский режим и статистика матча',
    ],
  },
  {
    name: 'career',
    title: 'Карьера',
    status: 'preview',
    description: 'Выберите сезон, возглавьте клуб и создайте собственную футбольную историю.',
    features: [
      'Исторические сезоны и составы',
      'Выбор клуба и даты старта',
      'Управление командой и делегирование задач',
      'Самостоятельное развитие футбольного мира',
    ],
  },
  {
    name: 'what-if',
    title: 'А что, если?',
    status: 'preview',
    description: 'Измените ключевое событие прошлого и узнайте, каким мог стать футбол.',
    features: [
      'Сценарии из истории футбола',
      'Выбор поворотного события',
      'Развитие событий по новому пути',
      'Сравнение с реальными результатами',
    ],
  },
  {
    name: 'evolutions',
    title: 'Эволюции',
    status: 'preview',
    description:
      'Объедините команды разных эпох в одном турнире и определите сильнейшее поколение.',
    features: [
      'Исторические составы одного клуба',
      'Встречи команд из разных сезонов',
      'Турниры между поколениями',
    ],
  },
]

export type MenuSelection = ModeName | 'continue'
type MenuEntry = Pick<MenuItem, 'name' | 'title' | 'status'> & { id: MenuSelection }

// Идентификатор пункта не зависит от маршрута. «Продолжить» и новая
// игра смогут вести в один режим, сохраняя раздельный выбор в меню.
export function menuItems(resume?: ModeName): MenuEntry[] {
  const entries: MenuEntry[] = modes.map(({ name, title, status }) => ({
    id: name,
    name,
    title,
    status,
  }))
  if (resume)
    entries.unshift({ id: 'continue', name: resume, title: 'Продолжить', status: 'available' })
  return entries
}

export const pages = {
  menu: 'Главное меню',
  editor: 'Редактор',
  settings: 'Настройки',
  laboratory: 'Лаборатория',
  database: 'База футбольного мира',
}
export const ui = {
  help: 'Управление',
  fullscreen: 'На весь экран',
  windowed: 'Выйти из полноэкранного режима',
  preview: 'В разработке',
  features: 'Что появится в режиме',
  retry: 'Повторить',
  loading: 'Загрузка 3D-модуля',
  preparing: 'Подготовка стадиона и игроков',
  loadError: 'Не удалось загрузить 3D-модуль. Проверьте подключение и повторите попытку.',
  sceneError:
    'Не удалось запустить 3D-сцену. Проверьте поддержку WebGL 2 и аппаратное ускорение браузера.',
}
