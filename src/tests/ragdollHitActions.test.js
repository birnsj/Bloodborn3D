import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  RAGDOLL_FORCE_DIRECTIONS,
  RAGDOLL_HIT_ACTIONS,
  findRagdollHitAction,
  ragdollSettingsFromHitAction,
} from '../characters/ragdollHitActions.js';
import {
  RAGDOLL_IMPULSE_TARGETS,
  normalizeCharacterRagdoll,
} from '../characters/characterSchema.js';
import { resolveImpulseTargetKey } from '../editor/meshy/previewRagdoll.js';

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
      expect(action.impulseStrength).toBeLessThanOrEqual(0.75);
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

  it('exposes four cardinal force directions for the arrow pad', () => {
    expect(RAGDOLL_FORCE_DIRECTIONS.map((d) => d.id)).toEqual([
      'forward',
      'left',
      'right',
      'back',
    ]);
  });

  it('accepts limb impulse targets and resolves them to part keys', () => {
    expect(RAGDOLL_IMPULSE_TARGETS).toContain('leftArm');
    expect(RAGDOLL_IMPULSE_TARGETS).toContain('rightLeg');
    expect(normalizeCharacterRagdoll({ impulseTarget: 'leftArm' }).impulseTarget).toBe('leftArm');
    expect(normalizeCharacterRagdoll({ impulseTarget: 'nope' }).impulseTarget).toBe('hips');

    const entries = new Map([
      ['hips', {}],
      ['leftUpperArm', {}],
      ['rightUpperLeg', {}],
      ['spine2', {}],
      ['head', {}],
    ]);
    expect(resolveImpulseTargetKey(entries, 'leftArm')).toBe('leftUpperArm');
    expect(resolveImpulseTargetKey(entries, 'rightLeg')).toBe('rightUpperLeg');
    expect(resolveImpulseTargetKey(entries, 'chest')).toBe('spine2');
    expect(resolveImpulseTargetKey(entries, 'head')).toBe('head');
  });

  it('wires Characters inspector force pad above Enable', () => {
    const panel = fs.readFileSync(
      path.join(SRC, 'editor/characters/CharactersInspectorPanel.jsx'),
      'utf8',
    );
    const enableIdx = panel.indexOf('Enable ragdoll');
    const forceIdx = panel.indexOf('bb-characters__ragdoll-force');
    const hitsIdx = panel.indexOf('RAGDOLL_HIT_ACTIONS');
    expect(forceIdx).toBeGreaterThan(-1);
    expect(forceIdx).toBeLessThan(enableIdx);
    expect(hitsIdx).toBeGreaterThan(-1);
    expect(hitsIdx).toBeLessThan(enableIdx);
    expect(panel).toContain('onApplyRagdollHit');
    expect(panel).toContain('Body part');
  });
});
