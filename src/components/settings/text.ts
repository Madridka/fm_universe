import { i18n } from '@/i18n'

export const settingsText = {
  get title() {
    return i18n.global.t('menu.settings')
  },
  tabs: {
    get interface() {
      return i18n.global.t('settings.interface')
    },
    get graphics() {
      return i18n.global.t('settings.graphics')
    },
    get controls() {
      return i18n.global.t('laboratory.controls')
    },
    get developer() {
      return i18n.global.t('settings.advanced')
    },
  },
  get themes() {
    return i18n.global.t('settings.mainMenuTheme')
  },
  get preview() {
    return i18n.global.t('settings.preview')
  },
  get closePreview() {
    return i18n.global.t('settings.closePreview')
  },
  interface: {
    get scale() {
      return i18n.global.t('settings.interfaceScale')
    },
    get showHints() {
      return i18n.global.t('settings.showHints')
    },
    get reducedMotion() {
      return i18n.global.t('settings.reduceInterfaceMotion')
    },
    get fullscreen() {
      return i18n.global.t('settings.fullscreenMode')
    },
    get unsupported() {
      return i18n.global.t('settings.unavailable')
    },
    get showFps() {
      return i18n.global.t('settings.fpsCounterIn3dScenes')
    },
  },
  graphics: {
    get title() {
      return i18n.global.t('settings.image')
    },
    get scale() {
      return i18n.global.t('settings.renderScale')
    },
    get pixelRatioLimit() {
      return i18n.global.t('settings.pixelRatioLimit')
    },
    get antialias() {
      return i18n.global.t('settings.antialiasing')
    },
    get shadows() {
      return i18n.global.t('settings.shadows')
    },
    get shadowResolution() {
      return i18n.global.t('settings.shadowResolution')
    },
    get stadium() {
      return i18n.global.t('settings.stadium')
    },
    get audience() {
      return i18n.global.t('settings.crowd')
    },
    get animateAudience() {
      return i18n.global.t('settings.animateCrowd')
    },
    get boards() {
      return i18n.global.t('laboratory.advertisingBoards')
    },
    get animateBoards() {
      return i18n.global.t('settings.animateAdvertisingBoards')
    },
  },
  developer: {
    get title() {
      return i18n.global.t('settings.tools')
    },
    get showTools() {
      return i18n.global.t('settings.showDeveloperTools')
    },
    get laboratory() {
      return i18n.global.t('settings.openLaboratory')
    },
    get version() {
      return i18n.global.t('settings.applicationVersion')
    },
  },
  reset: {
    get interface() {
      return i18n.global.t('settings.resetInterfaceSettings')
    },
    get graphics() {
      return i18n.global.t('settings.resetGraphicsSettings')
    },
    get all() {
      return i18n.global.t('settings.restoreDefaults')
    },
    get message() {
      return i18n.global.t('settings.savedKitsAndUploadedImagesWill')
    },
    get confirm() {
      return i18n.global.t('settings.restore')
    },
    get cancel() {
      return i18n.global.t('editor.cancel')
    },
  },
  get storageError() {
    return i18n.global.t('settings.browserStorageUnavailableChangesLastUntil')
  },
}
