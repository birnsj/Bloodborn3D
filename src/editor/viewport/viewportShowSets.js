import {
  paneFlareChipAvailable,
  panePostProcessingChipAvailable,
} from './viewportPrefs.js';

export const MEASURING_SHOW_ITEM = { key: 'measuring', label: 'Measuring', group: 'measuring' };
/** Shared snap flag. Displays start with this row checked. */
export const GRID_SNAP_SHOW_ITEM = { key: 'gridSnap', label: 'Grid snap', group: 'snap' };

/** Show-menu rows for one Level viewport pane. */
export const LEVEL_SHOW_MENU_ITEMS = [
  { key: 'showLights', label: 'Lights', group: 'helpers' },
  { key: 'showPlayerStart', label: 'Player Start', group: 'helpers' },
  { key: 'showCharacters', label: 'Characters', group: 'helpers' },
  { key: 'showParticles', label: 'Particles', group: 'helpers' },
  { key: 'showEnvironmentHandles', label: 'Environment handles', group: 'helpers' },
  { key: 'showFolders', label: 'Folders', group: 'helpers' },
  { key: 'showSubtractFill', label: 'Subtract fill', group: 'helpers' },
  { key: 'showSubtractEdges', label: 'Subtract edges', group: 'helpers' },
  { key: 'showCollision', label: 'Collision', group: 'helpers' },
  { key: 'showSelectionBounds', label: 'Selection bounds', group: 'selection' },
  { key: 'showGrid', label: 'Grid', group: 'display' },
  GRID_SNAP_SHOW_ITEM,
  { key: 'gameView', label: 'Game View', group: 'display' },
  { key: 'showFog', label: 'Fog', group: 'display' },
  { key: 'showLensflare', label: 'Flare', group: 'display' },
  { key: 'showPostProcessing', label: 'Post Processing', group: 'display' },
  MEASURING_SHOW_ITEM,
];

const CHARACTERS_SHOW_ITEMS = [
  { key: 'showRig', label: 'Rig', group: 'overlay' },
  { key: 'showWeights', label: 'Weights', group: 'overlay' },
  { key: 'classicOrbit', label: 'Orbit', group: 'overlay' },
  { key: 'skyOn', label: 'Sky', group: 'overlay' },
  { key: 'showCameraView', label: 'Camera', group: 'overlay' },
  GRID_SNAP_SHOW_ITEM,
  MEASURING_SHOW_ITEM,
];

const ANIMATION_SHOW_ITEMS = [
  { key: 'showRig', label: 'Rig', group: 'overlay' },
  { key: 'showWeights', label: 'Weights', group: 'overlay' },
  { key: 'showGrid', label: 'Grid', group: 'overlay' },
  GRID_SNAP_SHOW_ITEM,
  { key: 'classicOrbit', label: 'Orbit', group: 'overlay' },
  { key: 'skyOn', label: 'Sky', group: 'overlay' },
  MEASURING_SHOW_ITEM,
];

const MESHY_SHOW_ITEMS = [
  { key: 'showRig', label: 'Rig', group: 'overlay' },
  { key: 'classicOrbit', label: 'Orbit', group: 'overlay' },
  { key: 'skyOn', label: 'Sky', group: 'overlay' },
  GRID_SNAP_SHOW_ITEM,
  MEASURING_SHOW_ITEM,
];

const MATERIALS_SHOW_ITEMS = [
  { key: 'materialFloor', label: 'Floor', group: 'overlay' },
  GRID_SNAP_SHOW_ITEM,
  MEASURING_SHOW_ITEM,
];

const PARTICLES_SHOW_ITEMS = [
  { key: 'particleOrbit', label: 'Orbit', group: 'overlay' },
  { key: 'particleFloor', label: 'Floor', group: 'overlay' },
  { key: 'particlePivot', label: 'Pivot', group: 'overlay' },
  { key: 'particleFog', label: 'Fog', group: 'overlay' },
  { key: 'particlePp', label: 'Post Processing', group: 'overlay' },
  GRID_SNAP_SHOW_ITEM,
  MEASURING_SHOW_ITEM,
];

const SHOW_SETS = {
  level: LEVEL_SHOW_MENU_ITEMS,
  measuring: [GRID_SNAP_SHOW_ITEM, MEASURING_SHOW_ITEM],
  characters: CHARACTERS_SHOW_ITEMS,
  animation: ANIMATION_SHOW_ITEMS,
  meshy: MESHY_SHOW_ITEMS,
  materials: MATERIALS_SHOW_ITEMS,
  particles: PARTICLES_SHOW_ITEMS,
};

export function levelShowItemAvailable(pane, key) {
  if (key === 'showLensflare') return paneFlareChipAvailable(pane?.cameraMode);
  if (key === 'showPostProcessing') {
    return panePostProcessingChipAvailable(pane?.cameraMode, pane?.displayMode);
  }
  return true;
}

/** Rows this window can actually toggle. Unavailable Level Flare / PP are omitted. */
export function showItemsForSet(showSet = 'level', pane = null) {
  const items = SHOW_SETS[showSet] || SHOW_SETS.measuring;
  if (showSet !== 'level') return items;
  return items.filter((item) => levelShowItemAvailable(pane, item.key));
}

export const SHOW_HELP_IDS = {
  showGrid: 'viewport.showGrid',
  gridSnap: 'toolbar.gridSnap',
  gameView: 'viewport.gameView',
  showFog: 'viewport.showFog',
  showLensflare: 'viewport.showLensflare',
  showPostProcessing: 'viewport.showPostProcessing',
  measuring: 'measuringRig.toggle',
  showRig: 'characters.showRig',
  showWeights: 'characters.showWeights',
  classicOrbit: 'characters.classicOrbit',
  skyOn: 'characters.skyRig',
  showCameraView: 'characters.cameraView',
  materialFloor: 'materials.previewFloor',
  particleOrbit: 'characters.classicOrbit',
  particleFloor: 'materials.previewFloor',
  particlePivot: 'particles.previewPivot',
  particleFog: 'particles.previewFog',
  particlePp: 'particles.previewPp',
};
