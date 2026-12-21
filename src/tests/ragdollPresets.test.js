import { describe, expect, it } from 'vitest';
import {
  applyRagdollPresetToCharacter,
  BUILTIN_RAGDOLL_PRESETS,
  createRagdollPresetDoc,
  findRagdollPreset,
  listMergedRagdollPresets,
  normalizeRagdollPreset,
  ragdollSettingsFromSource,
} from '../characters/ragdollPresets.js';

describe('ragdollPresets', () => {
  it('ships named built-in starters without enabled', () => {
    expect(BUILTIN_RAGDOLL_PRESETS.length).toBeGreaterThanOrEqual(5);
    const ids = BUILTIN_RAGDOLL_PRESETS.map((p) => p.id);
    expect(ids).toContain('builtin:default');
    expect(ids).toContain('builtin:heavy');
    expect(ids).toContain('builtin:knockback');
    for (const p of BUILTIN_RAGDOLL_PRESETS) {
      expect(p.settings).not.toHaveProperty('enabled');
      expect(p.settings.gravityScale).toBeGreaterThan(0);
      // Keep spin drag high enough that arms do not flop behind the head.
      expect(p.settings.angularDamping).toBeGreaterThanOrEqual(1.4);
      expect(p.settings.jointLimits).toBe(true);
    }
    const byId = Object.fromEntries(BUILTIN_RAGDOLL_PRESETS.map((p) => [p.id, p.settings]));
    expect(byId['builtin:default']).toMatchObject({
      impulseStrength: 0.68,
      impulseAim: 'forward',
      impulseTarget: 'hips',
      linearDamping: 0.45,
      angularDamping: 1.55,
      floorFriction: 1.05,
      bodyFriction: 0.95,
      settleStillSeconds: 2.75,
    });
    // Other starters stay on the numbers they were tuned with.
    expect(byId['builtin:heavy']).toMatchObject({
      impulseStrength: 0.04,
      impulseAim: 'random',
      linearDamping: 1,
      settleStillSeconds: 1,
    });
    expect(byId['builtin:light']).toMatchObject({
      impulseStrength: 0.1,
      impulseAim: 'forward',
      impulseTarget: 'chest',
      settleStillSeconds: 1,
    });
    expect(byId['builtin:stiff']).toMatchObject({
      impulseStrength: 0.04,
      includeHands: true,
      settleStillSeconds: 1,
    });
    expect(byId['builtin:knockback']).toMatchObject({
      impulseStrength: 0.16,
      impulseAim: 'forward',
      impulseTarget: 'chest',
      linearDamping: 0.5,
      settleStillSeconds: 1,
    });
  });

  it('strips enabled from settings blobs', () => {
    const settings = ragdollSettingsFromSource({ enabled: true, gravityScale: 1.2 });
    expect(settings).not.toHaveProperty('enabled');
    expect(settings.gravityScale).toBe(1.2);
  });

  it('applies a preset without turning Enable on', () => {
    const next = applyRagdollPresetToCharacter(
      { enabled: true, gravityScale: 1 },
      { gravityScale: 0.7, impulseStrength: 0.2 },
    );
    expect(next.enabled).toBe(false);
    expect(next.gravityScale).toBe(0.7);
    expect(next.impulseStrength).toBe(0.2);
  });

  it('merges built-ins ahead of user presets', () => {
    const user = createRagdollPresetDoc({
      id: 'rdp_test',
      name: 'Mine',
      settings: { gravityScale: 1.1 },
    });
    const merged = listMergedRagdollPresets([user]);
    expect(merged[0].id.startsWith('builtin:')).toBe(true);
    expect(findRagdollPreset(merged, 'rdp_test')?.name).toBe('Mine');
    expect(normalizeRagdollPreset({ id: '../evil', name: 'x' })).toBeNull();
  });
});
