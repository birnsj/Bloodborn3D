/**
 * Starter lighting for File → New Level.
 * Outliner folder group (today's Cell actor = empty hierarchy root) + sun/hemi.
 * Procedural sky is authored on world.scene (not an Outliner actor).
 *
 * Note: this folder actor is NOT a modular environment Cell (future Cell Editor).
 */
import { normalizeWorldScene } from '../core/World.js';
import { createCellActor } from './cellFactory.js';
import { createLightActor } from './lightFactory.js';

export const LIGHTING_RIG_FOLDER_NAME = 'Lighting Rig';
export const LIGHTING_RIG_TAG = 'lighting-rig';

/** Default procedural-sky look for new maps. */
export const STARTER_SKY_SCENE = Object.freeze({
  backgroundType: 'sky',
  background: '#87b5e0',
  backgroundIntensity: 1,
  sky: Object.freeze({
    turbidity: 4,
    rayleigh: 1.2,
    mieCoefficient: 0.005,
    mieDirectionalG: 0.8,
    elevation: 18,
    azimuth: 140,
    scale: 450000,
  }),
  // Off until an HDRI is assigned — GroundedSkybox samples scene.environment,
  // and without an authored map that is the studio RoomEnvironment (looks like a
  // huge pixelated green dome). Procedural Sky alone is the correct starter look.
  groundedSkybox: Object.freeze({
    enabled: false,
    height: 15,
    radius: 100,
  }),
});

function lightingLayerId(world) {
  const layer = world?.authoringLayers?.layers?.find((l) => l.name === 'Lighting');
  return layer?.id || null;
}

function stampLightingLayer(actor, layerId) {
  if (layerId) actor.authoringLayerId = layerId;
}

/**
 * Apply procedural sky defaults onto world.scene (mutates).
 */
export function applyStarterSky(world) {
  if (!world) return;
  world.scene = normalizeWorldScene({
    ...world.scene,
    backgroundType: STARTER_SKY_SCENE.backgroundType,
    background: STARTER_SKY_SCENE.background,
    backgroundIntensity: STARTER_SKY_SCENE.backgroundIntensity,
    sky: { ...world.scene?.sky, ...STARTER_SKY_SCENE.sky },
    groundedSkybox: {
      ...world.scene?.groundedSkybox,
      ...STARTER_SKY_SCENE.groundedSkybox,
    },
  });
}

/** Before/after scene snapshots for undoable sky seed (does not mutate world). */
export function starterSkyScenePatch(world) {
  const before = normalizeWorldScene(world?.scene);
  const probe = { scene: structuredClone(before) };
  applyStarterSky(probe);
  return {
    before,
    after: normalizeWorldScene(probe.scene),
  };
}

/** True when the level already has a Lighting Rig Outliner folder. */
export function worldHasLightingRig(world) {
  return Boolean(world?.actors?.some(
    (a) => a.getComponent?.('Cell') && a.tags?.includes?.(LIGHTING_RIG_TAG),
  ));
}

/**
 * Build Outliner folder + Directional sun + Hemisphere fill (not yet added to world).
 * @returns {{ folder: import('../core/Actor.js').Actor, lights: import('../core/Actor.js').Actor[] }}
 */
export function buildStarterLightingRigActors(world, { gridSize = 25 } = {}) {
  const layerId = lightingLayerId(world);

  const folder = createCellActor({
    name: LIGHTING_RIG_FOLDER_NAME,
    position: { x: 0, y: 0, z: 0 },
    gridSize,
    snapY: false,
  });
  folder.tags = [...new Set([...(folder.tags || []), LIGHTING_RIG_TAG, 'outliner-folder'])];
  stampLightingLayer(folder, layerId);

  const sun = createLightActor({
    lightType: 'directional',
    name: 'Directional Sun',
    position: { x: 400, y: 500, z: 300 },
    rotation: { x: -50, y: -30, z: 0 },
    color: '#fff8f0',
    intensity: 1.1,
    castShadow: true,
    gridSize,
    snapY: false,
  });
  sun.tags = [...new Set([...(sun.tags || []), LIGHTING_RIG_TAG])];
  stampLightingLayer(sun, layerId);

  const hemi = createLightActor({
    lightType: 'hemisphere',
    name: 'Hemisphere Fill',
    position: { x: 0, y: 400, z: 0 },
    color: '#b8c8e8',
    groundColor: '#4a4035',
    intensity: 0.45,
    gridSize,
    snapY: false,
  });
  hemi.tags = [...new Set([...(hemi.tags || []), LIGHTING_RIG_TAG])];
  stampLightingLayer(hemi, layerId);

  sun.parentId = folder.id;
  hemi.parentId = folder.id;

  return { folder, lights: [sun, hemi] };
}

/**
 * Create Outliner folder + Directional sun + Hemisphere fill; parent lights under the folder.
 * @returns {{ folder: import('../core/Actor.js').Actor, lights: import('../core/Actor.js').Actor[] }}
 */
export function seedStarterLightingRig(world, { gridSize = 25 } = {}) {
  const { folder, lights } = buildStarterLightingRigActors(world, { gridSize });
  world.addActor(folder);
  for (const light of lights) world.addActor(light);
  return { folder, lights };
}
