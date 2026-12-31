import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { assetsFixtureDir, projectRootDir } from './helpers/fixturePaths.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { resolvePrefabInstance } from '../prefabs/prefabInstance.js';
import { WEAPON_PREFAB_ID } from '../prefabs/weaponPrefab.js';
import { extractAssetReferences } from '../assets/assetDependencies.js';
import { loadAnimationDoc } from '../player/loadAnimation.js';
import {
  attachEquippedWeaponVisuals,
  readWeaponAttachPose,
  WEAPON_ANIM_ROOT_NAME,
} from '../runtime/play/equippedWeaponVisuals.js';
import { createEquippedWeaponAnimator } from '../runtime/play/equippedWeaponAnimator.js';
import { loadResolvedPlayWeaponPrefab } from '../runtime/play/playWeapon.js';

const BLOCKOUT_ID = 'prefab_weapon_pistol_blockout';
const PUBLIC = path.join(projectRootDir, 'public');
const SLOTS = {
  fire: 'anim_blockout_pistol_fire',
  equip: 'anim_blockout_pistol_equip',
  reload: 'anim_blockout_pistol_reload',
  holster: 'anim_blockout_pistol_holster',
  idle: 'anim_blockout_pistol_idle',
};

function readPrefab(rel) {
  return normalizePrefabDefinition(JSON.parse(readFileSync(path.join(assetsFixtureDir, rel), 'utf8')));
}

function readClip(id) {
  return JSON.parse(readFileSync(path.join(PUBLIC, 'animations', `${id}.json`), 'utf8'));
}

async function attachBlockout() {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 100);
  const weapon = readPrefab('Engine Content/Prefabs/Weapons/prefab_weapon.json');
  const blockout = readPrefab('Project Content/Prefabs/prefab_weapon_pistol_blockout.json');
  const definition = resolvePrefabInstance(blockout, weapon).definition;
  const attached = await attachEquippedWeaponVisuals({
    camera,
    definition,
    weaponAttach: {
      position: { x: 14, y: -11, z: -32 },
      rotation: { x: 0, y: 8, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    },
  });
  return { attached, definition };
}

async function bindAnimator(attached, definition) {
  return createEquippedWeaponAnimator({
    hold: attached.hold,
    fireAnimationId: definition.weapon.fireAnimationId,
    equipAnimationId: definition.weapon.equipAnimationId,
    reloadAnimationId: definition.weapon.reloadAnimationId,
    holsterAnimationId: definition.weapon.holsterAnimationId,
    idleAnimationId: definition.weapon.idleAnimationId,
    resolveAnimation: async (id) => readClip(id),
  });
}

