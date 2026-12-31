import type { VisualProfiles } from '@/football/integration/playerVisuals'

/** Только явно заданные профили и комплекты. Остальное определяет генератор по ID. */
export const visualProfiles: VisualProfiles = {
  seeds: new Map<string, number>(),
  appearances: new Map(),
  equipment: new Map(),
  kits: new Map(),
}
