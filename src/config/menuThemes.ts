import controlsRu from '@/locales/ru/controls.json'
import menuRu from '@/locales/ru/menu.json'

export type MainMenuTheme = 'retro' | 'panorama' | 'tactics'

/** Настройки фона, ориентации и миниатюры выбранной темы. */
export interface MainMenuThemeConfig {
  id: MainMenuTheme
  title: string
  description: string
  preview: string
  background: string
  orientation: 'horizontal' | 'vertical'
}

/** Связывает тему с фоном и миниатюрой. */
const theme = (
  id: MainMenuTheme,
  title: string,
  description: string,
  orientation: MainMenuThemeConfig['orientation'],
): MainMenuThemeConfig => {
  return {
    id,
    title,
    description,
    orientation,
    preview: new URL(`../assets/menu/${id}/preview.webp`, import.meta.url).href,
    background: new URL(`../assets/menu/${id}/background.webp`, import.meta.url).href,
  }
}

export const menuThemes = [
  theme('retro', menuRu.retro, menuRu.theVintageFeelOfClassicFootball, 'vertical'),
  theme('panorama', menuRu.panorama, menuRu.aStadiumBathedInTheLight, 'horizontal'),
  theme('tactics', menuRu.tacticsBoard, controlsRu.aClassicCoachingBoardWithA, 'vertical'),
]
