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
import { createEquippedWeaponPlay } from '../runtime/play/equippedWeaponPlay.js';
import { loadResolvedPlayWeaponPrefab } from '../runtime/play/playWeapon.js';

const BLOCKOUT_ID = 'prefab_weapon_pistol_blockout';
const IDLE_CLIP_ID = 'anim_blockout_pistol_idle';
const PUBLIC = path.join(projectRootDir, 'public');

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

function poseOf(node) {
  return {
    x: node.position.x,
    y: node.position.y,
    z: node.position.z,
    qx: node.quaternion.x,
    qy: node.quaternion.y,
    qz: node.quaternion.z,
    qw: node.quaternion.w,
  };
}

describe('equipped weapon Idle animation', () => {
  it('inherits idleAnimationId on the Blockout Pistol and tracks the clip as a hard reference', async () => {
    const weapon = readPrefab('Engine Content/Prefabs/Weapons/prefab_weapon.json');
    const blockout = readPrefab('Project Content/Prefabs/prefab_weapon_pistol_blockout.json');
    const resolved = await loadResolvedPlayWeaponPrefab({
      getPrefabDefinition: async (id) => {
        if (id === BLOCKOUT_ID) return blockout;
        if (id === WEAPON_PREFAB_ID) return weapon;
        return null;
      },
    }, BLOCKOUT_ID);
    expect(resolved.weapon.idleAnimationId).toBe(IDLE_CLIP_ID);
    expect(blockout.overrides['weapon.idleAnimationId']).toBe(IDLE_CLIP_ID);
    expect(weapon.weapon.idleAnimationId).toBe('');

    const refs = extractAssetReferences(blockout, { ownerId: BLOCKOUT_ID, ownerKind: 'prefab' });
    expect(refs.map((ref) => `${ref.key}:${ref.targetId}`)).toContain(`weapon.idleAnimationId:${IDLE_CLIP_ID}`);
    expect(refs.find((ref) => ref.targetId === IDLE_CLIP_ID)?.soft).toBe(false);

    const engineRefs = extractAssetReferences(weapon, { ownerId: WEAPON_PREFAB_ID, ownerKind: 'prefab' });
    expect(engineRefs.some((ref) => ref.targetId === IDLE_CLIP_ID)).toBe(false);
  });

  it('loads a seamless subtle Idle loop through the standalone animation path', async () => {
    const clip = await loadAnimationDoc(IDLE_CLIP_ID, async (url) => {
      const file = path.join(PUBLIC, decodeURIComponent(url.split('?')[0]).replace(/^\//, ''));
      return JSON.parse(readFileSync(file, 'utf8'));
    });
    expect(clip?.id).toBe(IDLE_CLIP_ID);
    expect(clip.duration).toBeCloseTo(2.4, 5);
    const position = clip.tracks.find((track) => track.path === 'equipped-weapon-anim.position');
    const rotation = clip.tracks.find((track) => track.path === 'equipped-weapon-anim.quaternion');
    expect(position.times[0]).toBe(0);
    expect(position.times.at(-1)).toBe(2.4);
    expect(position.values.slice(0, 3)).toEqual(position.values.slice(-3));
    expect(rotation.values.slice(0, 4)).toEqual(rotation.values.slice(-4));
    const ys = [];
    for (let i = 1; i < position.values.length; i += 3) ys.push(Math.abs(position.values[i]));
    expect(Math.max(...ys)).toBeGreaterThan(0.004);
    expect(Math.max(...ys)).toBeLessThan(0.008);
  });

  it('starts Idle after Equip, Fire and Reload without moving weaponAttach', async () => {
    const { attached, definition } = await attachBlockout();
    const animator = await bindAnimator(attached, definition);
    const animRoot = attached.hold.getObjectByName(WEAPON_ANIM_ROOT_NAME);
    const holdBefore = readWeaponAttachPose(attached.hold);

    animator.playEquip();
    for (let i = 0; i < 10; i += 1) animator.update(0.05);
    expect(animator.getPlayingSlot()).toBe('idle');
    expect(animator.isPlaying()).toBe(false);
    for (let i = 0; i < 6; i += 1) animator.update(0.1);
    expect(animRoot.position.y).toBeGreaterThan(0.0024);
    expect(animRoot.position.y).toBeLessThan(0.008);
    expect(readWeaponAttachPose(attached.hold)).toEqual(holdBefore);

    const slide = attached.hold.getObjectByName('tpl_blockout_slide');
    const slideZ = slide.position.z;
    animator.playFire();
    expect(animator.getPlayingSlot()).toBe('fire');
    expect(animator.isPlaying()).toBe(true);
    animator.update(0.06);
    expect(slide.position.z).toBeGreaterThan(slideZ + 0.005);
    for (let i = 0; i < 6; i += 1) animator.update(0.05);
    expect(animator.getPlayingSlot()).toBe('idle');
    expect(readWeaponAttachPose(attached.hold)).toEqual(holdBefore);

    animator.playReload();
    expect(animator.getPlayingSlot()).toBe('reload');
    for (let i = 0; i < 12; i += 1) animator.update(0.05);
    expect(animator.getPlayingSlot()).toBe('idle');
    expect(readWeaponAttachPose(attached.hold)).toEqual(holdBefore);

    animator.dispose();
    attached.dispose();
  });

  it('stops Idle when holstered and resumes after drawing', async () => {
    const { attached, definition } = await attachBlockout();
    const animator = await bindAnimator(attached, definition);
    const play = createEquippedWeaponPlay();
    const animRoot = attached.hold.getObjectByName(WEAPON_ANIM_ROOT_NAME);
    const holdBefore = readWeaponAttachPose(attached.hold);

    animator.playEquip();
    for (let i = 0; i < 10; i += 1) animator.update(0.05);
    expect(animator.getPlayingSlot()).toBe('idle');
    expect(play.reload(animator)).toBe(true);
    for (let i = 0; i < 12; i += 1) animator.update(0.05);
    expect(animator.getPlayingSlot()).toBe('idle');

    expect(play.toggleHolster({ anim: animator, hold: attached.hold })).toBe(true);
    expect(animator.getPlayingSlot()).toBe('holster');
    for (let i = 0; i < 8; i += 1) {
      animator.update(0.05);
      play.update({ anim: animator, hold: attached.hold });
    }
    expect(play.isDrawn()).toBe(false);
    expect(attached.hold.visible).toBe(false);
    expect(animator.getPlayingSlot()).toBeNull();
    animator.update(0.6);
    expect(animator.getPlayingSlot()).toBeNull();
    expect(animRoot.position.y).toBeCloseTo(0, 6);

    expect(play.toggleHolster({ anim: animator, hold: attached.hold })).toBe(true);
    expect(attached.hold.visible).toBe(true);
    expect(animator.getPlayingSlot()).toBe('equip');
    for (let i = 0; i < 10; i += 1) animator.update(0.05);
    expect(animator.getPlayingSlot()).toBe('idle');
    expect(play.canFire(animator)).toBe(true);
    expect(readWeaponAttachPose(attached.hold)).toEqual(holdBefore);

    animator.dispose();
    attached.dispose();
  });

  it('loops Idle without snapping or accumulating transforms', async () => {
    const { attached, definition } = await attachBlockout();
    const animator = await bindAnimator(attached, definition);
    const animRoot = attached.hold.getObjectByName(WEAPON_ANIM_ROOT_NAME);
    const holdBefore = readWeaponAttachPose(attached.hold);

    animator.playIdle();
    for (let i = 0; i < 6; i += 1) animator.update(0.1);
    const first = poseOf(animRoot);
    expect(first.y).toBeGreaterThan(0.0006);

    for (let i = 0; i < 24; i += 1) animator.update(0.1);
    const looped = poseOf(animRoot);
    expect(looped.y).toBeCloseTo(first.y, 4);
    expect(looped.z).toBeCloseTo(first.z, 4);
    expect(looped.qx).toBeCloseTo(first.qx, 4);

    const beforeFire = poseOf(animRoot);
    animator.playFire();
    animator.update(0.02);
    const afterFire = poseOf(animRoot);
    const jump = Math.hypot(afterFire.x - beforeFire.x, afterFire.y - beforeFire.y, afterFire.z - beforeFire.z);
    expect(jump).toBeLessThan(0.004);
    expect(readWeaponAttachPose(attached.hold)).toEqual(holdBefore);

    animator.dispose();
    expect(animRoot.position.y).toBeCloseTo(0, 6);
    attached.dispose();
  });
});
