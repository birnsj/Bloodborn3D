// Generates the rendering acceptance level and the materials it needs.
//
//   npm run dev                                   (dev file API on 5173)
//   node scripts/gen-rendering-acceptance-level.mjs [--materials-only | --level-only] [--base=http://127.0.0.1:5173]
//
// Materials go through the dev asset API (same code path as the Material Editor: registry entry,
// validation, preview bake), so they stay idempotent: re-running replaces the same ids. The level is
// written straight to disk. Everything is fixed-id so a re-run produces a stable diff.
import { writeFileSync } from 'node:fs';
import { World } from '../src/core/World.js';
import { Actor } from '../src/core/Actor.js';
import { Transform } from '../src/core/Transform.js';
import { BrushComponent } from '../src/components/BrushComponent.js';
import { PrimitiveMeshComponent } from '../src/components/PrimitiveMeshComponent.js';
import { StaticMeshComponent } from '../src/components/StaticMeshComponent.js';
import { LightComponent } from '../src/components/LightComponent.js';
import { PlayerSpawnComponent } from '../src/components/PlayerSpawnComponent.js';
import { normalizeMaterialDefinition } from '../src/materials/MaterialDefinition.js';
import { createMaterialInstance } from '../src/materials/materialInstance.js';
import { createEnvironmentActor, parentPlanarReflectorToTarget } from '../src/editor/environmentFactory.js';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const base = (args.find((a) => a.startsWith('--base=')) || '--base=http://127.0.0.1:5173').slice(7);
const LEVEL_PATH = 'public/assets/Engine Content/Levels/acceptance-rendering.json';
const MATERIAL_FOLDER = 'Engine Content/Materials';

// ---------------------------------------------------------------------------------------------
// Materials. Existing Engine Content materials are reused where they already fit:
//   matte stone  mat_batch2_standard      polished metal  mat_batch2_metal      glass  mat_batch2_glass
// ---------------------------------------------------------------------------------------------
const WOOD_PARENT = {
  id: 'mat_render_wood_polished',
  name: 'Rendering Wood Polished',
  shadingModel: 'standard',
  baseColor: '#b88a5a',
  baseColorMapId: 'tex_batch8_wood_linear',
  roughness: 0.22,
  metalness: 0.05,
  envMapIntensity: 1,
};

const STANDALONE_MATERIALS = [
  WOOD_PARENT,
  {
    id: 'mat_render_metal_rough',
    name: 'Rendering Metal Rough',
    shadingModel: 'standard',
    baseColor: '#aeb4bd',
    roughness: 0.55,
    metalness: 1,
    envMapIntensity: 1,
  },
  {
    // No marble texture exists in the project, so this is a flat glossy white; the point is the gloss.
    id: 'mat_render_marble_glossy',
    name: 'Rendering Marble Glossy',
    shadingModel: 'standard',
    baseColor: '#e9e6e1',
    roughness: 0.06,
    metalness: 0,
    envMapIntensity: 1,
  },
  {
    id: 'mat_render_floor_polished',
    name: 'Rendering Floor Polished',
    shadingModel: 'standard',
    baseColor: '#2a2d33',
    roughness: 0.12,
    metalness: 0.1,
    envMapIntensity: 0.6,
  },
];

const INSTANCES = [
  { id: 'mat_render_wood_satin', name: 'Rendering Wood Satin', overrides: { roughness: 0.55 } },
  {
    id: 'mat_render_wood_dark',
    name: 'Rendering Wood Dark Lacquer',
    overrides: { baseColor: '#6b4a2e', roughness: 0.1 },
  },
];

async function postMaterial(body) {
  const res = await fetch(`${base}/api/assets?action=create-material`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, folder: MATERIAL_FOLDER }),
  });
  if (!res.ok) throw new Error(`create-material ${body.id}: HTTP ${res.status} ${await res.text()}`);
  return res.json();
}

