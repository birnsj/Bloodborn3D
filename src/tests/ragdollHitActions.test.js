import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
  RAGDOLL_SHOVE_SPEED_PER_UNIT,
} from '../editor/meshy/previewRagdoll.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('ragdollHitActions', () => {
  it('keeps named impulse aims on the schema without a force-pad UI', () => {
    expect(RAGDOLL_IMPULSE_AIMS).toEqual([
      'random',
      'drop',
      'forward',
      'forwardRight',
      'right',
      'backRight',
      'back',
      'backLeft',
      'left',
      'forwardLeft',
    ]);
    expect(DEFAULT_CHARACTER_RAGDOLL.impulseAim).toBe('forward');
    expect(DEFAULT_CHARACTER_RAGDOLL.impulseStrength).toBe(0.68);
    expect(DEFAULT_CHARACTER_RAGDOLL.impulseTarget).toBe('hips');
    expect(normalizeCharacterRagdoll({ impulseAim: 'drop' }).impulseAim).toBe('drop');
    expect(normalizeCharacterRagdoll({ impulseAim: 'forwardLeft' }).impulseAim).toBe('forwardLeft');
    expect(normalizeCharacterRagdoll({ impulseAim: 'nope' }).impulseAim).toBe('forward');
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

  it('wires Characters inspector Test ragdoll · Apply · Reset and Sim length', () => {
    const panel = fs.readFileSync(
      path.join(SRC, 'editor/characters/CharactersInspectorPanel.jsx'),
      'utf8',
    );
    const forceIdx = panel.indexOf('bb-characters__ragdoll-force');
    const testIdx = panel.indexOf('Test ragdoll');
    const traceIdx = panel.indexOf('Show shot trace');
    const applyIdx = panel.indexOf('bb-characters__ragdoll-force-apply');
    const resetIdx = panel.indexOf('bb-characters__ragdoll-force-reset');
    const simLenIdx = panel.indexOf('characters.ragdollSimLength');
    const collisionIdx = panel.indexOf('<span>Show collision</span>');
    expect(forceIdx).toBeGreaterThan(-1);
    expect(testIdx).toBeGreaterThan(forceIdx);
    expect(testIdx).toBeLessThan(traceIdx);
    expect(traceIdx).toBeGreaterThan(forceIdx);
    expect(applyIdx).toBeGreaterThan(forceIdx);
    expect(resetIdx).toBeGreaterThan(applyIdx);
    expect(simLenIdx).toBeGreaterThan(resetIdx);
    expect(simLenIdx).toBeLessThan(collisionIdx);
    expect(panel).toContain('settleStillSeconds');
    expect(panel).toContain('RAGDOLL_SHOVE_SPEED_PER_UNIT');
    expect(panel).toContain('bb-characters__ragdoll-force-ms');
    expect(panel).toContain('bb-characters__ragdoll-force-units');
    expect(panel).toContain('characters.ragdollSimSpeed');
    expect(panel).toMatch(/aria-label="Sim speed"/);
    expect(panel).toContain('bb-characters__ragdoll-test');
    expect(panel).toContain('ragdollNavAim');
    expect(panel).toContain('characters.ragdollNavAim');
    expect(panel).toContain('onRagdollNavAimChange?.(!ragdollNavAim)');
    expect(panel).toContain('onApplyRagdollHit');
    expect(panel).toContain('onResetRagdollPreview');
    expect(panel).toContain('bb-characters__ragdoll-force-actions');
    expect(panel).toMatch(/onApplyRagdollHit\?\.\(\{/);
    expect(panel).not.toMatch(/onApplyRagdollHit\?\.\('apply'/);
    expect(panel).not.toMatch(/<RagdollScrub[\s\S]*?label="Sim speed"/);
    expect(panel).not.toContain('Enable ragdoll');
    expect(panel).not.toContain('ragdollEnabled');
    expect(panel).not.toContain('onRandomizeRagdollHit');
    expect(panel).not.toContain('bb-characters__ragdoll-force-random');
    expect(panel).not.toContain('>Random<');
    expect(panel).not.toContain('Body part');
    expect(panel).not.toContain('characters.ragdollBodyPart');
    expect(panel).not.toContain('RAGDOLL_IMPULSE_TARGETS');
    expect(panel).not.toContain('RAGDOLL_FORCE_DIRECTIONS');
    expect(panel).not.toContain('Force direction');
    expect(panel).not.toContain('bb-characters__ragdoll-dir-pad');
    expect(panel).not.toContain('Nav aim');
    expect(panel).not.toContain('RAGDOLL_HIT_ACTIONS');
    expect(panel).not.toContain('bb-characters__ragdoll-hits');
    expect(panel).not.toContain('ragdollHitActions');
    expect(panel).not.toContain('Include arms');
    expect(panel).not.toContain('Include hands');
    expect(panel).not.toContain('Body collision');
    expect(panel).not.toContain('Joint limits');
    expect(panel.match(/onResetRagdollPreview\?\.\(\)/g)?.length).toBe(1);
  });

  it('flattens camera look to unit XZ for Aim mode', () => {
    const flat = flattenCameraLookToXZ({ x: 3, y: -9, z: 4 });
    expect(flat.x).toBeCloseTo(0.6, 5);
    expect(flat.z).toBeCloseTo(0.8, 5);
    expect(Math.hypot(flat.x, flat.z)).toBeCloseTo(1, 5);
    expect(flattenCameraLookToXZ({ x: 0, y: -1, z: 0 })).toEqual({ x: 0, z: 1 });
    expect(flattenCameraLookToXZ(null)).toEqual({ x: 0, z: 1 });
  });

  it('resolves a unit shot-trace direction for named aims and hides random', () => {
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
    // Continuous random aim: unit length, not snapped to a named cell.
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

  it('keeps Characters workspace Apply / Aim mode / Auto reset wiring', () => {
    expect(RAGDOLL_SHOVE_SPEED_PER_UNIT).toBe(84);
    const ragdoll = fs.readFileSync(
      path.join(SRC, 'runtime/ragdoll/previewRagdoll.js'),
      'utf8',
    );
    expect(ragdoll).toMatch(/applyLinearShove\(primary,\s*key === 'hips' \? 1 : 0\.9\)/);
    expect(ragdoll).toMatch(/applyLinearShove\(hips,\s*0\.12\)/);
    expect(ragdoll).not.toMatch(/applyLinearShove\(hips,\s*key === 'hips' \? 0\.85 : 0\.65\)/);
    // Continuous random aim — do not snap to named compass cells on hit.
    expect(ragdoll).not.toMatch(/cfg\.impulseAim\s*=\s*pickRandomDirectedAim/);
    expect(ragdoll).not.toMatch(/Punch \/ Kick/);
    const preview = fs.readFileSync(
      path.join(SRC, 'editor/characters/DefaultPawnCylinderPreview.jsx'),
      'utf8',
    );
    expect(preview).toContain('ragdollNavAimRef');
    expect(preview).not.toContain('Punch/nudge');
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
    expect(workspace).not.toContain('onRandomizeRagdollHit');
    expect(workspace).not.toContain('randomizeNaturalRagdollDeath');
    expect(workspace).not.toContain('findRagdollHitAction');
    expect(workspace).not.toContain('ragdollHitActions');
    expect(workspace).toContain('onRagdollSettled');
    expect(workspace).not.toContain('ragdollArmed');
    expect(workspace).not.toContain('setRagdollArmed');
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
    expect(workspace).toMatch(/if \(next\) \{[\s\S]*?setRagdollShowShotTrace\(true\)/);
    expect(workspace).toContain('onRagdollNavAimShoot');
    expect(workspace).toContain('Aim mode');
    expect(workspace).toContain('bb-characters__aim-mode');
    expect(workspace).toContain('Hover a bone');
    expect(workspace).not.toContain('aim-mode-crosshair');
    expect(workspace).not.toContain('Enable ragdoll, then hover');
    expect(workspace).toContain('ragdollAutoReset');
    expect(workspace).toMatch(/onRagdollSettled=\{ragdollAutoReset \? onResetRagdollPreview : null\}/);
    // Preview RMB must not open Rename/Delete (freelook / Aim mode).
    expect(workspace).toMatch(
      /\.bb-characters__preview[\s\S]*?preventDefault/,
    );
    expect(preview).toContain('onRagdollNavAimShoot');
    expect(preview).toContain('attachNavAimPointer');
    expect(preview).toContain('ragdollAutoResetRef');
    expect(preview).not.toContain('is-nav-aim');
    const aimPick = fs.readFileSync(
      path.join(SRC, 'editor/characters/previewRagdollAimPick.js'),
      'utf8',
    );
    expect(aimPick).toContain('partKeyToImpulseTarget');
    expect(aimPick).toContain('pickAimPartAlongRay');
    expect(aimPick).toContain('attachNavAimPointer');
    // Reset / settle stop physics only — Aim mode can stay on for the next hit.
    expect(workspace).toMatch(
      /onResetRagdollPreview\s*=\s*useCallback\(\s*\(\)\s*=>\s*\{\s*setRagdollPhysics\(false\);\s*\}\s*,/,
    );
    expect(workspace).toMatch(/setIndex\(\(prev\)/);
    expect(workspace).not.toMatch(/await refresh\(\);\s*\n\s*saved = true/);
    const panel = fs.readFileSync(
      path.join(SRC, 'editor/characters/CharactersInspectorPanel.jsx'),
      'utf8',
    );
    expect(panel).toContain('impulseAim: ragdollSettings.impulseAim');
    expect(panel).toContain('Auto reset');
    expect(panel).toContain('characters.ragdollAutoReset');
    expect(panel).toContain('Test ragdoll');
    const help = fs.readFileSync(
      path.join(SRC, 'ui/hoverHelp/charactersHelp.js'),
      'utf8',
    );
    expect(help).toContain("'characters.ragdollNavAim'");
    expect(help).toContain("'characters.ragdollAutoReset'");
    expect(help).toMatch(/Test ragdoll/);
    expect(help).toMatch(/Aim mode/);
    expect(help).toMatch(/highlights a bone|Hover/);
    expect(help).toMatch(/left-click/i);
    expect(help).toMatch(/does not open Rename/);
    expect(help).toMatch(/Apply \/ Reset/);
    expect(help).not.toContain('characters.ragdollForceRandom');
    expect(help).not.toContain('characters.ragdollBodyPart');
    expect(help).not.toMatch(/crosshair/);
    expect(help).toMatch(/Auto reset/);
    expect(help).not.toMatch(/compass pad|Eight compass/);
  });
});
