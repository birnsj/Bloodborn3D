/**
 * Hand-authored subtractive dungeon from the designer floor-plan sketch.
 * Axis-aligned AABB cutters only (subtractive CSG constraint).
 *
 * Wall / room height defaults to 300 eu (3 m) — the building-set module height,
 * which is three 2048² texture tiles at project density (100 eu = 1 UV tile).
 */
import { serializeLevel } from '../serialization/LevelSerializer.js';
import { createBrushFromBounds } from './brushFactory.js';
import { createLightActor } from './lightFactory.js';
import { createPlayerSpawnActor } from './spawnFactory.js';
import { createStairFromBounds } from './stairFactory.js';
import { WORLD_SOLID_SHELL, boundsWithShell } from './newMapFactory.js';
import { World } from '../core/World.js';

function snapTo(v, g) {
  return Math.round(v / g) * g;
}

function addSubtractBrush(world, { name, min, max, gridSize, tags = [] }) {
  const g = Math.max(1, gridSize);
  const actor = createBrushFromBounds({
    kind: 'box',
    min: { x: snapTo(min.x, g), y: snapTo(min.y, g), z: snapTo(min.z, g) },
    max: { x: snapTo(max.x, g), y: snapTo(max.y, g), z: snapTo(max.z, g) },
    gridSize: g,
    name,
    operation: 'subtract',
  });
  actor.tags = [...new Set([...(actor.tags || []), ...tags])];
  world.addActor(actor);
  return actor;
}

function addAdditiveBrush(world, {
  name, min, max, gridSize, materialId, tags = [],
}) {
  const g = Math.max(1, gridSize);
  const actor = createBrushFromBounds({
    kind: 'box',
    min: { x: snapTo(min.x, g), y: snapTo(min.y, g), z: snapTo(min.z, g) },
    max: { x: snapTo(max.x, g), y: snapTo(max.y, g), z: snapTo(max.z, g) },
    gridSize: g,
    name,
    operation: 'add',
  });
  const brush = actor.getComponent('Brush');
  if (brush && materialId) brush.materialId = materialId;
  actor.tags = [...new Set([...(actor.tags || []), ...tags])];
  world.addActor(actor);
  return actor;
}

/**
 * Digitized from the hand-drawn top-down plan (entrance south / −Z).
 * Numbers match the sketch room labels. Irregular / octagonal / diagonal
 * shapes are AABB envelopes (subtractive constraint).
 *
 * @param {{
 *   name?: string,
 *   gridSize?: number,
 *   roomHeight?: number,
 *   wallMaterialId?: string,
 *   floorMaterialId?: string,
 * }} [opts]
 */
