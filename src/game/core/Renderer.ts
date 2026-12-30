import { NeutralToneMapping, PCFShadowMap, SRGBColorSpace, WebGLRenderer } from 'three'

import { lighting } from '@/game/config/lighting.config'

/** Настраивает WebGL с учётом качества. */
export const createRenderer = (antialias = true) => {
  const renderer = new WebGLRenderer({ antialias, powerPreference: 'high-performance' })
  renderer.outputColorSpace = SRGBColorSpace
  renderer.toneMapping = NeutralToneMapping
  renderer.toneMappingExposure = lighting.exposure
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  // Карта обновляется при смене позы. Дыхание меньше текселя карты теней.
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  renderer.domElement.setAttribute(
    'aria-label',
    'FM Universe — футбольный стадион, управление по H',
  )
  return renderer
}
