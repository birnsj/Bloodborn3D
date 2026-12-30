import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { assetsFixtureDir, projectRootDir } from './helpers/fixturePaths.js';
import { toMeters } from '../core/units.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { resolvePrefabInstance } from '../prefabs/prefabInstance.js';
import { WEAPON_PREFAB_ID } from '../prefabs/weaponPrefab.js';
import { normalizeAnimationClip } from '../animation/animationClipSchema.js';
import { extractAssetReferences } from '../assets/assetDependencies.js';
import { loadAnimationDoc } from '../player/loadAnimation.js';
import {
  attachEquippedWeaponVisuals,
  readWeaponAttachPose,
  WEAPON_ANIM_ROOT_NAME,
} from '../runtime/play/equippedWeaponVisuals.js';
import { createEquippedWeaponFireAnimator } from '../runtime/play/equippedWeaponAnimator.js';
import { loadResolvedPlayWeaponPrefab } from '../runtime/play/playWeapon.js';

const BLOCKOUT_ID = 'prefab_weapon_pistol_blockout';
const FIRE_CLIP_ID = 'anim_blockout_pistol_fire';
const PUBLIC = path.join(projectRootDir, 'public');

function readPrefab(rel) {
  return normalizePrefabDefinition(JSON.parse(readFileSync(path.join(assetsFixtureDir, rel), 'utf8')));
}

function readFireClip() {
  return normalizeAnimationClip(JSON.parse(readFileSync(
    path.join(PUBLIC, 'animations', `${FIRE_CLIP_ID}.json`),
    'utf8',
  )));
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
  return { camera, attached, definition };
}

function snapshotHold(hold) {
  return {
    position: hold.position.clone(),
    quaternion: hold.quaternion.clone(),
    scale: hold.scale.clone(),
    attach: readWeaponAttachPose(hold),
  };
}

