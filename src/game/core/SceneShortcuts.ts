import { testCameraNames } from '@/game/config/camera.config'
import { helpKey } from '@/game/core/Shortcuts'

import animationRu from '@/locales/ru/animation.json'
import controlsRu from '@/locales/ru/controls.json'
import editorRu from '@/locales/ru/editor.json'
import equipmentRu from '@/locales/ru/equipment.json'
import laboratoryRu from '@/locales/ru/laboratory.json'
import menuRu from '@/locales/ru/menu.json'
import settingsRu from '@/locales/ru/settings.json'

import type { Gesture, Shortcut } from '@/game/core/Shortcuts'

type Binding = Omit<Shortcut, 'action'>

// Описания доступны в настройках без импорта движка и создания сцены.
export const sceneKeys = {
  help: helpKey,
  closeHelp: {
    code: 'Escape',
    category: 'Общие',
    label: laboratoryRu.back,
    description: controlsRu.closeHelpOutsidePanelsGoBack,
    context: 'help',
  },
  hide: {
    code: 'KeyU',
    category: 'Общие',
    label: settingsRu.interface,
    description: controlsRu.hideOrRestorePanels,
  },
  fullscreen: {
    code: 'KeyF',
    category: 'Общие',
    label: menuRu.fullscreen,
    description: controlsRu.enterOrExitMode,
  },
  face: {
    code: 'KeyC',
    category: 'Камера',
    label: editorRu.face,
    description: controlsRu.zoomInOnSelectedPlayer,
  },
  turn: {
    code: 'KeyX',
    category: 'Персонаж',
    label: controlsRu.turnAround,
    description: controlsRu.rotatePlayerBy180,
  },
  reset: {
    code: 'KeyR',
    category: 'Камера',
    label: animationRu.reset,
    description: controlsRu.restoreInitialCameraAngle,
  },
  rotate: {
    gesture: controlsRu.lmb,
    category: 'Камера',
    label: controlsRu.rotate,
    description: controlsRu.dragWithMouseOrOneFinger,
  },
  pan: {
    gesture: controlsRu.rmb,
    category: 'Камера',
    label: controlsRu.pan,
    description: controlsRu.moveTheCentreOfView,
  },
  zoom: {
    gesture: controlsRu.wheel,
    category: 'Камера',
    label: controlsRu.zoom,
    description: controlsRu.zoomInOrOut,
  },
  touch: {
    gesture: controlsRu.value2Fingers,
    category: 'Камера',
    label: controlsRu.gestures,
    description: controlsRu.zoomAndPan,
  },
  editor: {
    code: 'KeyE',
    category: 'Персонаж',
    label: menuRu.editor,
    description: controlsRu.appearanceEquipmentAndAnimations,
  },
  previous: {
    code: 'ArrowLeft',
    category: 'Персонаж',
    label: controlsRu.previous,
    description: controlsRu.selectPlayerOnTheLeft,
  },
  next: {
    code: 'ArrowRight',
    category: 'Персонаж',
    label: controlsRu.next,
    description: controlsRu.selectPlayerOnTheRight,
  },
  select: {
    gesture: controlsRu.lmb,
    category: 'Персонаж',
    label: controlsRu.playerSelection,
    description: controlsRu.clickAPlayerInTheLine,
  },
  player: {
    code: 'KeyG',
    category: 'Персонаж',
    label: controlsRu.randomPlayer,
    description: controlsRu.changeSelectedAppearance,
  },
  team: {
    code: 'KeyG',
    shift: true,
    category: 'Персонаж',
    label: controlsRu.randomSquad,
    description: controlsRu.changeAllAppearances,
  },
  kit: {
    code: 'KeyK',
    category: 'Экипировка',
    label: equipmentRu.randomKit,
    description: controlsRu.changePatternAndColours,
  },
  colors: {
    code: 'KeyK',
    shift: true,
    category: 'Экипировка',
    label: equipmentRu.randomColours,
    description: controlsRu.keepCurrentPattern,
  },
  role: {
    code: 'KeyO',
    category: 'Экипировка',
    label: equipmentRu.role,
    description: controlsRu.outfieldPlayerOrGoalkeeper,
  },
  sleeves: {
    code: 'KeyL',
    category: 'Экипировка',
    label: editorRu.sleeves,
    description: controlsRu.shortOrLong,
  },
  enter: {
    code: 'Enter',
    category: 'Редактор',
    label: controlsRu.finishEditing,
    description: controlsRu.inASingleLineField,
    context: 'editor',
  },
  closeEditor: {
    code: 'Escape',
    category: 'Редактор',
    label: controlsRu.closeEditor,
    description: controlsRu.whenFocusIsInsideThePanel,
    context: 'editor',
  },
  monitor: {
    code: 'KeyH',
    shift: true,
    category: 'Диагностика',
    label: controlsRu.performance,
    context: 'global',
    description: controlsRu.monitorSceneLayersAndTests,
  },
  test: {
    code: 'KeyM',
    category: 'Диагностика',
    label: controlsRu.loadScene,
    description: controlsRu.enterLoadScene,
  },
  skeleton: {
    code: 'KeyB',
    category: 'Диагностика',
    label: animationRu.skeleton,
    description: controlsRu.bonesAndJoints,
  },
  mesh: {
    code: 'KeyV',
    category: 'Диагностика',
    label: controlsRu.wireframe,
    description: controlsRu.modelWireframe,
  },
  bind: {
    code: 'KeyT',
    category: 'Диагностика',
    label: controlsRu.bindPose,
    description: controlsRu.initialSkeletonPose,
  },
  joints: {
    code: 'KeyJ',
    category: 'Диагностика',
    label: controlsRu.joints,
    description: controlsRu.testPose,
  },
} satisfies Record<string, Binding | Gesture>

export const sceneCameras = [
  ['Broadcast', controlsRu.broadcastView],
  ['Tactical', controlsRu.fullPitchFromAbove],
  ['Behind Goal', controlsRu.behindGoal],
  ['Corner', controlsRu.fromCornerFlag],
  ['Free', controlsRu.freeView],
  ['Player Preview', controlsRu.fullBodyView],
  ['Team Preview', controlsRu.teamInOneLine],
].map(([label, description], i): Binding => ({
  code: 'Digit' + (i + 1),
  label,
  description,
  category: 'Камера',
}))

const testDescriptions = [
  controlsRu.pitchCentre,
  controlsRu.fullPitchFromAbove,
  controlsRu.entireStadium,
  controlsRu.pitchLevel,
  controlsRu.freeView,
  controlsRu.firstPlayer,
  controlsRu.all22InView,
]
export const testCameras = testCameraNames.map((label, i): Binding => ({
  code: 'Digit' + (i + 1),
  label,
  description: testDescriptions[i],
  category: 'Лаборатория',
}))