describe('equipped weapon Equip Reload Holster slots', () => {
  it('inherits the Blockout clip ids and tracks them as hard animation references', async () => {
    const weapon = readPrefab('Engine Content/Prefabs/Weapons/prefab_weapon.json');
    const blockout = readPrefab('Project Content/Prefabs/prefab_weapon_pistol_blockout.json');
    const resolved = await loadResolvedPlayWeaponPrefab({
      getPrefabDefinition: async (id) => {
        if (id === BLOCKOUT_ID) return blockout;
        if (id === WEAPON_PREFAB_ID) return weapon;
        return null;
      },
    }, BLOCKOUT_ID);
    expect(resolved.weapon.equipAnimationId).toBe(SLOTS.equip);
    expect(resolved.weapon.reloadAnimationId).toBe(SLOTS.reload);
    expect(resolved.weapon.holsterAnimationId).toBe(SLOTS.holster);
    expect(resolved.weapon.idleAnimationId).toBe(SLOTS.idle);
    expect(weapon.weapon.equipAnimationId).toBe('');
    expect(weapon.weapon.reloadAnimationId).toBe('');
    expect(weapon.weapon.holsterAnimationId).toBe('');
    expect(weapon.weapon.idleAnimationId).toBe('');

    const refs = extractAssetReferences(blockout, { ownerId: BLOCKOUT_ID, ownerKind: 'prefab' });
    expect(refs.map((ref) => `${ref.key}:${ref.targetId}`)).toEqual(expect.arrayContaining([
      `weapon.equipAnimationId:${SLOTS.equip}`,
      `weapon.reloadAnimationId:${SLOTS.reload}`,
      `weapon.holsterAnimationId:${SLOTS.holster}`,
      `weapon.idleAnimationId:${SLOTS.idle}`,
    ]));
    const engineRefs = extractAssetReferences(weapon, { ownerId: WEAPON_PREFAB_ID, ownerKind: 'prefab' });
    expect(engineRefs.some((ref) => String(ref.targetId).startsWith('anim_blockout_pistol_'))).toBe(false);
  });

  it('loads the Equip clip through the standalone path and raises into rest', async () => {
    const { attached, definition } = await attachBlockout();
    const clip = await loadAnimationDoc(SLOTS.equip, async (url) => {
      const file = path.join(PUBLIC, decodeURIComponent(url.split('?')[0]).replace(/^\//, ''));
      return JSON.parse(readFileSync(file, 'utf8'));
    });
    expect(clip?.id).toBe(SLOTS.equip);
    const animator = await bindAnimator(attached, definition);
    const holdBefore = readWeaponAttachPose(attached.hold);
    const animRoot = attached.hold.getObjectByName(WEAPON_ANIM_ROOT_NAME);

    animator.playEquip();
    animator.update(0.01);
    expect(animRoot.position.y).toBeLessThan(-0.02);
    expect(readWeaponAttachPose(attached.hold)).toEqual(holdBefore);

    for (let i = 0; i < 5; i += 1) animator.update(0.1);
    expect(animator.getPlayingSlot()).toBe('idle');
    expect(Math.abs(animRoot.position.y)).toBeLessThan(0.002);
    expect(Math.abs(animRoot.position.z)).toBeLessThan(0.002);
    expect(readWeaponAttachPose(attached.hold)).toEqual(holdBefore);

    animator.dispose();
    attached.dispose();
  });

  it('plays Reload slide and sight travel, then restores rest', async () => {
    const { attached, definition } = await attachBlockout();
    const animator = await bindAnimator(attached, definition);
    const slide = attached.hold.getObjectByName('tpl_blockout_slide');
    const sight = attached.hold.getObjectByName('tpl_blockout_sight');
    const slideRestZ = slide.position.z;
    const sightRestZ = sight.position.z;
    const holdBefore = readWeaponAttachPose(attached.hold);

    animator.playReload();
    animator.update(0.16);
    expect(slide.position.z).toBeGreaterThan(slideRestZ + 0.02);
    expect(sight.position.z - sightRestZ).toBeCloseTo(slide.position.z - slideRestZ, 5);
    expect(readWeaponAttachPose(attached.hold)).toEqual(holdBefore);

    animator.update(0.1);
    animator.update(0.1);
    animator.update(0.1);
    expect(animator.getPlayingSlot()).toBe('idle');
    expect(slide.position.z).toBeCloseTo(slideRestZ, 6);
    expect(sight.position.z).toBeCloseTo(sightRestZ, 6);

    animator.dispose();
    attached.dispose();
  });

  it('plays Holster from rest, then restores rest without moving the hold', async () => {
    const { attached, definition } = await attachBlockout();
    const animator = await bindAnimator(attached, definition);
    const animRoot = attached.hold.getObjectByName(WEAPON_ANIM_ROOT_NAME);
    const holdBefore = readWeaponAttachPose(attached.hold);

    animator.playHolster();
    animator.update(0.1);
    animator.update(0.1);
    expect(animRoot.position.y).toBeLessThan(-0.02);
    expect(readWeaponAttachPose(attached.hold)).toEqual(holdBefore);

    animator.update(0.1);
    // Holster ends below the view instead of returning to rest.
    expect(animRoot.position.y).toBeLessThan(-0.2);
    animator.update(0.1);
    expect(animator.getPlayingSlot()).toBeNull();
    expect(animRoot.position.y).toBeCloseTo(0, 6);
    expect(readWeaponAttachPose(attached.hold)).toEqual(holdBefore);

    animator.playFire();
    animator.update(0.04);
    expect(animRoot.position.y).toBeGreaterThan(0.002);
    animator.dispose();
    expect(animRoot.position.y).toBeCloseTo(0, 6);
    attached.dispose();
  });

  it('restarts Fire after Equip without accumulating transforms', async () => {
    const { attached, definition } = await attachBlockout();
    const animator = await bindAnimator(attached, definition);
    const animRoot = attached.hold.getObjectByName(WEAPON_ANIM_ROOT_NAME);
    const holdBefore = readWeaponAttachPose(attached.hold);

    animator.playEquip();
    animator.update(0.05);
    animator.playFire();
    animator.update(0.04);
    const fireY = animRoot.position.y;
    animator.playFire();
    animator.update(0.04);
    expect(animRoot.position.y).toBeCloseTo(fireY, 5);
    expect(readWeaponAttachPose(attached.hold)).toEqual(holdBefore);

    animator.dispose();
    attached.dispose();
  });
});
