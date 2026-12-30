import { CanvasTexture, Color, MeshStandardMaterial, SRGBColorSpace } from 'three'

import { resolveColor } from '@/game/player/kit/config'
import { drawLettering } from '@/game/player/kit/lettering'
import { chestSponsor } from '@/game/player/kit/printLayout'
import { paletteKey, updateKitColors } from '@/game/player/materials/PlayerPalette'

import type { FootballKitConfig } from '@/game/player/kit/config'
import type { PrintStyle } from '@/game/player/kit/markings'
import type { PlayerAppearance, PlayerKit } from '@/game/player/player.config'

/** Изменяет параметры нанесения номера и имени. */
export const updatePrint = (
  texture: CanvasTexture,
  kit: PlayerKit,
  appearance: PlayerAppearance,
) => {
  const ctx = texture.image.getContext('2d')!
  ctx.clearRect(0, 0, 1024, 824)
  drawLettering(ctx, kit)
  updateKitColors(texture, appearance, kit)
}

export { paintUV, updateKitColors } from '@/game/player/materials/PlayerPalette'

/** Строит ключ кеша текстуры формы. */
export const kitTextureKey = (kit: PlayerKit, appearance: PlayerAppearance) => {
  const { printing, branding } = kit.design
  const masks = [printing.back, printing.chest, printing.shorts, printing.name].map(
    ({ enabled, font, outline, size, offsetX, offsetY, spacing }: PrintStyle) => [
      enabled,
      font,
      outline,
      size,
      offsetX,
      offsetY,
      spacing,
    ],
  )
  return JSON.stringify([
    kit.shirtName,
    kit.shirtNumber,
    masks,
    printing.name.uppercase,
    printing.name.arc,
    chestSponsor(branding),
    paletteKey(appearance, kit),
  ])
}

/** Создаёт атлас элементов экипировки. */
export const createKitTexture = (kit: PlayerKit, appearance: PlayerAppearance) => {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  updatePrint(texture, kit, appearance)
  return texture
}

/** Собирает палитру печати. */
const inkColors = ({ colors, numberColor, shortsNumberColor, printing }: FootballKitConfig) => {
  const { back, chest, shorts, name } = printing
  const fills = [
    numberColor,
    chest.color === 'number' ? numberColor : chest.color,
    shortsNumberColor,
    name.color === 'number' ? numberColor : name.color,
  ]
  return [back, chest, shorts, name].map(({ outlineColor }, i) => ({
    ink: resolveColor(colors, fills[i]),
    edge: outlineColor === 'auto' ? null : resolveColor(colors, outlineColor),
  }))
}

/** Строит ключ кеша печати. */
export const inkKey = (design: FootballKitConfig) => {
  return JSON.stringify(inkColors(design))
}

// Оба слоя смешиваются в линейном пространстве до расчёта освещения
// и затенения складок. Белая часть маски — символ, чёрная — обводка.
// Цвета печати передаются отдельно, без перерисовки масок всей команды.
export class KitMaterial extends MeshStandardMaterial {
  private inks = Array.from({ length: 4 }, () => new Color())
  private edges = Array.from({ length: 4 }, () => new Color())

  constructor(
    map: CanvasTexture,
    readonly print: CanvasTexture,
    wireframe: boolean,
  ) {
    super({ map, vertexColors: true, roughness: 0.88, flatShading: true, wireframe })
    this.defines = { ...this.defines, USE_UV: '' }
  }

  /** Обновляет цвет печати. */
  setInk(design: FootballKitConfig) {
    inkColors(design).forEach(({ ink, edge }, i) => {
      const { r, g, b } = this.inks[i].set(ink)
      const luminance = r * 0.2126 + g * 0.7152 + b * 0.0722
      this.edges[i].set(edge ?? (luminance > 0.18 ? '#121212' : '#f7f7f7'))
    })
  }

  /** Дополняет шейдер перед компиляцией Three.js. */
  override onBeforeCompile(shader: Parameters<MeshStandardMaterial['onBeforeCompile']>[0]) {
    shader.uniforms.playerPrint = { value: this.print }
    shader.uniforms.inks = { value: this.inks }
    shader.uniforms.edges = { value: this.edges }
    shader.fragmentShader =
      `
      uniform sampler2D playerPrint;
      uniform vec3 inks[4];
      uniform vec3 edges[4];
    ` +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec4 layer = texture2D(playerPrint, vUv);
      if (vUv.y > 0.19) {
        int area = vUv.y < 0.5 ? 2 : (vUv.x < 0.5 ? 1 : (vUv.y > 1.0 - 141.0 / 1024.0 ? 3 : 0));
        layer.rgb = mix(edges[area], inks[area], layer.r);
      }
      diffuseColor.rgb = mix(diffuseColor.rgb, layer.rgb, layer.a);
    `,
      )
  }
}
