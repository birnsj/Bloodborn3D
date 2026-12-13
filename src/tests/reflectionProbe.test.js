import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  createMaterialDefinition,
  normalizeMaterialDefinition,
  effectiveEnvMapIntensity,
} from '../materials/MaterialDefinition.js';
import { createThreeMaterial } from '../runtime/materialFactory.js';
import {
  EnvironmentComponent,
  normalizeEnvironmentFields,
} from '../components/EnvironmentComponent.js';
import { createEnvironmentActor } from '../editor/environmentFactory.js';
import { CREATION_CATEGORIES } from '../editor/creation/creationTools.js';
import { createThreeEnvironmentFromComponent, assignReflectionProbeEnvMaps } from '../runtime/createThreeEnvironment.js';
import { serializeLevel } from '../serialization/LevelSerializer.js';
import { deserializeLevel } from '../serialization/LevelDeserializer.js';
import { World } from '../core/World.js';
import { MODULE_HELP } from '../ui/hoverHelp/helpModules.js';

describe('Reflective materials', () => {
  it('soft-default: missing reflective stays on for legacy disk JSON', () => {
    const legacy = normalizeMaterialDefinition({ id: 'mat_old', name: 'Old' });
    expect(legacy.reflective).toBe(true);
    expect(effectiveEnvMapIntensity(legacy)).toBe(legacy.envMapIntensity);
  });

  it('createMaterialDefinition defaults reflective off (opt-in)', () => {
    const created = createMaterialDefinition({ id: 'mat_new', name: 'New' });
    expect(created.reflective).toBe(false);
    expect(effectiveEnvMapIntensity(created)).toBe(0);
  });

  it('envMapIntensity is the only IBL authority (the retired reflective flag does not gate)', () => {
    const def = createMaterialDefinition({
      id: 'mat_matte',
      reflective: false,
      envMapIntensity: 2.5,
    });
    expect(def.reflective).toBe(false);
    expect(effectiveEnvMapIntensity(def)).toBe(2.5);
  });

  it('normalize maps an asset that had reflective off to envMapIntensity 0 (same look)', () => {
    const def = normalizeMaterialDefinition({
      id: 'mat_explicit_off',
      reflective: false,
      envMapIntensity: 2,
    });
    expect(def.envMapIntensity).toBe(0);
    expect(effectiveEnvMapIntensity(def)).toBe(0);
    const on = normalizeMaterialDefinition({ id: 'mat_on', reflective: true, envMapIntensity: 2 });
    expect(effectiveEnvMapIntensity(on)).toBe(2);
    const missing = normalizeMaterialDefinition({ id: 'mat_missing' });
    expect(effectiveEnvMapIntensity(missing)).toBe(1);
  });

  it('createThreeMaterial stamps bbReflective and zero intensity when off', async () => {
    const on = await createThreeMaterial(
      createMaterialDefinition({ id: 'mat_on', reflective: true, envMapIntensity: 1.4 }),
      () => null,
    );
    expect(on.userData.bbReflective).toBe(true);
    expect(on.envMapIntensity).toBeCloseTo(1.4);
    on.dispose();

    const off = await createThreeMaterial(
      createMaterialDefinition({ id: 'mat_off', reflective: false, envMapIntensity: 1.4 }),
      () => null,
    );
    expect(off.userData.bbReflective).toBe(false);
    expect(off.envMapIntensity).toBe(0);
    off.dispose();
  });
});

