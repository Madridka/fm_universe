import animationRu from '@/locales/ru/animation.json'
import attributeEditorRu from '@/locales/ru/attributeEditor.json'
import laboratoryRu from '@/locales/ru/laboratory.json'
import menuRu from '@/locales/ru/menu.json'

export type ModeName = 'quick-match' | 'career' | 'what-if' | 'evolutions'

/** Данные игрового режима для меню, маршрута и страницы описания. */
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
    title: menuRu.quickMatch,
    status: 'preview',
    description: menuRu.pickTeamsAndStartingLineUps,
    features: [
      menuRu.teamsSeasonsAndKits,
      menuRu.startingLineUpsAndSubstitutes,
      menuRu.formationsAndPlayerInstructions,
      menuRu.managerModeAndMatchStatistics,
    ],
  },
  {
    name: 'career',
    title: menuRu.career,
    status: 'preview',
    description: menuRu.pickASeasonTakeChargeOf,
    features: [
      menuRu.historicalSeasonsAndSquads,
      menuRu.clubAndStartDateSelection,
      menuRu.teamManagementAndDelegation,
      menuRu.independentFootballWorldSimulation,
    ],
  },
  {
    name: 'what-if',
    title: menuRu.whatIf,
    status: 'preview',
    description: menuRu.changeAKeyEventInThe,
    features: [
      menuRu.scenariosFromFootballHistory,
      menuRu.chooseATurningPoint,
      menuRu.exploreAnAlternativeTimeline,
      menuRu.compareWithRealResults,
    ],
  },
  {
    name: 'evolutions',
    title: menuRu.evolutions,
    status: 'preview',
    description: menuRu.bringTeamsFromDifferentErasTogether,
    features: [
      menuRu.historicalSquadsOfOneClub,
      menuRu.matchesBetweenDifferentSeasons,
      menuRu.intergenerationalTournaments,
    ],
  },
]

export type MenuSelection = ModeName | 'continue'
type MenuEntry = Pick<MenuItem, 'name' | 'title' | 'status'> & { id: MenuSelection }

// Идентификатор пункта не зависит от маршрута. «Продолжить» и новая
// игра смогут вести в один режим, сохраняя раздельный выбор в меню.
/** Формирует меню с отдельным пунктом продолжения при наличии сохранения. */
export const menuItems = (resume?: ModeName): MenuEntry[] => {
  const entries: MenuEntry[] = modes.map(({ name, title, status }) => ({
    id: name,
    name,
    title,
    status,
  }))
  if (resume)
    entries.unshift({
      id: 'continue',
      name: resume,
      title: animationRu.continue,
      status: 'available',
    })
  return entries
}

export const pages = {
  menu: menuRu.mainMenu,
  editor: menuRu.editor,
  settings: menuRu.settings,
  laboratory: menuRu.laboratory,
  database: menuRu.footballWorldDatabase,
  attributes: attributeEditorRu.title,
}
export const ui = {
  help: laboratoryRu.controls,
  fullscreen: menuRu.fullscreen,
  windowed: menuRu.exitFullscreen,
  preview: menuRu.inDevelopment,
  features: menuRu.upcomingFeatures,
  retry: menuRu.retry,
  loading: menuRu.loading3dModule,
  preparing: menuRu.preparingStadiumAndPlayers,
  loadError: menuRu.couldNotLoadThe3dModule,
  sceneError: menuRu.couldNotStartThe3dScene,
}
