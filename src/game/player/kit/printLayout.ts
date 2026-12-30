import type { KitBrandingElement, KitPrinting } from '@/game/player/kit/markings'

// Центры и границы областей в исходных координатах выкройки. Номер,
// надпись и логотипы остаются в пределах своих зон при любом масштабе.
export interface PrintArea {
  x: number
  y: number
  width: number
  height: number
}

/** Вписывает надпись в область печати. */
export const fitPrint = (
  area: PrintArea,
  width: number,
  height: number,
  { offsetX, offsetY }: { offsetX: number; offsetY: number },
) => {
  const scale = Math.min(1, area.width / width, area.height / height)
  const w = width * scale
  const h = height * scale
  return {
    x: area.x + ((area.width - w) * offsetX) / 200,
    y: area.y + ((area.height - h) * offsetY) / 200,
    width: w,
    height: h,
  }
}

/** Задаёт размещение спонсора на груди. */
export const chestSponsor = (branding: KitBrandingElement[]) => {
  return branding.some(b => b.enabled && b.id === 'main')
}

/** Выделяет области нанесения надписей. */
export const letteringAreas = (
  branding: KitBrandingElement[],
): Record<keyof KitPrinting, PrintArea> => {
  return {
    name: { x: 768, y: 108, width: 252, height: 60 },
    back: { x: 768, y: 269, width: 260, height: 250 },
    chest: chestSponsor(branding)
      ? { x: 256, y: 359, width: 218, height: 150 }
      : { x: 256, y: 278, width: 218, height: 192 },
    shorts: { x: 154, y: 714, width: 110, height: 92 },
  }
}

/** Вычисляет область логотипа. */
export const brandingArea = (
  { id, placement }: KitBrandingElement,
  branding: KitBrandingElement[],
): PrintArea => {
  const crest = branding.find(b => b.enabled && b.id === 'crest')?.placement
  if (placement === 'shorts') {
    if (id === 'shorts' && crest === 'shorts') return { x: 645, y: 626, width: 98, height: 56 }
    return { x: 648, y: 710, width: 100, height: 96 }
  }
  if (placement === 'main') return { x: 256, y: 228, width: 248, height: 92 }
  if (placement === 'back') return { x: 768, y: 426, width: 230, height: 52 }
  if (placement === 'leftSleeve' || placement === 'rightSleeve') {
    const shared = branding.some(b => b.enabled && b.id !== id && b.placement === placement)
    // Уровень от 245 мм и ниже оставлен капитанской повязке.
    return shared
      ? { x: 0, y: id === 'tournament' ? 143 : 210, width: 106, height: 56 }
      : { x: 0, y: 184, width: 106, height: 104 }
  }
  // Три малые позиции на груди. При переносе щита освобождаем его место.
  const technical = crest === 'rightChest' ? 'leftChest' : 'rightChest'
  const extra = crest === 'centerChest' ? 'leftChest' : 'centerChest'
  const spot = id === 'technical' ? technical : id === 'extra' ? extra : placement
  const x = spot === 'leftChest' ? 339 : spot === 'rightChest' ? 173 : 256
  return { x, y: 140, width: 72, height: 68 }
}