export function createDungeonWorld({
  name = 'Dungeon',
  gridSize = 25,
  /** 300 eu = 3 m = three 2048 texture tiles (100 eu each) at project density. */
  roomHeight = 300,
  wallMaterialId = 'mat_hall_stone',
  floorMaterialId = 'mat_hall_floor',
} = {}) {
  const g = Math.max(1, gridSize);
  const H = snapTo(roomHeight, g);
  const world = new World({
    name,
    schemaVersion: 2,
    mapMode: 'subtractive',
  });

  // Full-height cutters keep AABB partition under MAX_SUBTRACT_SOLIDS.
  const rooms = [
    // South entrance chain
    { name: '1 Cave Mouth', min: { x: -75, y: 0, z: -1050 }, max: { x: 125, y: H, z: -875 } },
    { name: '2 Vestibule', min: { x: -50, y: 0, z: -875 }, max: { x: 100, y: H, z: -725 } },
    { name: '3 Antechamber', min: { x: -50, y: 0, z: -725 }, max: { x: 100, y: H, z: -575 } },
    { name: '4 South Hall', min: { x: -50, y: 0, z: -575 }, max: { x: 100, y: H, z: -425 } },
    { name: '5 Bend', min: { x: -50, y: 0, z: -425 }, max: { x: 200, y: H, z: -300 } },
    { name: '6 East Spur', min: { x: 200, y: 0, z: -400 }, max: { x: 350, y: H, z: -250 } },
    { name: '7 Cross Room', min: { x: 50, y: 0, z: -300 }, max: { x: 250, y: H, z: -100 } },
    { name: '8 Octagon', min: { x: -75, y: 0, z: -250 }, max: { x: 75, y: H, z: -50 } },
    { name: '9 Hub', min: { x: -50, y: 0, z: -50 }, max: { x: 150, y: H, z: 100 } },
    { name: '10 North Spur', min: { x: -25, y: 0, z: 100 }, max: { x: 125, y: H, z: 250 } },
    { name: '11 Arrowhead', min: { x: -250, y: 0, z: -50 }, max: { x: -50, y: H, z: 150 } },
    { name: '12 Transition', min: { x: -150, y: 0, z: 150 }, max: { x: 0, y: H, z: 275 } },
    { name: '13 Stair Landing', min: { x: -100, y: 0, z: 275 }, max: { x: 50, y: H, z: 425 } },
    // West wing
    { name: '14 West Hall', min: { x: -550, y: 0, z: 100 }, max: { x: -250, y: H, z: 400 } },
    { name: '15 Diagonal Chamber', min: { x: -500, y: 0, z: 400 }, max: { x: -200, y: H, z: 650 } },
    { name: '16 West Annex', min: { x: -450, y: 0, z: 650 }, max: { x: -200, y: H, z: 850 } },
    { name: '17 Far West', min: { x: -600, y: 0, z: 250 }, max: { x: -450, y: H, z: 450 } },
    // Central figure-eight + cross
    { name: '18 Approach', min: { x: 50, y: 0, z: 250 }, max: { x: 250, y: H, z: 400 } },
    { name: '19 Cross South', min: { x: 100, y: 0, z: 400 }, max: { x: 350, y: H, z: 550 } },
    { name: '20 Octagon West', min: { x: -50, y: 0, z: 450 }, max: { x: 150, y: H, z: 650 } },
    { name: '21 Octagon East', min: { x: 150, y: 0, z: 450 }, max: { x: 350, y: H, z: 650 } },
    { name: '22 Cross East', min: { x: 350, y: 0, z: 475 }, max: { x: 550, y: H, z: 625 } },
    // Grand hall + side chambers + throne
    { name: '23 Pillar Hall', min: { x: -50, y: 0, z: 650 }, max: { x: 350, y: H, z: 1100 } },
    { name: '24 Side SW', min: { x: -250, y: 0, z: 700 }, max: { x: -50, y: H, z: 900 } },
    { name: '25 Side SE', min: { x: 350, y: 0, z: 700 }, max: { x: 550, y: H, z: 900 } },
    { name: '26 Side NW', min: { x: -250, y: 0, z: 900 }, max: { x: -50, y: H, z: 1100 } },
    { name: '27 Side NE', min: { x: 350, y: 0, z: 900 }, max: { x: 550, y: H, z: 1100 } },
    { name: '28 Throne', min: { x: 0, y: 0, z: 1100 }, max: { x: 300, y: H, z: 1350 } },
  ];

  // Doorways overlap / abut room faces so carved volumes connect.
  const doorways = [
    { name: 'Door 1-2', min: { x: -25, y: 0, z: -900 }, max: { x: 75, y: H, z: -850 } },
    { name: 'Door 2-3', min: { x: -25, y: 0, z: -750 }, max: { x: 75, y: H, z: -700 } },
    { name: 'Door 3-4', min: { x: -25, y: 0, z: -600 }, max: { x: 75, y: H, z: -550 } },
    { name: 'Door 4-5', min: { x: -25, y: 0, z: -450 }, max: { x: 75, y: H, z: -400 } },
    { name: 'Door 5-6', min: { x: 175, y: 0, z: -375 }, max: { x: 225, y: H, z: -275 } },
    { name: 'Door 5-7', min: { x: 75, y: 0, z: -325 }, max: { x: 175, y: H, z: -275 } },
    { name: 'Door 7-8', min: { x: -25, y: 0, z: -150 }, max: { x: 75, y: H, z: -75 } },
    { name: 'Door 8-9', min: { x: -25, y: 0, z: -75 }, max: { x: 75, y: H, z: 0 } },
    { name: 'Door 9-10', min: { x: 0, y: 0, z: 75 }, max: { x: 100, y: H, z: 125 } },
    { name: 'Door 9-11', min: { x: -75, y: 0, z: 0 }, max: { x: -25, y: H, z: 75 } },
    { name: 'Door 11-12', min: { x: -125, y: 0, z: 125 }, max: { x: -50, y: H, z: 175 } },
    { name: 'Door 12-13', min: { x: -75, y: 0, z: 250 }, max: { x: 0, y: H, z: 300 } },
    { name: 'Door 11-14', min: { x: -275, y: 0, z: 75 }, max: { x: -225, y: H, z: 175 } },
    { name: 'Door 14-15', min: { x: -400, y: 0, z: 375 }, max: { x: -300, y: H, z: 425 } },
    { name: 'Door 15-16', min: { x: -375, y: 0, z: 625 }, max: { x: -275, y: H, z: 675 } },
    { name: 'Door 14-17', min: { x: -475, y: 0, z: 300 }, max: { x: -425, y: H, z: 375 } },
    { name: 'Door 13-18', min: { x: 25, y: 0, z: 350 }, max: { x: 100, y: H, z: 400 } },
    { name: 'Door 18-19', min: { x: 125, y: 0, z: 375 }, max: { x: 225, y: H, z: 425 } },
    { name: 'Door 19-20', min: { x: 75, y: 0, z: 500 }, max: { x: 150, y: H, z: 575 } },
    { name: 'Door 20-21', min: { x: 125, y: 0, z: 500 }, max: { x: 175, y: H, z: 600 } },
    { name: 'Door 21-22', min: { x: 325, y: 0, z: 500 }, max: { x: 375, y: H, z: 600 } },
    { name: 'Door 19-23', min: { x: 150, y: 0, z: 625 }, max: { x: 300, y: H, z: 675 } },
    { name: 'Door 20-23', min: { x: 25, y: 0, z: 625 }, max: { x: 125, y: H, z: 675 } },
    { name: 'Door 23-24', min: { x: -75, y: 0, z: 750 }, max: { x: -25, y: H, z: 850 } },
    { name: 'Door 23-25', min: { x: 325, y: 0, z: 750 }, max: { x: 375, y: H, z: 850 } },
    { name: 'Door 23-26', min: { x: -75, y: 0, z: 950 }, max: { x: -25, y: H, z: 1050 } },
    { name: 'Door 23-27', min: { x: 325, y: 0, z: 950 }, max: { x: 375, y: H, z: 1050 } },
    { name: 'Door 23-28', min: { x: 75, y: 0, z: 1075 }, max: { x: 225, y: H, z: 1125 } },
  ];

  // Secret alcoves off the east cross (S marks on the sketch).
  const secrets = [
    { name: 'Secret S1', min: { x: 550, y: 0, z: 480 }, max: { x: 650, y: H, z: 540 } },
    { name: 'Secret S2', min: { x: 550, y: 0, z: 560 }, max: { x: 650, y: H, z: 620 } },
    { name: 'Secret S3', min: { x: 450, y: 0, z: 400 }, max: { x: 550, y: H, z: 460 } },
    { name: 'Secret S4', min: { x: 450, y: 0, z: 640 }, max: { x: 550, y: H, z: 700 } },
  ];

  const cutters = [...rooms, ...doorways, ...secrets];
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (const c of cutters) {
    minX = Math.min(minX, c.min.x);
    minZ = Math.min(minZ, c.min.z);
    maxX = Math.max(maxX, c.max.x);
    maxY = Math.max(maxY, c.max.y);
    maxZ = Math.max(maxZ, c.max.z);
  }

  const solidBounds = boundsWithShell(
    { x: minX, y: 0, z: minZ },
    { x: maxX, y: maxY, z: maxZ },
    WORLD_SOLID_SHELL,
  );
  const solid = createBrushFromBounds({
    kind: 'box',
    min: solidBounds.min,
    max: solidBounds.max,
    gridSize: g,
    name: 'World Solid',
    operation: 'add',
  });
  solid.tags = [...new Set([...(solid.tags || []), 'world-solid'])];
  solid.locked = true;
  const solidBrush = solid.getComponent('Brush');
  if (solidBrush) {
    solidBrush.materialId = wallMaterialId;
    solidBrush.faceMaterials = null;
    solidBrush.uv = {
      scale: { x: 1, y: 1 },
      offset: { x: 0, y: 0 },
      rotation: 0,
    };
  }
  world.addActor(solid);

  for (const room of rooms) {
    addSubtractBrush(world, { ...room, gridSize: g, tags: ['dungeon-room'] });
  }
  for (const door of doorways) {
    addSubtractBrush(world, { ...door, gridSize: g, tags: ['dungeon-doorway'] });
  }
  for (const secret of secrets) {
    addSubtractBrush(world, { ...secret, gridSize: g, tags: ['dungeon-secret'] });
  }

  // Pillars in hall 23 — two rows of four (sketch circles), additive.
  const pillarSize = 50;
  const pillarXs = [50, 125, 200, 275];
  const pillarZs = [800, 950];
  for (let i = 0; i < pillarXs.length; i += 1) {
    for (let j = 0; j < pillarZs.length; j += 1) {
      const x = pillarXs[i];
      const z = pillarZs[j];
      addAdditiveBrush(world, {
        name: `Pillar ${i + 1},${j + 1}`,
        min: { x, y: 0, z },
        max: { x: x + pillarSize, y: H, z: z + pillarSize },
        gridSize: g,
        materialId: wallMaterialId,
        tags: ['dungeon-pillar'],
      });
    }
  }

  // Stairs in room 13 (sketch parallel lines).
  const stairs = createStairFromBounds({
    min: { x: -75, y: 0, z: 300 },
    max: { x: 25, y: 0, z: 400 },
    gridSize: g,
    totalRise: 100,
    name: '13 Stairs',
  });
  const stairComp = stairs.getComponent('Stair');
  if (stairComp) stairComp.materialId = floorMaterialId || wallMaterialId;
  stairs.tags = [...new Set([...(stairs.tags || []), 'dungeon-stair'])];
  world.addActor(stairs);

  // Soft fill lighting in major volumes.
  const lightSpots = [
    { x: 25, y: 200, z: -800 },
    { x: 50, y: 200, z: -200 },
    { x: 50, y: 200, z: 50 },
    { x: -350, y: 200, z: 250 },
    { x: 150, y: 200, z: 550 },
    { x: 150, y: 220, z: 875 },
    { x: 150, y: 200, z: 1200 },
  ];
  lightSpots.forEach((position, i) => {
    world.addActor(createLightActor({
      lightType: 'point',
      name: `Dungeon Light ${i + 1}`,
      position,
      intensity: 1.8,
      range: 900,
      castShadow: i === 0 || i === 5,
      gridSize: g,
      snapY: false,
    }));
  });

  world.ambient = {
    color: '#2a3040',
    intensity: 0.1,
    playIntensity: 0.1,
  };

  world.addActor(createPlayerSpawnActor({
    name: 'Player Start',
    position: { x: 25, y: 20, z: -950 },
    rotation: { x: 0, y: 0, z: 0 },
    gridSize: g,
    snapY: false,
  }));

  return world;
}

export function createDungeonLevelData(options = {}) {
  return serializeLevel(createDungeonWorld(options));
}