describe('Reflection Probe environment data', () => {
  it('normalizes reflectionProbe fields with defaults', () => {
    const n = normalizeEnvironmentFields({ envType: 'reflectionProbe' });
    expect(n.envType).toBe('reflectionProbe');
    expect(n.influenceRadius).toBe(200);
    expect(n.textureResolution).toBeGreaterThanOrEqual(128);
    // A probe captures once by default; realtime (six scene renders per capture) is opt-in.
    expect(n.updateMode).toBe('once');
    // toLowerCase must not collapse camelCase env types to water2.
    expect(normalizeEnvironmentFields({ envType: 'ReflectionProbe' }).envType).toBe('reflectionProbe');
  });

  it('factory creates upright probe actor', () => {
    const actor = createEnvironmentActor({
      envType: 'reflectionProbe',
      position: { x: 50, y: 25, z: 0 },
      influenceRadius: 350,
      updateMode: 'once',
    });
    const env = actor.getComponent('Environment');
    expect(env.envType).toBe('reflectionProbe');
    expect(env.influenceRadius).toBe(350);
    expect(env.updateMode).toBe('once');
    expect(actor.transform.rotation).toEqual({ x: 0, y: 0, z: 0 });
    expect(actor.tags).toContain('reflectionProbe');
  });

  it('round-trips probe fields through level serialize', () => {
    const world = new World({ name: 'Probe' });
    world.addActor(createEnvironmentActor({
      envType: 'reflectionProbe',
      influenceRadius: 420,
      textureResolution: 128,
      updateMode: 'once',
    }));
    const restored = deserializeLevel(serializeLevel(world));
    const env = restored.actors[0].getComponent('Environment');
    expect(env.envType).toBe('reflectionProbe');
    expect(env.influenceRadius).toBe(420);
    expect(env.textureResolution).toBe(128);
    expect(env.updateMode).toBe('once');
  });

  it('registers Reflection Probe on the Environment creation toolbar after Mirror', () => {
    const envCat = CREATION_CATEGORIES.find((c) => c.id === 'environment');
    const ids = envCat.tools.map((t) => t.envType);
    expect(ids).toContain('reflectionProbe');
    expect(ids.indexOf('reflectionProbe')).toBeGreaterThan(ids.indexOf('reflector'));
    const tool = envCat.tools.find((t) => t.envType === 'reflectionProbe');
    expect(tool.placement).toBe('upright');
    expect(tool.helpId).toBe('toolbar.reflectionProbe');
  });

  it('Creation toolbar drag payload includes envType (not dropped as water2)', async () => {
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const path = await import('node:path');
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
    const src = readFileSync(path.join(root, 'src/editor/creation/CreationToolbar.jsx'), 'utf8');
    expect(src).toMatch(/envType:\s*t\.envType/);
    expect(src).toMatch(/primitive:\s*t\.primitive/);
  });

  it('environment finish stamps actorId on meshes so probes are viewport-selectable', async () => {
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const path = await import('node:path');
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
    const src = readFileSync(path.join(root, 'src/runtime/sceneView/lightEnvironmentVisuals.js'), 'utf8');
    expect(src).toMatch(/built\.root\.traverse/);
    expect(src).toMatch(/_stampActorVisual\(obj,\s*actor\.id\)/);
    expect(src).toMatch(/obj\.userData\.pickable\s*=\s*true/);
  });

  it('registers hover help for Reflective, Reflection Probe, and SSR', () => {
    expect(MODULE_HELP['materials.reflective']?.title).toMatch(/Reflective/);
    expect(MODULE_HELP['materials.envMapIntensity']?.title).toBe('Env Map Intensity');
    expect(MODULE_HELP['materials.planarMix']?.title).toMatch(/Planar Mix/);
    expect(MODULE_HELP['materials.reflection.roughness']?.title).toMatch(/Roughness/);
    expect(MODULE_HELP['materials.reflection.metalness']?.title).toMatch(/Metalness/);
    expect(MODULE_HELP['world.postProcessing.ssr']?.body).toMatch(/roughness/i);
    expect(MODULE_HELP['toolbar.reflectionProbe']?.title).toBe('Reflection Probe');
    expect(MODULE_HELP['details.environment.reflectionProbe']?.title).toBe('Reflection Probe');
    expect(MODULE_HELP['world.postProcessing.ssr']?.title).toBe('SSR');
  });

  it('EnvironmentComponent JSON keeps probe fields', () => {
    const comp = new EnvironmentComponent({
      envType: 'reflectionProbe',
      influenceRadius: 180,
      updateMode: 'once',
      textureResolution: 256,
    });
    const json = comp.toJSON();
    expect(json.envType).toBe('reflectionProbe');
    expect(json.influenceRadius).toBe(180);
    expect(json.updateMode).toBe('once');
    const again = EnvironmentComponent.fromJSON(json);
    expect(again.influenceRadius).toBe(180);
    expect(again.updateMode).toBe('once');
  });
});

