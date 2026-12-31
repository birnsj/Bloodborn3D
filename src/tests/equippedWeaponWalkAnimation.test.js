import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { assetsFixtureDir, projectRootDir } from './helpers/fixturePaths.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { resolvePrefabInstance } from '../prefabs/prefabInstance.js';
import { findWeaponDefinitionForClip } from '../prefabs/weaponClipLookup.js';
import { extractAssetReferences } from '../assets/assetDependencies.js';
import { loadAnimationDoc } from '../player/loadAnimation.js';
import { attachEquippedWeaponVisuals, readWeaponAttachPose } from '../runtime/play/equippedWeaponVisuals.js';
import { createEquippedWeaponAnimator } from '../runtime/play/equippedWeaponAnimator.js';
import { createEquippedWeaponPlay } from '../runtime/play/equippedWeaponPlay.js';

const WALK_ID = 'anim_blockout_pistol_walk';
const PUBLIC = path.join(projectRootDir, 'public');
const WALK = { speed: 4.5, verticalSpeed: 0, grounded: true };
const STILL = { speed: 0, verticalSpeed: 0, grounded: true };
const AIR = { speed: 4.5, verticalSpeed: 4, grounded: false };

const readPrefab = (rel) => normalizePrefabDefinition(JSON.parse(readFileSync(path.join(assetsFixtureDir, rel), 'utf8')));
const readClip = (id) => JSON.parse(readFileSync(path.join(PUBLIC, 'animations', `${id}.json`), 'utf8'));
const parent = readPrefab('Engine Content/Prefabs/Weapons/prefab_weapon.json');
const blockout = readPrefab('Project Content/Prefabs/prefab_weapon_pistol_blockout.json');
const definition = resolvePrefabInstance(blockout, parent).definition;

async function setup(overrides = {}) {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 100);
  const attached = await attachEquippedWeaponVisuals({
    camera,
    definition,
    weaponAttach: { position: { x: 14, y: -11, z: -32 } },
  });
  const animator = await createEquippedWeaponAnimator({
    ...definition.weapon,
    ...overrides,
    hold: attached.hold,
    resolveAnimation: async (id) => readClip(id),
  });
  const rest = attached.animRoot.getWorldPosition(new THREE.Vector3());
  /** Offset of the gun in hold space, in meters. */
  const offset = () => attached.animRoot.getWorldPosition(new THREE.Vector3()).sub(rest);
  const run = (seconds, motion) => {
    const peak = { x: 0, y: 0 };
    for (let i = 0; i < Math.round(seconds * 60); i += 1) {
      animator.update(1 / 60, motion);
      const o = offset();
      peak.x = Math.max(peak.x, Math.abs(o.x));
      peak.y = Math.max(peak.y, Math.abs(o.y));
    }
    return peak;
  };
  return { attached, animator, offset, run };
}

describe('equipped weapon Walk animation', () => {
  it('binds the Walk clip on Blockout Pistol and tracks it as a reference', async () => {
    expect(definition.weapon.walkAnimationId).toBe(WALK_ID);
    expect(parent.weapon.walkAnimationId).toBe('');
    const refs = extractAssetReferences(blockout, { ownerId: blockout.id, ownerKind: 'prefab' });
    expect(refs.find((ref) => ref.targetId === WALK_ID)?.key).toBe('weapon.walkAnimationId');
    expect(findWeaponDefinitionForClip(WALK_ID, [definition])?.id).toBe(blockout.id);
    const clip = await loadAnimationDoc(WALK_ID, async (url) => (
      JSON.parse(readFileSync(path.join(PUBLIC, decodeURIComponent(url.split('?')[0])), 'utf8'))
    ));
    for (const track of clip.tracks) {
      const size = track.valueType === 'quaternion' ? 4 : 3;
      expect(track.values.slice(0, size)).toEqual(track.values.slice(-size));
    }
  });

  it('blends between Idle and Walk from measured movement', async () => {
    const { attached, animator, offset, run } = await setup();
    const hold = readWeaponAttachPose(attached.hold);
    animator.playEquip();
    run(0.5, STILL);
    expect(animator.getPlayingSlot()).toBe('idle');

    animator.update(1 / 60, WALK);
    expect(animator.getPlayingSlot()).toBe('walk');
    expect(Math.abs(offset().x)).toBeLessThan(0.002);
    run(0.3, WALK);
    const peak = run(0.7, WALK);
    expect(peak.x).toBeGreaterThan(0.02);
    expect(peak.x).toBeLessThan(0.025);
    expect(peak.y).toBeGreaterThan(0.01);
    expect(Math.abs(offset().z)).toBeLessThan(0.001);

    run(0.4, AIR);
    expect(animator.getPlayingSlot()).toBe('idle');
    expect(run(0.5, STILL).x).toBeLessThan(0.001);
    expect(readWeaponAttachPose(attached.hold)).toEqual(hold);
    animator.dispose();
    expect(offset().length()).toBeLessThan(1e-6);
  });

  it('keeps walking under Fire and Reload and stops on Holster', async () => {
    const { attached, animator, offset, run } = await setup();
    const play = createEquippedWeaponPlay();
    animator.playIdle();
    run(0.3, WALK);
    expect(play.canFire(animator)).toBe(true);

    const slide = attached.hold.getObjectByName('tpl_blockout_slide');
    const slideZ = slide.position.z;
    animator.playFire();
    run(0.05, WALK);
    expect(animator.getPlayingSlot()).toBe('fire');
    expect(slide.position.z).toBeGreaterThan(slideZ);
    expect(offset().length()).toBeGreaterThan(0.008);
    run(0.2, WALK);
    expect(animator.getPlayingSlot()).toBe('walk');

    expect(play.reload(animator)).toBe(true);
    expect(run(0.3, WALK).x).toBeGreaterThan(0.01);
    run(0.4, WALK);
    expect(animator.getPlayingSlot()).toBe('walk');

    expect(play.toggleHolster({ anim: animator, hold: attached.hold })).toBe(true);
    run(0.6, WALK);
    play.update({ anim: animator, hold: attached.hold });
    expect(animator.getPlayingSlot()).toBeNull();
    expect(offset().length()).toBeLessThan(1e-6);

    play.toggleHolster({ anim: animator, hold: attached.hold });
    run(0.6, WALK);
    expect(animator.getPlayingSlot()).toBe('walk');
    animator.dispose();
  });

  it('keeps Idle without a Walk clip and walks without an Idle clip', async () => {
    const noWalk = await setup({ walkAnimationId: '' });
    noWalk.animator.playIdle();
    noWalk.run(0.5, WALK);
    expect(noWalk.animator.hasWalk()).toBe(false);
    expect(noWalk.animator.getPlayingSlot()).toBe('idle');

    const onlyWalk = await setup({
      fireAnimationId: '', equipAnimationId: '', reloadAnimationId: '', holsterAnimationId: '', idleAnimationId: '',
    });
    onlyWalk.animator.playEquip();
    onlyWalk.animator.setWalking(true);
    expect(onlyWalk.run(1).x).toBeGreaterThan(0.02);
    onlyWalk.animator.setWalking(false);
    onlyWalk.run(0.3);
    expect(onlyWalk.offset().length()).toBeLessThan(1e-6);
  });
});
