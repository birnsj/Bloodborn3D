/**
 * Player Character locomotion animation: engine-neutral settings, the state rule, dependency tracking,
 * and the mixer-backed animator (real THREE.AnimationMixer on a small skeleton, no GPU).
 */
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { buildDependencyGraph, createDependencyIndex, referenceKeyLabel } from '../assets/assetDependencies.js';
import { normalizeCharacterSettings } from '../characters/characterSchema.js';
import {
  LOCOMOTION_DEFAULTS,
  createLocomotionMemory,
  locomotionClipIds,
  normalizeLocomotionSettings,
  resolveAvailableState,
  stepLocomotion,
} from '../characters/locomotion.js';
import {
  createPlayerCharacterAnimator,
  measureRigMatch,
  samplePlayerMotion,
} from '../runtime/play/playerCharacterAnimator.js';

describe('locomotion settings', () => {
  it('is absent unless something is configured, so existing Character documents keep their shape', () => {
    expect(normalizeLocomotionSettings(undefined)).toBeNull();
    expect(normalizeLocomotionSettings({})).toBeNull();
    expect(normalizeLocomotionSettings({ idleAnimationId: '  ' })).toBeNull();
    expect(normalizeCharacterSettings({ defaultClip: null })).toEqual({ defaultClip: null });
    expect(normalizeCharacterSettings(undefined)).toEqual({ defaultClip: null });
  });

  it('keeps only known keys, trims ids and clamps numbers', () => {
    expect(normalizeLocomotionSettings({
      idleAnimationId: ' anim_idle ',
      runAnimationId: 'anim_run',
      bogusAnimationId: 'anim_x',
      runSpeedThreshold: 999,
      blendSeconds: -3,
      playbackSpeed: 'fast',
    })).toEqual({ idleAnimationId: 'anim_idle', runAnimationId: 'anim_run', runSpeedThreshold: 50, blendSeconds: 0 });
  });

  it('round-trips through the Character settings normaliser and lists bound states', () => {
    const settings = normalizeCharacterSettings({ defaultClip: 'anim_a', locomotion: { walkAnimationId: 'anim_w', landAnimationId: 'anim_l' } });
    expect(settings.locomotion).toEqual({ walkAnimationId: 'anim_w', landAnimationId: 'anim_l' });
    expect(normalizeCharacterSettings(settings)).toEqual(settings);
    expect(locomotionClipIds(settings.locomotion)).toEqual({ walk: 'anim_w', land: 'anim_l' });
  });
});

describe('locomotion state rule', () => {
  const run = (memory, sample, cfg, dt = 1 / 60) => stepLocomotion(memory, sample, cfg, dt);
  const ground = (speed) => ({ speed, verticalSpeed: 0, grounded: true });

  it('picks idle / walk / run from measured horizontal speed', () => {
    const m = createLocomotionMemory();
    expect(run(m, ground(0)).wanted).toBe('idle');
    expect(run(m, ground(LOCOMOTION_DEFAULTS.idleSpeed - 0.01)).wanted).toBe('idle');
    expect(run(m, ground(1.5)).wanted).toBe('walk');
    expect(run(m, ground(LOCOMOTION_DEFAULTS.runSpeedThreshold)).wanted).toBe('run');
    expect(run(m, ground(2), { runSpeedThreshold: 1.5 }).wanted).toBe('run');
  });

  it('ignores a one-frame loss of ground (stairs, ledges) and then reports jump or fall', () => {
    const m = createLocomotionMemory();
    run(m, ground(4));
    expect(run(m, { speed: 4, verticalSpeed: 0, grounded: false }).wanted).toBe('run');
    for (let i = 0; i < 10; i += 1) run(m, { speed: 4, verticalSpeed: -2, grounded: false });
    expect(m.state).toBe('fall');

    const j = createLocomotionMemory();
    for (let i = 0; i < 10; i += 1) run(j, { speed: 0, verticalSpeed: 4.5, grounded: false });
    expect(j.state).toBe('jump');
    run(j, { speed: 0, verticalSpeed: -1, grounded: false });
    expect(j.state).toBe('fall');
  });

  it('plays land once after an airborne spell when a land clip exists, then returns to the ground state', () => {
    const m = createLocomotionMemory();
    const cfg = { hasLandClip: true, landSeconds: 0.1 };
    for (let i = 0; i < 10; i += 1) run(m, { speed: 0, verticalSpeed: -3, grounded: false }, cfg);
    expect(run(m, ground(0), cfg).wanted).toBe('land');
    expect(run(m, ground(0), cfg).wanted).toBe('land');
    for (let i = 0; i < 10; i += 1) run(m, ground(0), cfg);
    expect(m.state).toBe('idle');
    // Without a land clip it never enters the land state.
    const n = createLocomotionMemory();
    for (let i = 0; i < 10; i += 1) run(n, { speed: 0, verticalSpeed: -3, grounded: false });
    expect(run(n, ground(0)).wanted).toBe('idle');
  });

  it('falls back to a neighbouring clip, or none, when a state has no clip', () => {
    const only = (...states) => (s) => states.includes(s);
    expect(resolveAvailableState('walk', only('run'), 'walk')).toBe('run');
    expect(resolveAvailableState('run', only('walk'), 'run')).toBe('walk');
    expect(resolveAvailableState('jump', only('fall', 'idle'), 'idle')).toBe('fall');
    expect(resolveAvailableState('fall', only('idle'), 'idle')).toBe('idle');
    expect(resolveAvailableState('land', only('run'), 'run')).toBe('run');
    expect(resolveAvailableState('idle', only('run'), 'idle')).toBeNull();
    expect(resolveAvailableState('idle', only(), 'idle')).toBeNull();
  });
});