describe('Reflection Probe runtime', () => {
  it('builds chrome sphere + cube RT and disposes once', async () => {
    const built = await createThreeEnvironmentFromComponent({
      envType: 'reflectionProbe',
      width: 100,
      influenceRadius: 200,
      textureResolution: 128,
      updateMode: 'once',
      color: '#ffffff',
    });
    expect(built.kind).toBe('reflectionProbe');
    expect(built.root.userData.bbReflectionProbe).toBe(true);
    // Empty cube RTs are black — not published for assignment until capture.
    expect(built.root.userData.bbProbeReady).toBe(false);
    expect(built.root.userData.bbProbeCubeTexture).toBeNull();
    expect(typeof built.root.userData.bbEnvTick).toBe('function');
    const proxy = built.root.userData.bbProbeProxyMesh;
    expect(proxy?.isMesh).toBe(true);
    expect(proxy.material.metalness).toBe(1);
    expect(proxy.material.roughness).toBeCloseTo(0.04);
    // Pivot is the sphere centre (gizmo in the middle).
    expect(proxy.position.y).toBe(0);
    expect(proxy.geometry.type).toBe('SphereGeometry');
    expect(() => {
      built.dispose();
      built.dispose();
    }).not.toThrow();
    expect(built.root.userData.bbProbeCubeTexture).toBeNull();
  });

  it('does not assign envMap from a probe that has not captured yet', () => {
    const scene = new THREE.Scene();
    const probe = new THREE.Group();
    probe.userData.bbReflectionProbe = true;
    probe.userData.bbProbeReady = false;
    probe.userData.bbProbeCubeTexture = { uuid: 'empty-black' };
    probe.userData.bbProbeRadiusM = 5;
    scene.add(probe);
    const mat = new THREE.MeshStandardMaterial();
    mat.userData.bbReflective = true;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), mat);
    scene.add(mesh);
    scene.updateMatrixWorld(true);
    assignReflectionProbeEnvMaps(scene);
    expect(mat.envMap).toBeNull();
    mat.dispose();
    mesh.geometry.dispose();
  });

  it('assignReflectionProbeEnvMaps picks nearest probe inside radius', () => {
    const scene = new THREE.Scene();

    const texA = { uuid: 'tex-a' };
    const texB = { uuid: 'tex-b' };
    const probeA = new THREE.Group();
    probeA.position.set(0, 0, 0);
    probeA.userData.bbReflectionProbe = true;
    probeA.userData.bbProbeReady = true;
    probeA.userData.bbProbeCubeTexture = texA;
    probeA.userData.bbProbeRadiusM = 2;
    const probeB = new THREE.Group();
    probeB.position.set(3, 0, 0);
    probeB.userData.bbReflectionProbe = true;
    probeB.userData.bbProbeReady = true;
    probeB.userData.bbProbeCubeTexture = texB;
    probeB.userData.bbProbeRadiusM = 2;
    scene.add(probeA, probeB);
    scene.updateMatrixWorld(true);

    const mat = new THREE.MeshStandardMaterial();
    mat.userData.bbReflective = true;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), mat);
    mesh.position.set(0.5, 0, 0);
    scene.add(mesh);
    scene.updateMatrixWorld(true);

    assignReflectionProbeEnvMaps(scene);
    expect(mat.envMap).toBe(texA);
    expect(mat.userData.bbProbeEnvAssigned).toBe(true);

    mesh.position.set(2.6, 0, 0);
    scene.updateMatrixWorld(true);
    assignReflectionProbeEnvMaps(scene);
    expect(mat.envMap).toBe(texB);

    mesh.position.set(10, 0, 0);
    scene.updateMatrixWorld(true);
    assignReflectionProbeEnvMaps(scene);
    expect(mat.envMap).toBeNull();
    expect(mat.userData.bbProbeEnvAssigned).toBe(false);

    mat.dispose();
    mesh.geometry.dispose();
  });

  it('assigns probes regardless of the retired Reflective flag (intensity 0 hides the effect)', () => {
    const scene = new THREE.Scene();
    const tex = { uuid: 'tex' };
    const probe = new THREE.Group();
    probe.userData.bbReflectionProbe = true;
    probe.userData.bbProbeReady = true;
    probe.userData.bbProbeCubeTexture = tex;
    probe.userData.bbProbeRadiusM = 5;
    scene.add(probe);

    const mat = new THREE.MeshStandardMaterial();
    mat.userData.bbReflective = false;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), mat);
    scene.add(mesh);
    scene.updateMatrixWorld(true);

    assignReflectionProbeEnvMaps(scene);
    expect(mat.envMap).toBe(tex);
    mat.dispose();
    mesh.geometry.dispose();
  });
});