describe('equipped weapon Fire animation', () => {
  it('inherits fireAnimationId on the Blockout Pistol and tracks the clip as a hard reference', async () => {
    const weapon = readPrefab('Engine Content/Prefabs/Weapons/prefab_weapon.json');
    const blockout = readPrefab('Project Content/Prefabs/prefab_weapon_pistol_blockout.json');
    const resolved = await loadResolvedPlayWeaponPrefab({
      getPrefabDefinition: async (id) => {
        if (id === BLOCKOUT_ID) return blockout;
        if (id === WEAPON_PREFAB_ID) return weapon;
        return null;
      },
    }, BLOCKOUT_ID);
    expect(resolved.weapon.fireAnimationId).toBe(FIRE_CLIP_ID);
    expect(blockout.overrides['weapon.fireAnimationId']).toBe(FIRE_CLIP_ID);

    const refs = extractAssetReferences(blockout, { ownerId: BLOCKOUT_ID, ownerKind: 'prefab' });
    expect(refs.map((ref) => `${ref.key}:${ref.targetId}`)).toContain(`weapon.fireAnimationId:${FIRE_CLIP_ID}`);
    expect(refs.find((ref) => ref.targetId === FIRE_CLIP_ID)?.soft).toBe(false);

    const engineRefs = extractAssetReferences(weapon, { ownerId: WEAPON_PREFAB_ID, ownerKind: 'prefab' });
    expect(engineRefs.some((ref) => ref.targetId === FIRE_CLIP_ID)).toBe(false);
  });

  it('loads the Fire clip through the standalone animation path and plays it on the weapon hold', async () => {
    const { attached } = await attachBlockout();
    const clip = await loadAnimationDoc(FIRE_CLIP_ID, async (url) => {
      const file = path.join(PUBLIC, decodeURIComponent(url.split('?')[0]).replace(/^\//, ''));
      return JSON.parse(readFileSync(file, 'utf8'));
    });
    expect(clip?.id).toBe(FIRE_CLIP_ID);
    expect(clip.duration).toBeCloseTo(0.15, 5);

    const animator = await createEquippedWeaponFireAnimator({
      hold: attached.hold,
      fireAnimationId: FIRE_CLIP_ID,
      resolveAnimation: async () => clip,
    });
    expect(animator).toBeTruthy();

    const holdBefore = snapshotHold(attached.hold);
    const animRoot = attached.hold.getObjectByName(WEAPON_ANIM_ROOT_NAME);
    const slide = attached.hold.getObjectByName('tpl_blockout_slide');
    const sight = attached.hold.getObjectByName('tpl_blockout_sight');
    const slideRestZ = slide.position.z;
    const sightRestZ = sight.position.z;
    expect(slideRestZ).toBeCloseTo(toMeters(-7), 6);
    expect(sightRestZ).toBeCloseTo(toMeters(-13.6), 6);

    animator.playFire();
    animator.update(0.04);
    expect(animRoot.position.y).toBeGreaterThan(0.002);
    expect(animRoot.position.z).toBeGreaterThan(0.003);
    expect(slide.position.z).toBeGreaterThan(slideRestZ + 0.01);
    expect(sight.position.z - sightRestZ).toBeCloseTo(slide.position.z - slideRestZ, 5);
    expect(attached.hold.position.equals(holdBefore.position)).toBe(true);
    expect(attached.hold.quaternion.equals(holdBefore.quaternion)).toBe(true);
    expect(readWeaponAttachPose(attached.hold)).toEqual(holdBefore.attach);

    animator.update(0.08);
    animator.update(0.08);
    expect(animRoot.position.x).toBeCloseTo(0, 6);
    expect(animRoot.position.y).toBeCloseTo(0, 6);
    expect(animRoot.position.z).toBeCloseTo(0, 6);
    expect(slide.position.z).toBeCloseTo(slideRestZ, 6);
    expect(sight.position.z).toBeCloseTo(sightRestZ, 6);
    expect(readWeaponAttachPose(attached.hold)).toEqual(holdBefore.attach);

    animator.dispose();
    attached.dispose();
  });

  it('restarts repeated shots from rest without accumulating transforms', async () => {
    const { attached } = await attachBlockout();
    const clip = readFireClip();
    const animator = await createEquippedWeaponFireAnimator({
      hold: attached.hold,
      fireAnimationId: FIRE_CLIP_ID,
      resolveAnimation: async () => clip,
    });
    const slide = attached.hold.getObjectByName('tpl_blockout_slide');
    const animRoot = attached.hold.getObjectByName(WEAPON_ANIM_ROOT_NAME);
    const holdBefore = snapshotHold(attached.hold);

    animator.playFire();
    animator.update(0.04);
    const firstKick = animRoot.position.z;
    const firstSlide = slide.position.z;
    animator.playFire();
    animator.update(0.04);
    expect(animRoot.position.z).toBeCloseTo(firstKick, 5);
    expect(slide.position.z).toBeCloseTo(firstSlide, 5);

    animator.update(0.08);
    animator.update(0.08);
    animator.playFire();
    animator.update(0.04);
    expect(animRoot.position.z).toBeCloseTo(firstKick, 5);
    expect(slide.position.z).toBeCloseTo(firstSlide, 5);

    animator.update(0.08);
    animator.update(0.08);
    expect(animRoot.position.z).toBeCloseTo(0, 6);
    expect(slide.position.z).toBeCloseTo(toMeters(-7), 6);
    expect(readWeaponAttachPose(attached.hold)).toEqual(holdBefore.attach);

    animator.dispose();
    attached.dispose();
  });

  it('leaves the authored rest pose when the clip is missing and keeps the hold after dispose', async () => {
    const { attached } = await attachBlockout();
    const missing = await createEquippedWeaponFireAnimator({
      hold: attached.hold,
      fireAnimationId: 'anim_missing_fire',
      resolveAnimation: async () => null,
    });
    expect(missing).toBeNull();
    const slide = attached.hold.getObjectByName('tpl_blockout_slide');
    expect(slide.position.z).toBeCloseTo(toMeters(-7), 6);

    const animator = await createEquippedWeaponFireAnimator({
      hold: attached.hold,
      fireAnimationId: FIRE_CLIP_ID,
      resolveAnimation: async () => readFireClip(),
    });
    animator.playFire();
    animator.update(0.04);
    animator.dispose();
    expect(attached.hold.parent).toBeTruthy();
    expect(attached.hold.getObjectByName(WEAPON_ANIM_ROOT_NAME).position.z).toBeCloseTo(0, 6);
    expect(slide.position.z).toBeCloseTo(toMeters(-7), 6);
    attached.dispose();
  });
});