describe('asset dependencies for locomotion clips', () => {
  const registry = { assets: [{ id: 'mesh_a', kind: 'mesh', name: 'Body', folder: 'Project Content/Meshes' }] };
  const graph = buildDependencyGraph({
    registry,
    documents: [],
    characters: [{
      id: 'char_a',
      name: 'Hero',
      json: { id: 'char_a', meshAssetId: 'mesh_a', settings: { defaultClip: null, locomotion: { idleAnimationId: 'anim_idle', runAnimationId: 'anim_run', runSpeedThreshold: 3 } } },
    }],
    animations: [
      { id: 'anim_idle', name: 'Idle', json: { id: 'anim_idle', characterId: 'char_a', meshAssetId: 'mesh_a' } },
      { id: 'anim_run', name: 'Run', json: { id: 'anim_run', characterId: 'char_a', meshAssetId: 'mesh_a' } },
      { id: 'anim_unused', name: 'Unused', json: { id: 'anim_unused', characterId: 'char_a', meshAssetId: 'mesh_a' } },
    ],
    gameSettings: {},
  });
  const index = createDependencyIndex(graph);

  it('treats every locomotion slot as a hard reference, so packaging ships the clips and delete warns', () => {
    const deps = index.dependenciesOf('char_a', { includeSoft: false }).map((d) => d.id);
    expect(deps).toEqual(expect.arrayContaining(['anim_idle', 'anim_run']));
    expect(deps).not.toContain('anim_unused');
    const { ids } = index.closure(['char_a']);
    expect([...ids].sort()).toEqual(['anim_idle', 'anim_run', 'char_a', 'mesh_a']);
    expect(index.referencersOf('anim_run', { includeSoft: false }).map((u) => u.id)).toContain('char_a');
    expect(index.referencersOf('anim_run')[0].labels).toContain('Run animation');
    expect(index.missingOf('char_a')).toEqual([]);
  });

  it('labels the slot keys for people', () => {
    expect(referenceKeyLabel('runAnimationId')).toBe('Run animation');
    expect(referenceKeyLabel('animationId')).toBe('Animation');
  });
});

// ---- Mixer-backed animator -------------------------------------------------------------------

function makeRig() {
  const root = new THREE.Group();
  const hips = new THREE.Bone(); hips.name = 'Hips';
  const spine = new THREE.Bone(); spine.name = 'Spine';
  hips.add(spine);
  root.add(hips);
  return { root, hips, spine };
}

