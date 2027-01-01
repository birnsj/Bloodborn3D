import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { assetsFixtureDir, projectRootDir } from './helpers/fixturePaths.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { resolvePrefabInstance } from '../prefabs/prefabInstance.js';
import { findWeaponDefinitionForClip } from '../prefabs/weaponClipLookup.js';
import { createWeaponRestClipTracks } from '../animation/weaponClipKeys.js';
import { animationDocToThreeClip, seekClipAction } from '../editor/animation/clipThreeBridge.js';
import {
  createEquippedWeaponActorVisuals,
  WEAPON_ANIM_ROOT_NAME,
} from '../runtime/play/equippedWeaponVisuals.js';

const PUBLIC = path.join(projectRootDir, 'public');

function readPrefab(rel) {
  return normalizePrefabDefinition(JSON.parse(readFileSync(path.join(assetsFixtureDir, rel), 'utf8')));
}

describe('Motion Shop weapon clip preview', () => {
  it('looks up the Blockout Pistol from a weapon clip and prefers the lowest prefab id', () => {
    const weapon = readPrefab('Engine Content/Prefabs/Weapons/prefab_weapon.json');
    const pistol = readPrefab('Engine Content/Prefabs/Weapons/prefab_weapon_pistol.json');
    const blockout = readPrefab('Project Content/Prefabs/prefab_weapon_pistol_blockout.json');
    const resolvedBlockout = resolvePrefabInstance(blockout, weapon).definition;
    const resolvedPistol = resolvePrefabInstance(pistol, weapon).definition;
    expect(findWeaponDefinitionForClip('anim_blockout_pistol_fire', [
      resolvedPistol,
      resolvedBlockout,
      weapon,
    ])?.id).toBe('prefab_weapon_pistol_blockout');
    expect(findWeaponDefinitionForClip('anim_blockout_pistol_fire', [
      { ...resolvedBlockout, id: 'prefab_z_gun' },
      { ...resolvedBlockout, id: 'prefab_a_gun' },
    ])?.id).toBe('prefab_a_gun');
  });

  it('binds a Fire clip onto the same weapon node names Play uses', async () => {
    const weapon = readPrefab('Engine Content/Prefabs/Weapons/prefab_weapon.json');
    const blockout = readPrefab('Project Content/Prefabs/prefab_weapon_pistol_blockout.json');
    const definition = resolvePrefabInstance(blockout, weapon).definition;
    const root = new THREE.Group();
    const animRoot = new THREE.Group();
    animRoot.name = WEAPON_ANIM_ROOT_NAME;
    root.add(animRoot);
    const visuals = createEquippedWeaponActorVisuals({ firstPersonLayer: false });
    animRoot.add(visuals.root);
    await visuals.sync({ definition });
    expect(root.getObjectByName('tpl_blockout_slide')).toBeTruthy();
    expect(root.getObjectByName('sock_blockout_grip')).toBeTruthy();

    const doc = JSON.parse(readFileSync(path.join(PUBLIC, 'animations', 'anim_blockout_pistol_fire.json'), 'utf8'));
    const clip = animationDocToThreeClip(doc);
    const mixer = new THREE.AnimationMixer(root);
    const action = mixer.clipAction(clip);
    action.play();
    const slide = root.getObjectByName('tpl_blockout_slide');
    const restZ = slide.position.z;
    mixer.update(0.04);
    expect(slide.position.z).not.toBeCloseTo(restZ, 5);
    expect(animRoot.position.y).toBeGreaterThan(0);
    visuals.dispose();
  });

  it('seeks a paused looping weapon clip to the playhead, including clip end', async () => {
    const weapon = readPrefab('Engine Content/Prefabs/Weapons/prefab_weapon.json');
    const blockout = readPrefab('Project Content/Prefabs/prefab_weapon_pistol_blockout.json');
    const definition = resolvePrefabInstance(blockout, weapon).definition;
    const root = new THREE.Group();
    const animRoot = new THREE.Group();
    animRoot.name = WEAPON_ANIM_ROOT_NAME;
    root.add(animRoot);
    const visuals = createEquippedWeaponActorVisuals({ firstPersonLayer: false });
    animRoot.add(visuals.root);
    await visuals.sync({ definition });

    const doc = JSON.parse(readFileSync(path.join(PUBLIC, 'animations', 'anim_blockout_pistol_fire.json'), 'utf8'));
    const clip = animationDocToThreeClip(doc);
    const mixer = new THREE.AnimationMixer(root);
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.play();
    action.paused = true;
    const slide = root.getObjectByName('tpl_blockout_slide');
    seekClipAction(mixer, action, 0);
    const restZ = slide.position.z;
    seekClipAction(mixer, action, 0.04);
    expect(action.paused).toBe(true);
    expect(action.time).toBeCloseTo(0.04);
    expect(slide.position.z).not.toBeCloseTo(restZ, 5);
    seekClipAction(mixer, action, doc.duration);
    expect(action.time).toBeCloseTo(doc.duration);
    visuals.dispose();
  });

  it('builds rest tracks whose slide Z matches the Blockout prefab rest pose', () => {
    const weapon = readPrefab('Engine Content/Prefabs/Weapons/prefab_weapon.json');
    const blockout = readPrefab('Project Content/Prefabs/prefab_weapon_pistol_blockout.json');
    const definition = resolvePrefabInstance(blockout, weapon).definition;
    const tracks = createWeaponRestClipTracks(definition);
    const slide = tracks.find((t) => t.path === 'tpl_blockout_slide.position');
    expect(slide.values[2]).toBeCloseTo(-0.07);
  });
});
