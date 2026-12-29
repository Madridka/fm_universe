export type MainMenuTheme = 'retro' | 'panorama' | 'tactics'

export interface MainMenuThemeConfig {
  id: MainMenuTheme
  title: string
  description: string
  preview: string
  background: string
  orientation: 'horizontal' | 'vertical'
}

function theme(
  id: MainMenuTheme,
  title: string,
  description: string,
  orientation: MainMenuThemeConfig['orientation'],
): MainMenuThemeConfig {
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
  theme('retro', 'Ретро', 'Винтажная атмосфера классического футбола.', 'vertical'),
  theme('panorama', 'Панорама', 'Вид на стадион в лучах заходящего солнца.', 'horizontal'),
  theme('tactics', 'Доска', 'Классическая тренерская доска и тактическая схема.', 'vertical'),
]