async function createMaterials() {
  for (const def of STANDALONE_MATERIALS) {
    await postMaterial(def);
    console.log('material', def.id);
  }
  const parent = normalizeMaterialDefinition(WOOD_PARENT);
  for (const inst of INSTANCES) {
    const body = createMaterialInstance(parent, inst);
    await postMaterial(body);
    console.log('instance', inst.id, '->', parent.id);
  }
}

// ---------------------------------------------------------------------------------------------
// Level
// ---------------------------------------------------------------------------------------------
function buildLevel() {
  const world = new World({ name: 'Acceptance — Rendering', mapMode: 'additive' });

  world.ambient = { color: '#5a6478', intensity: 0.12, playIntensity: 0.12 };
  // Studio HDRI (Poly Haven) gives the environment and the background; the room is open at the top.
  world.scene = {
    ...world.scene,
    background: '#1a2030',
    backgroundType: 'environment',
    backgroundBlurriness: 0.2,
    environmentAssetId: 'tex_batch1_studio',
    environmentIntensity: 1,
    lightProbeEnabled: false,
  };
  world.renderer = {
    ...world.renderer,
    toneMapping: 'ACESFilmic',
    toneMappingExposure: 1,
    shadowMapEnabled: true,
    shadowMapType: 'PCF',
  };
  // SSR is on so the acceptance level exercises both reflection paths (planar floor and SSR spheres).
  const pp = structuredClone(world.postProcessing);
  pp.enabled = true;
  pp.effects.ssr = {
    ...pp.effects.ssr,
    enabled: true,
    opacity: 0.32,
    maxDistance: 35,
    thickness: 0.18,
    maxRoughness: 0.28,
    fresnel: true,
  };
  world.postProcessing = pp;

  // Camera bookmarks are in meters (the Three camera pose), slots 1-5.
  world.cameraBookmarks = {
    schemaVersion: 1,
    slots: {
      1: { position: [0, 4.2, 9.5], target: [0, 0.8, -1.5], cameraMode: 'perspective' },
      2: { position: [0, 1.6, -1.2], target: [0, 1.0, -3.0], cameraMode: 'perspective' },
      3: { position: [3.5, 1.1, 8.5], target: [0, 0.1, 2.0], cameraMode: 'perspective' },
      4: { position: [-3.5, 1.7, 4.5], target: [-8.8, 1.5, 1.0], cameraMode: 'perspective' },
      5: { position: [0, 1.7, 7.2], target: [0, 1.0, 2.5], cameraMode: 'perspective' },
    },
  };

  const add = (actor) => { world.addActor(actor); return actor; };
  const t = (position, rotation = { x: 0, y: 0, z: 0 }, scale = { x: 1, y: 1, z: 1 }) => (
    new Transform({ position, rotation, scale })
  );

  function brush(id, name, position, size, materialId, tags = []) {
    return add(new Actor({
      id,
      name,
      transform: t(position),
      tags: ['brush', ...tags],
      components: [new BrushComponent({
        id: `comp_${id}`,
        size,
        operation: 'add',
        color: '#8a9099',
        materialId,
        collidable: true,
      })],
    }));
  }

  // Room: matte rear floor, polished front floor (Planar Reflector), three walls, open ceiling.
  brush('actor_rend_floor_rear', 'Floor Rear (matte stone)', { x: 0, y: -10, z: -300 }, { x: 1800, y: 20, z: 400 }, 'mat_batch2_standard', ['floor']);
  const polished = brush('actor_rend_floor_polished', 'Floor Polished (planar reflector)', { x: 0, y: -10, z: 200 }, { x: 1800, y: 20, z: 600 }, 'mat_render_floor_polished', ['floor']);
  brush('actor_rend_wall_back', 'Wall Back', { x: 0, y: 200, z: -510 }, { x: 1820, y: 400, z: 20 }, 'mat_batch1_rough', ['wall']);
  brush('actor_rend_wall_left', 'Wall Left', { x: -910, y: 200, z: 0 }, { x: 20, y: 400, z: 1020 }, 'mat_batch1_rough', ['wall']);
  brush('actor_rend_wall_right', 'Wall Right', { x: 910, y: 200, z: 0 }, { x: 20, y: 400, z: 1020 }, 'mat_batch1_rough', ['wall']);

  // Material row: eight plinths with a sphere each, left to right.
  const row = [
    ['Matte Stone', 'mat_batch2_standard'],
    ['Wood Polished (parent)', 'mat_render_wood_polished'],
    ['Wood Satin (instance)', 'mat_render_wood_satin'],
    ['Wood Dark Lacquer (instance)', 'mat_render_wood_dark'],
    ['Metal Rough', 'mat_render_metal_rough'],
    ['Metal Polished', 'mat_batch2_metal'],
    ['Marble Glossy', 'mat_render_marble_glossy'],
    ['Glass (physical)', 'mat_batch2_glass'],
  ];
  const marbleIndex = 6;
  row.forEach(([label, materialId], i) => {
    const x = -770 + i * 220;
    brush(`actor_rend_plinth_${i}`, `Plinth ${i + 1}`, { x, y: 20, z: -300 }, { x: 120, y: 40, z: 120 }, 'mat_batch2_standard', ['plinth']);
    add(new Actor({
      id: `actor_rend_sphere_${i}`,
      name: `Sphere - ${label}`,
      transform: t({ x, y: 90, z: -300 }),
      tags: ['primitive', 'material-sample'],
      components: [new PrimitiveMeshComponent({
        id: `comp_rend_sphere_${i}`,
        primitive: 'sphere',
        width: 100,
        height: 100,
        depth: 100,
        materialId,
        collidable: false,
        collisionType: 'none',
      })],
    }));
  });

  // Characters: placed static meshes (the Characters workspace has no runtime yet). The moving
  // subject is the player pawn in Play.
  const characters = [
    ['actor_rend_char_a', 'Character A', 'mesh_c34066cb0284', { x: -300, y: 0, z: 250 }, 150],
    ['actor_rend_char_b', 'Character B', 'mesh_34f557c0b8ee', { x: 300, y: 0, z: 250 }, 210],
  ];
  for (const [id, name, assetId, position, yaw] of characters) {
    add(new Actor({
      id,
      name,
      transform: t(position, { x: 0, y: yaw, z: 0 }),
      tags: ['mesh', 'character'],
      components: [new StaticMeshComponent({
        id: `comp_${id}`,
        assetId,
        collidable: false,
        collisionType: 'none',
        castShadow: true,
        receiveShadow: true,
      })],
    }));
  }

  // Lights: one of each type. Directional, point and spot cast shadows.
  const light = (id, name, position, rotation, fields) => add(new Actor({
    id,
    name,
    transform: t(position, rotation),
    tags: ['light'],
    components: [new LightComponent({ id: `comp_${id}`, ...fields })],
  }));
  light('actor_rend_light_dir', 'Directional Sun', { x: 500, y: 600, z: 400 }, { x: -50, y: -30, z: 0 }, {
    lightType: 'directional',
    color: '#fff8f0',
    intensity: 1.1,
    castShadow: true,
    shadowMapSize: 2048,
    shadowBias: -0.0004,
    shadowNormalBias: 0.03,
    shadowRadius: 1.5,
    shadowCameraNear: 0.5,
    shadowCameraFar: 80,
    shadowCameraSize: 18,
    targetActorId: `actor_rend_sphere_${marbleIndex}`,
    showHelper: false,
  });
  light('actor_rend_light_point', 'Point Key', { x: -300, y: 300, z: 100 }, { x: 0, y: 0, z: 0 }, {
    lightType: 'point',
    color: '#fff2e0',
    intensity: 2.2,
    range: 1400,
    decay: 2,
    castShadow: true,
    shadowMapSize: 1024,
    shadowBias: -0.0005,
    shadowNormalBias: 0.04,
    shadowRadius: 2,
    showHelper: true,
  });
  light('actor_rend_light_spot', 'Spot Accent', { x: 300, y: 420, z: 300 }, { x: -60, y: 20, z: 0 }, {
    lightType: 'spot',
    color: '#e8f0ff',
    intensity: 3.2,
    range: 1600,
    decay: 2,
    spotAngle: 35,
    spotPenumbra: 0.35,
    targetActorId: 'actor_rend_char_b',
    castShadow: true,
    shadowMapSize: 1024,
    shadowBias: -0.0005,
    shadowNormalBias: 0.05,
    shadowRadius: 2.5,
    shadowCameraNear: 0.2,
    shadowCameraFar: 40,
    showHelper: true,
  });
  light('actor_rend_light_rect', 'Rect Area Softbox', { x: 0, y: 300, z: -420 }, { x: -60, y: 0, z: 0 }, {
    lightType: 'rectArea',
    color: '#fff5e8',
    intensity: 6,
    width: 400,
    height: 220,
    castShadow: false,
    showHelper: true,
  });
  light('actor_rend_light_hemi', 'Hemisphere Fill', { x: 0, y: 500, z: 0 }, { x: 0, y: 0, z: 0 }, {
    lightType: 'hemisphere',
    color: '#b8c8e8',
    groundColor: '#4a4035',
    intensity: 0.4,
    castShadow: false,
  });
  light('actor_rend_light_ambient', 'Ambient Actor', { x: 700, y: 200, z: 0 }, { x: 0, y: 0, z: 0 }, {
    lightType: 'ambient',
    color: '#6a7388',
    intensity: 0.1,
    castShadow: false,
  });

  // Explicit Mirror on the left wall (its own pass; not part of the quality-driven reflection set).
  const mirror = createEnvironmentActor({
    envType: 'reflector',
    name: 'Wall Mirror',
    position: { x: -895, y: 160, z: 100 },
    rotation: { x: 0, y: 90, z: 0 },
    snapY: false,
    width: 300,
    height: 220,
    color: '#8899aa',
  });
  mirror.id = 'actor_rend_mirror';
  mirror.components[0].id = 'comp_actor_rend_mirror';
  add(mirror);

  // Two interior probes, captured once.
  [['a', -450], ['b', 450]].forEach(([k, x]) => {
    const probe = createEnvironmentActor({
      envType: 'reflectionProbe',
      name: `Reflection Probe ${k.toUpperCase()}`,
      position: { x, y: 150, z: -100 },
      snapY: false,
      influenceRadius: 600,
      textureResolution: 256,
      updateMode: 'once',
    });
    probe.id = `actor_rend_probe_${k}`;
    probe.components[0].id = `comp_actor_rend_probe_${k}`;
    add(probe);
  });

  // Explicit Planar Reflector bound to the polished floor top face (parented under it).
  const planar = createEnvironmentActor({
    envType: 'planarReflector',
    name: 'Floor Planar Reflector',
    position: { ...polished.transform.position },
    snapY: false,
    targetActorId: polished.id,
    surfaceId: 'py',
    planarMix: 0.5,
  });
  planar.id = 'actor_rend_planar';
  planar.components[0].id = 'comp_actor_rend_planar';
  if (!parentPlanarReflectorToTarget(planar, world)) throw new Error('planar reflector could not be parented');
  add(planar);

  add(new Actor({
    id: 'actor_rend_spawn',
    name: 'Player Start',
    transform: t({ x: 0, y: 0, z: 420 }, { x: 0, y: 180, z: 0 }),
    tags: ['spawn', 'gameplay'],
    components: [new PlayerSpawnComponent({ id: 'comp_actor_rend_spawn', eyeHeight: 160, moveSpeed: 450 })],
  }));

  const json = world.toJSON();
  json.name = 'Acceptance — Rendering';
  return json;
}

if (!flag('--level-only')) await createMaterials();
if (!flag('--materials-only')) {
  const json = buildLevel();
  writeFileSync(LEVEL_PATH, `${JSON.stringify(json, null, 2)}\n`);
  console.log('wrote', LEVEL_PATH, 'actors=', json.actors.length);
}
