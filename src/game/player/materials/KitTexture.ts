import { CanvasTexture, Color, MeshStandardMaterial, SRGBColorSpace } from 'three'
import type { PlayerAppearance, PlayerKit, WristbandType } from '../player.config'

// Персональный слой в исходных координатах 1024 × 1024. Верх занимает
// маска печати, правый нижний угол — палитра кожи, бутс и напульсников.
export const paintUV = {
  white: [928, 928],
  skin: [864, 864],
  left: [928, 864],
  right: [992, 864],
  leather: [864, 992],
  trim: [928, 992],
  panel: [992, 992],
} satisfies Record<string, [number, number]>

function paints({ skinTone, accessories }: PlayerAppearance) {
  const { wristbandLeft, wristbandRight, wristbandColor, bootsColor } = accessories
  const bands: Record<WristbandType, string> = {
    none: '#ffffff',
    white: '#f5f5f5',
    black: '#191919',
    colored: wristbandColor,
  }
  return {
    skin: skinTone,
    leather: bootsColor,
    left: bands[wristbandLeft],
    right: bands[wristbandRight],
  }
}

export function kitTextureKey({ shirtName, shirtNumber }: PlayerKit, appearance: PlayerAppearance) {
  return JSON.stringify([shirtName, shirtNumber, paints(appearance)])
}

export function createKitTexture(kit: PlayerKit, appearance: PlayerAppearance) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 768
  canvas.getContext('2d')!.scale(0.75, 0.75)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  updatePrint(texture, kit, appearance)
  return texture
}

export function updatePrint(
  texture: CanvasTexture,
  { shirtNumber, shirtName }: PlayerKit,
  appearance: PlayerAppearance,
) {
  const ctx = texture.image.getContext('2d')!
  ctx.clearRect(0, 0, 1024, 824)
  ctx.strokeStyle = '#000'
  ctx.fillStyle = '#fff'
  ctx.lineJoin = 'round'

  function lettering(text: string, x: number, y: number, w: number, h: number) {
    ctx.save()
    ctx.font = 'bold 160px Impact, "Arial Black", system-ui'
    ctx.letterSpacing = '9px'
    ctx.textBaseline = 'alphabetic'
    const metrics = ctx.measureText(text)
    ctx.translate(x, y + h)
    ctx.scale(w / metrics.width, h / (metrics.actualBoundingBoxAscent || 116))
    ctx.lineWidth = h < 50 ? 10 : 6
    ctx.strokeText(text, -metrics.width / 2, 0)
    ctx.fillText(text, -metrics.width / 2, 0)
    ctx.restore()
  }

  function number(x: number, y: number, h: number) {
    const text = String(shirtNumber)
    const w = h * (text.length === 1 ? 0.57 : 1.04)
    if (text !== '7') {
      lettering(text, x, y, w, h)
      return
    }
    // Угловатая семёрка с короткой засечкой на перекладине.
    ctx.save()
    ctx.translate(x - w / 2, y)
    ctx.scale(w, h)
    ctx.lineWidth = 0.046
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(1, 0)
    ctx.lineTo(1, 0.18)
    ctx.lineTo(0.47, 1)
    ctx.lineTo(0.12, 1)
    ctx.lineTo(0.69, 0.17)
    ctx.lineTo(0.28, 0.17)
    ctx.lineTo(0.28, 0.26)
    ctx.lineTo(0, 0.26)
    ctx.closePath()
    ctx.stroke()
    ctx.fill()
    ctx.restore()
  }

  const name = shirtName.trim().toUpperCase()
  if (name) lettering(name, 768, 89, Math.min(246, name.length * 33), 41)
  number(768, 149, 232)
  number(256, 210, 136)
  // Даже широкая кромка заканчивается ниже печати на штанине.
  number(158, 681, 77)
  updateKitColors(texture, appearance)
}

export function updateKitColors(texture: CanvasTexture, appearance: PlayerAppearance) {
  const ctx = texture.image.getContext('2d')!
  const colors = paints(appearance)
  const highlight = new Color(0x8992a2)
  const palette = {
    ...colors,
    trim: '#' + new Color(colors.leather).lerp(highlight, 0.09).getHexString(),
    panel: '#' + new Color(colors.leather).lerp(highlight, 0.25).getHexString(),
  }
  for (const zone of Object.keys(palette) as (keyof typeof palette)[]) {
    const [u, v] = paintUV[zone]
    ctx.fillStyle = palette[zone]
    ctx.fillRect(u - 32, v - 32, 64, 64)
  }
  texture.needsUpdate = true
}

// Оба слоя смешиваются в линейном пространстве до расчёта освещения
// и затенения складок. Белая часть маски — номер, чёрная — обводка.
// Цвета печати передаются отдельно, без перерисовки масок всей команды.
export class KitMaterial extends MeshStandardMaterial {
  private shirtInk = new Color()
  private shortsInk = new Color()

  constructor(
    map: CanvasTexture,
    readonly print: CanvasTexture,
    wireframe: boolean,
  ) {
    super({ map, vertexColors: true, roughness: 0.88, flatShading: true, wireframe })
    this.defines = { ...this.defines, USE_UV: '' }
  }

  setInk(shirt: string, shorts: string) {
    this.shirtInk.set(shirt)
    this.shortsInk.set(shorts)
  }

  override onBeforeCompile(shader: Parameters<MeshStandardMaterial['onBeforeCompile']>[0]) {
    shader.uniforms.playerPrint = { value: this.print }
    shader.uniforms.shirtInk = { value: this.shirtInk }
    shader.uniforms.shortsInk = { value: this.shortsInk }
    shader.fragmentShader =
      `
      uniform sampler2D playerPrint;
      uniform vec3 shirtInk;
      uniform vec3 shortsInk;
    ` +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec4 layer = texture2D(playerPrint, vUv);
      if (vUv.y > 0.19) {
        vec3 ink = vUv.y > 0.5 ? shirtInk : shortsInk;
        float lightness = dot(ink, vec3(0.2126, 0.7152, 0.0722));
        vec3 edge = lightness > 0.18 ? vec3(0.006) : vec3(0.93);
        layer.rgb = mix(edge, ink, layer.r);
      }
      diffuseColor.rgb = mix(diffuseColor.rgb, layer.rgb, layer.a);
    `,
      )
  }
}