/** An AnimationClipDoc that swings Spine's x position by `amount` over one second. */
const clipDoc = (id, { bone = 'Spine', amount = 1, duration = 1 } = {}) => ({
  id,
  name: id,
  duration,
  tracks: [
    { path: `${bone}.position`, valueType: 'vector3', times: [0, duration], values: [0, 0, 0, amount, 0, 0] },
    { path: `${bone}.scale`, valueType: 'vector3', times: [0, duration], values: [1, 1, 1, 1, 1, 1] },
  ],
});

const docs = {
  anim_idle: clipDoc('anim_idle', { amount: 0.1 }),
  anim_walk: clipDoc('anim_walk', { amount: 0.5 }),
  anim_run: clipDoc('anim_run', { amount: 1 }),
  anim_jump: clipDoc('anim_jump', { amount: 2 }),
  anim_land: clipDoc('anim_land', { amount: 3, duration: 0.2 }),
  anim_alien: clipDoc('anim_alien', { bone: 'Tentacle_07' }),
};
const resolveAnimation = async (id) => docs[id] ?? null;
const charDoc = (locomotion) => ({ id: 'char_a', settings: { defaultClip: null, locomotion } });
const sample = (speed, grounded = true, verticalSpeed = 0) => ({ speed, verticalSpeed, grounded });

async function animatorFor(locomotion, rig = makeRig()) {
  const result = await createPlayerCharacterAnimator({ mesh: rig.root, characterDoc: charDoc(locomotion), resolveAnimation });
  return { rig, result, animator: result?.animator ?? null };
}

