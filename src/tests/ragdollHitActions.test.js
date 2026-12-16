import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  RAGDOLL_DIRECTED_AIMS,
  RAGDOLL_FORCE_DIRECTIONS,
  RAGDOLL_FORCE_DROP,
  RAGDOLL_HIT_ACTIONS,
  findRagdollHitAction,
  pickRandomDirectedAim,
  pickWeightedRagdollImpulseTarget,
  randomizeNaturalRagdollDeath,
  ragdollSettingsFromHitAction,
} from '../characters/ragdollHitActions.js';
import {
  DEFAULT_CHARACTER_RAGDOLL,
  RAGDOLL_IMPULSE_AIMS,
  RAGDOLL_IMPULSE_TARGETS,
  normalizeCharacterRagdoll,
} from '../characters/characterSchema.js';
import {
  flattenCameraLookToXZ,
  resolveDeathImpulse,
  resolveImpulseTargetKey,
  resolveShotTraceDirection,
} from '../editor/meshy/previewRagdoll.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('ragdollHitActions', () => {
  it('lists punch / kick / pistol / shotgun with finite force profiles', () => {
    expect(RAGDOLL_HIT_ACTIONS.map((a) => a.id)).toEqual([
      'punch',
      'kick',
      'pistol',
      'shotgun',
    ]);
    for (const action of RAGDOLL_HIT_ACTIONS) {
      expect(action.impulseStrength).toBeGreaterThan(0);
      expect(action.impulseStrength).toBeLessThanOrEqual(1.5);
      expect(action.torqueStrength).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(action.impulseUpBias)).toBe(true);
    }
    expect(findRagdollHitAction('shotgun')?.label).toBe('Shotgun');
    expect(findRagdollHitAction('nope')).toBeNull();
    expect(ragdollSettingsFromHitAction(findRagdollHitAction('punch'))).toMatchObject({
      impulseStrength: expect.any(Number),
      torqueStrength: expect.any(Number),
      impulseUpBias: expect.any(Number),
    });
  });

  it('exposes an 8-way compass plus Drop for the force pad', () => {
    expect(RAGDOLL_FORCE_DIRECTIONS).toHaveLength(8);
    expect(RAGDOLL_FORCE_DIRECTIONS.map((d) => d.id)).toEqual([
      'forwardLeft',
      'forward',
      'forwardRight',
      'left',
      'right',
      'backLeft',
      'back',
      'backRight',
    ]);
    expect(RAGDOLL_FORCE_DROP.id).toBe('drop');
    expect(RAGDOLL_DIRECTED_AIMS).toHaveLength(8);
    expect(RAGDOLL_IMPULSE_AIMS).toContain('drop');
    expect(RAGDOLL_IMPULSE_AIMS).toContain('forwardLeft');
    expect(DEFAULT_CHARACTER_RAGDOLL.impulseAim).toBe('random');
    expect(pickRandomDirectedAim(() => 0)).toBe('forwardLeft');
    expect(RAGDOLL_DIRECTED_AIMS).toContain(pickRandomDirectedAim(() => 0.99));
  });

  it('resolves drop, diagonals, and cardinal death impulses', () => {
    expect(resolveDeathImpulse({
      impulseStrength: 1,
      impulseUpBias: 0.5,
      impulseAim: 'drop',
    })).toEqual({ x: 0, y: 0.5, z: 0 });
    expect(resolveDeathImpulse({
      impulseStrength: 1,
      impulseUpBias: 0,
      impulseAim: 'forward',
    })).toEqual({ x: 0, y: 0, z: 1 });
    const diag = resolveDeathImpulse({
      impulseStrength: 1,
      impulseUpBias: 0,
      impulseAim: 'forwardRight',
    });
    expect(diag.y).toBe(0);
    expect(Math.hypot(diag.x, diag.z)).toBeCloseTo(1, 5);
    expect(diag.x).toBeGreaterThan(0);
    expect(diag.z).toBeGreaterThan(0);
  });

  it('accepts limb impulse targets and resolves them to part keys', () => {
    expect(RAGDOLL_IMPULSE_TARGETS).toContain('leftArm');
    expect(RAGDOLL_IMPULSE_TARGETS).toContain('rightLeg');
    expect(RAGDOLL_IMPULSE_TARGETS).toContain('leftHand');
    expect(RAGDOLL_IMPULSE_TARGETS).toContain('rightFoot');
    expect(normalizeCharacterRagdoll({ impulseTarget: 'leftArm' }).impulseTarget).toBe('leftArm');
    expect(normalizeCharacterRagdoll({ impulseTarget: 'leftHand' }).impulseTarget).toBe('leftHand');
    expect(normalizeCharacterRagdoll({ impulseTarget: 'rightFoot' }).impulseTarget).toBe('rightFoot');
    expect(normalizeCharacterRagdoll({ impulseTarget: 'nope' }).impulseTarget).toBe('hips');
    expect(normalizeCharacterRagdoll({ impulseAim: 'drop' }).impulseAim).toBe('drop');
    expect(normalizeCharacterRagdoll({ impulseAim: 'forwardLeft' }).impulseAim).toBe('forwardLeft');

    const entries = new Map([
      ['hips', {}],
      ['leftUpperArm', {}],
      ['leftHand', {}],
      ['rightUpperLeg', {}],
      ['rightFoot', {}],
      ['spine2', {}],
      ['head', {}],
    ]);
    expect(resolveImpulseTargetKey(entries, 'leftArm')).toBe('leftUpperArm');
    expect(resolveImpulseTargetKey(entries, 'leftHand')).toBe('leftHand');
    expect(resolveImpulseTargetKey(entries, 'rightLeg')).toBe('rightUpperLeg');
    expect(resolveImpulseTargetKey(entries, 'rightFoot')).toBe('rightFoot');
    expect(resolveImpulseTargetKey(entries, 'chest')).toBe('spine2');
    expect(resolveImpulseTargetKey(entries, 'head')).toBe('head');
    // Hand/foot fall back along the limb when the extremity capsule is missing.
    expect(resolveImpulseTargetKey(
      new Map([['hips', {}], ['leftLowerArm', {}]]),
      'leftHand',
    )).toBe('leftLowerArm');
    expect(resolveImpulseTargetKey(
      new Map([['hips', {}], ['rightLowerLeg', {}]]),
      'rightFoot',
    )).toBe('rightLowerLeg');
  });

  it('wires Characters inspector Force Apply · Reset · Random and Sim length', () => {
    const panel = fs.readFileSync(
      path.join(SRC, 'editor/characters/CharactersInspectorPanel.jsx'),
      'utf8',
    );
    const enableIdx = panel.indexOf('<span>Enable ragdoll</span>');
    const forceIdx = panel.indexOf('bb-characters__ragdoll-force');
    const navAimIdx = panel.indexOf('Nav aim');
    const traceIdx = panel.indexOf('Show shot trace');
    const applyIdx = panel.indexOf('bb-characters__ragdoll-force-apply');
    const resetIdx = panel.indexOf('bb-characters__ragdoll-force-reset');
    const randomIdx = panel.indexOf('bb-characters__ragdoll-force-random');
    const simLenIdx = panel.indexOf('characters.ragdollSimLength');
    const bodyIdx = panel.indexOf('characters.ragdollBodyPart');
    expect(forceIdx).toBeGreaterThan(-1);
    expect(forceIdx).toBeLessThan(enableIdx);
    expect(navAimIdx).toBeGreaterThan(forceIdx);
    expect(navAimIdx).toBeLessThan(traceIdx);
    expect(traceIdx).toBeGreaterThan(forceIdx);
    expect(applyIdx).toBeGreaterThan(forceIdx);
    expect(resetIdx).toBeGreaterThan(applyIdx);
    expect(randomIdx).toBeGreaterThan(resetIdx);
    expect(simLenIdx).toBeGreaterThan(randomIdx);
    expect(simLenIdx).toBeLessThan(bodyIdx);
    expect(bodyIdx).toBeLessThan(enableIdx);
    expect(panel).toContain('settleStillSeconds');
    expect(panel).toContain('ragdollNavAim');
    expect(panel).toContain('characters.ragdollNavAim');
    expect(panel).toContain('onRandomizeRagdollHit');
    expect(panel).toContain('onApplyRagdollHit');
    expect(panel).toContain('onResetRagdollPreview');
    expect(panel).toContain('Body part');
    expect(panel).toContain('bb-characters__ragdoll-force-actions');
    expect(panel).toMatch(/onApplyRagdollHit\?\.\('apply'/);
    expect(panel).toContain('disabled={busy || Boolean(ragdollNavAim)}');
    expect(panel).not.toContain('RAGDOLL_HIT_ACTIONS');
    expect(panel).not.toContain('bb-characters__ragdoll-hits');
    expect(panel.match(/onResetRagdollPreview\?\.\(\)/g)?.length).toBe(1);
  });

  it('flattens camera look to unit XZ for Nav aim', () => {
    const flat = flattenCameraLookToXZ({ x: 3, y: -9, z: 4 });
    expect(flat.x).toBeCloseTo(0.6, 5);
    expect(flat.z).toBeCloseTo(0.8, 5);
    expect(Math.hypot(flat.x, flat.z)).toBeCloseTo(1, 5);
    expect(flattenCameraLookToXZ({ x: 0, y: -1, z: 0 })).toEqual({ x: 0, z: 1 });
    expect(flattenCameraLookToXZ(null)).toEqual({ x: 0, z: 1 });
  });

  it('honors continuous shoveDirX/Z in resolveDeathImpulse', () => {
    const v = resolveDeathImpulse({
      impulseAim: 'forward',
      shoveDirX: 1,
      shoveDirZ: 0,
      impulseStrength: 2,
      impulseUpBias: 0,
    });
    expect(v.x).toBeCloseTo(2, 5);
    expect(v.z).toBeCloseTo(0, 5);
    expect(v.y).toBeCloseTo(0, 5);
  });

  it('randomizes natural death setup without firing and keeps targets legal', () => {
    const patch = randomizeNaturalRagdollDeath(
      { impulseStrength: 0.2, impulseUpBias: 0.1, torqueStrength: 0.002 },
      () => 0.1,
    );
    expect(patch.impulseAim).toBe('random');
    expect(RAGDOLL_IMPULSE_TARGETS).toContain(patch.impulseTarget);
    expect(patch.impulseStrength).toBeGreaterThanOrEqual(0.04);
    expect(patch.impulseStrength).toBeLessThanOrEqual(0.55);
    expect(patch.torqueStrength).toBeLessThanOrEqual(0.006);
    expect(pickWeightedRagdollImpulseTarget(() => 0)).toBe('hips');
  });

  it('resolves a unit shot-trace direction for pad aims and hides random', () => {
    expect(resolveShotTraceDirection({ impulseAim: 'random' })).toBeNull();
    expect(resolveShotTraceDirection({ impulseAim: 'forward', impulseStrength: 0.2 })).toEqual({
      x: 0,
      y: expect.any(Number),
      z: expect.any(Number),
    });
    const fwd = resolveShotTraceDirection({
      impulseAim: 'forward',
      impulseStrength: 0.2,
      impulseUpBias: 0,
    });
    expect(fwd.x).toBeCloseTo(0, 5);
    expect(fwd.y).toBeCloseTo(0, 5);
    expect(fwd.z).toBeCloseTo(1, 5);
    // Continuous random aim: unit length, not snapped to a compass cell.
    const a = resolveDeathImpulse({
      impulseAim: 'random',
      impulseStrength: 1,
      impulseUpBias: 0,
    }, () => 0.125);
    const b = resolveDeathImpulse({
      impulseAim: 'random',
      impulseStrength: 1,
      impulseUpBias: 0,
    }, () => 0.625);
    expect(Math.hypot(a.x, a.z)).toBeCloseTo(1, 5);
    expect(Math.hypot(b.x, b.z)).toBeCloseTo(1, 5);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.5);
    const drop = resolveShotTraceDirection({
      impulseAim: 'drop',
      impulseStrength: 0.2,
      impulseUpBias: 1,
    });
    expect(drop.x).toBeCloseTo(0, 5);
    expect(drop.y).toBeCloseTo(1, 5);
    expect(drop.z).toBeCloseTo(0, 5);
  });

  it('disables auto-shove on Enable and settles after hits', () => {
    const ragdoll = fs.readFileSync(
      path.join(SRC, 'editor/meshy/previewRagdoll.js'),
      'utf8',
    );
    expect(ragdoll).toContain('deliverShove');
    expect(ragdoll).toContain('RAGDOLL_SETTLE_STILL_SECONDS');
    expect(ragdoll).toContain('onSettled');
    expect(ragdoll).toContain('setSettleStillSeconds');
    expect(ragdoll).toContain('settleStillSeconds');
    // Body part owns the shove; hips only a small residual (not hips-heavy).
    expect(ragdoll).toMatch(/Primary-first/);
    expect(ragdoll).toMatch(/applyLinearShove\(primary,\s*key === 'hips' \? 1 : 0\.9\)/);
    expect(ragdoll).toMatch(/applyLinearShove\(hips,\s*0\.12\)/);
    expect(ragdoll).not.toMatch(/applyLinearShove\(hips,\s*key === 'hips' \? 0\.85 : 0\.65\)/);
    // Continuous random aim — do not snap to 8 compass cells on hit.
    expect(ragdoll).not.toMatch(/cfg\.impulseAim\s*=\s*pickRandomDirectedAim/);
    // Enable must not arm an automatic shove — only Apply / nudge fire one.
    expect(ragdoll).not.toMatch(/pendingShove\s*=\s*Boolean/);
    expect(ragdoll).not.toContain('pendingHitCfg');
    const preview = fs.readFileSync(
      path.join(SRC, 'editor/characters/DefaultPawnCylinderPreview.jsx'),
      'utf8',
    );
    expect(preview).toContain('onRagdollSettled');
    expect(preview).toContain('pendingHitRef');
    expect(preview).toContain('getRagdollNavAimDir');
    expect(preview).toContain('createPreviewRagdollShotTrace');
    expect(preview).toContain('ragdollNavAimRef');
    expect(preview).toContain('bakeNavAimIntoHit');
    // Shot-trace helper: Nav aim draws look ray; Apply bakes camera XZ.
    const shotTrace = fs.readFileSync(
      path.join(SRC, 'editor/characters/previewRagdollShotTrace.js'),
      'utf8',
    );
    expect(shotTrace).toContain('flattenCameraLookToXZ');
    expect(shotTrace).toMatch(/navAim \|\| showTrace/);
    expect(shotTrace).toContain('shoveDirX');
    expect(shotTrace).toMatch(/end\.copy\(origin\)/);
    expect(shotTrace).toMatch(/origin\.set\(\s*[\s\S]*?dir\.x \* len/);
    const workspace = fs.readFileSync(
      path.join(SRC, 'editor/characters/CharactersWorkspace.jsx'),
      'utf8',
    );
    expect(workspace).toContain('onResetRagdollPreview');
    expect(workspace).toContain('onRandomizeRagdollHit');
    expect(workspace).toContain('randomizeNaturalRagdollDeath');
    expect(workspace).toContain('onRagdollSettled');
    expect(workspace).toContain('ragdollArmed');
    expect(workspace).toContain('setRagdollPhysics(true)');
    expect(workspace).toContain('strengthPatch');
    expect(workspace).toContain('fromAction.impulseAim');
    expect(workspace).toContain('ragdollNavAim');
    expect(workspace).toContain('setRagdollNavAim(false)');
    expect(workspace).toContain('getRagdollNavAimDir');
    expect(workspace).toContain('hit.shoveDirX');
    expect(workspace).toContain('hit.shoveDirZ');
    expect(workspace).toContain('previewApiRef');
    expect(workspace).toContain('onRagdollNavAimChange');
    expect(workspace).toMatch(/if \(next\) setRagdollShowShotTrace\(true\)/);
    expect(workspace).toContain('onRagdollNavAimShoot');
    expect(workspace).toContain('Aim mode');
    expect(workspace).toContain('bb-characters__aim-mode');
    expect(workspace).toContain('Left-click to Apply');
    // Preview RMB must not open Rename/Delete (freelook / Aim mode).
    expect(workspace).toMatch(
      /\.bb-characters__preview[\s\S]*?preventDefault/,
    );
    expect(preview).toContain('onRagdollNavAimShoot');
    expect(preview).toContain('NAV_AIM_CLICK_PX');
    expect(preview).toContain('is-nav-aim');
    // Reset / settle stop physics only — Enable (armed) stays checked.
    expect(workspace).toMatch(
      /onResetRagdollPreview\s*=\s*useCallback\(\s*\(\)\s*=>\s*\{\s*setRagdollPhysics\(false\);\s*\}\s*,/,
    );
    expect(workspace).toMatch(/setIndex\(\(prev\)/);
    expect(workspace).not.toMatch(/await refresh\(\);\s*\n\s*saved = true/);
    const panel = fs.readFileSync(
      path.join(SRC, 'editor/characters/CharactersInspectorPanel.jsx'),
      'utf8',
    );
    expect(panel).toContain("onApplyRagdollHit?.('nudge'");
    expect(panel).toContain('impulseAim: ragdollSettings.impulseAim');
    const help = fs.readFileSync(
      path.join(SRC, 'ui/hoverHelp/charactersHelp.js'),
      'utf8',
    );
    expect(help).toContain("'characters.ragdollNavAim'");
    expect(help).toMatch(/Aim mode/);
    expect(help).toMatch(/Left-click fires Apply|left-click/);
    expect(help).toMatch(/does not open Rename/);
    expect(help).toMatch(/Apply \/ Reset \/ Random/);
  });
});