describe('createPlayerCharacterAnimator', () => {
  it('returns nothing (static pose) when the Character binds no clips or there is no resolver', async () => {
    const rig = makeRig();
    expect(await createPlayerCharacterAnimator({ mesh: rig.root, characterDoc: charDoc(undefined), resolveAnimation })).toBeNull();
    expect(await createPlayerCharacterAnimator({ mesh: rig.root, characterDoc: charDoc({ runAnimationId: 'anim_run' }), resolveAnimation: null })).toBeNull();
    expect(await createPlayerCharacterAnimator({ mesh: null, characterDoc: charDoc({ runAnimationId: 'anim_run' }), resolveAnimation })).toBeNull();
  });

  it('selects idle, walk and run from movement and drives the skeleton', async () => {
    const { rig, animator } = await animatorFor({
      idleAnimationId: 'anim_idle', walkAnimationId: 'anim_walk', runAnimationId: 'anim_run', blendSeconds: 0,
    });
    animator.update(1 / 60, sample(0));
    expect(animator.getState()).toBe('idle');
    animator.update(1 / 60, sample(1.5));
    expect(animator.getState()).toBe('walk');
    for (let i = 0; i < 30; i += 1) animator.update(1 / 60, sample(1.5));
    expect(rig.spine.position.x).toBeCloseTo(0.25, 1); // half a second into a 0 -> 0.5 clip
    animator.update(1 / 60, sample(4.5));
    expect(animator.getState()).toBe('run');
    expect(animator.getDebug().clips).toEqual(['idle', 'walk', 'run']);
    animator.dispose();
  });

  it('plays jump, fall and land and then returns to the ground state', async () => {
    const { animator } = await animatorFor({
      idleAnimationId: 'anim_idle', runAnimationId: 'anim_run', jumpAnimationId: 'anim_jump', landAnimationId: 'anim_land', blendSeconds: 0,
    });
    animator.update(1 / 60, sample(4.5));
    expect(animator.getState()).toBe('run');
    for (let i = 0; i < 10; i += 1) animator.update(1 / 60, sample(4.5, false, 4.5));
    expect(animator.getState()).toBe('jump');
    animator.update(1 / 60, sample(4.5, false, -2)); // no fall clip: the ground motion carries on
    expect(animator.getState()).toBe('run');
    animator.update(1 / 60, sample(0));
    expect(animator.getState()).toBe('land');
    for (let i = 0; i < 40; i += 1) animator.update(1 / 60, sample(0));
    expect(animator.getState()).toBe('idle');
  });

  it('falls back to the bind pose when the ground state has no clip', async () => {
    const { rig, animator } = await animatorFor({ runAnimationId: 'anim_run', blendSeconds: 0 });
    for (let i = 0; i < 20; i += 1) animator.update(1 / 60, sample(4.5));
    expect(rig.spine.position.x).toBeGreaterThan(0.1);
    animator.update(1 / 60, sample(0)); // idle has no clip and no stand-in
    expect(animator.getState()).toBeNull();
    expect(rig.spine.position.x).toBe(0); // original state restored, not frozen mid-stride
  });

  it('skips clips that do not fit the rig, and reports why', async () => {
    const { result, animator } = await animatorFor({ runAnimationId: 'anim_alien', idleAnimationId: 'anim_missing' });
    expect(animator).toBeNull();
    expect(result.diagnostics.join('\n')).toMatch(/run: animation anim_alien does not fit this rig \(0\/1 bones found\)/);
    expect(result.diagnostics.join('\n')).toMatch(/idle: animation anim_missing could not be loaded/);
  });

  it('keeps the usable clips when others are bad', async () => {
    const { result, animator } = await animatorFor({ runAnimationId: 'anim_run', idleAnimationId: 'anim_alien' });
    expect(animator.getDebug().clips).toEqual(['run']);
    expect(result.diagnostics).toHaveLength(1);
  });

  it('measures rig fit by the share of track nodes found on the mesh', () => {
    const { root } = makeRig();
    const fit = measureRigMatch(new THREE.AnimationClip('c', 1, [
      new THREE.VectorKeyframeTrack('Spine.position', [0, 1], [0, 0, 0, 1, 0, 0]),
      new THREE.VectorKeyframeTrack('Nope.position', [0, 1], [0, 0, 0, 1, 0, 0]),
    ]), root);
    expect(fit).toMatchObject({ matched: 1, total: 2, ratio: 0.5 });
  });

  it('suspend hands the bones back (ragdoll) and resume continues', async () => {
    const { rig, animator } = await animatorFor({ idleAnimationId: 'anim_idle', runAnimationId: 'anim_run', blendSeconds: 0 });
    for (let i = 0; i < 20; i += 1) animator.update(1 / 60, sample(4.5));
    animator.suspend();
    expect(rig.spine.position.x).toBe(0);
    animator.update(1 / 60, sample(4.5));
    expect(animator.getDebug().suspended).toBe(true);
    expect(rig.spine.position.x).toBe(0); // nothing drives the bones while suspended
    animator.resume();
    animator.update(1 / 60, sample(4.5));
    expect(animator.getState()).toBe('run');
  });

  it('discards a result that arrives after Play was stopped', async () => {
    const rig = makeRig();
    const out = await createPlayerCharacterAnimator({
      mesh: rig.root,
      characterDoc: charDoc({ runAnimationId: 'anim_run' }),
      resolveAnimation,
      isCurrent: () => false,
    });
    expect(out).toBeNull();
  });

  it('releases the mixer on dispose: repeated Play/Stop does not accumulate bindings or actions', async () => {
    const rig = makeRig();
    const spy = vi.spyOn(THREE.AnimationMixer.prototype, 'uncacheRoot');
    for (let i = 0; i < 25; i += 1) {
      const { animator } = await animatorFor({ idleAnimationId: 'anim_idle', runAnimationId: 'anim_run' }, rig);
      animator.update(1 / 60, sample(4.5));
      animator.dispose();
      animator.dispose(); // idempotent
      animator.update(1 / 60, sample(4.5)); // harmless after dispose
    }
    expect(spy).toHaveBeenCalledTimes(25);
    spy.mockRestore();
    // The bones are back where they started after the last session.
    expect(rig.spine.position.x).toBe(0);
  });
});

describe('samplePlayerMotion', () => {
  it('reads horizontal speed, vertical speed and ground contact without writing to physics', () => {
    const body = { linvel: () => ({ x: 3, y: -2, z: 4 }), setLinvel: vi.fn() };
    const physics = { playerBody: body, isPlayerGrounded: () => false };
    expect(samplePlayerMotion(physics)).toEqual({ speed: 5, verticalSpeed: -2, grounded: false });
    expect(body.setLinvel).not.toHaveBeenCalled();
    expect(samplePlayerMotion({})).toEqual({ speed: 0, verticalSpeed: 0, grounded: true });
  });
});
