import { describe, expect, it } from 'vitest';
import {
  CHARACTER_SCHEMA_VERSION,
  assertSupportedCharacterSchemaVersion,
  createCharacterDoc,
  normalizeCharacter,
  normalizeCharacterIndex,
} from '../characters/characterSchema.js';

describe('characterSchema', () => {
  it('creates and normalizes a character doc', () => {
    const doc = createCharacterDoc({
      id: 'char_test',
      name: 'Hero',
      meshAssetId: 'mesh_1',
      heightMeters: 1.75,
      meshyRigTaskId: '018b314a-a1b5-716d-c222-2f1776f7f579',
    });
    expect(doc.schemaVersion).toBe(2);
    expect(doc.prefabId).toBe('prefab_char_test');
    expect(doc.name).toBe('Hero');
    expect(doc.meshAssetId).toBe('mesh_1');
    expect(doc.heightMeters).toBe(1.75);
    expect(doc.settings).toEqual({ defaultClip: null });
    expect(doc.play.controller).toBe('firstPerson');
    expect(doc.pawn.nodes.some((n) => n.id === 'root')).toBe(true);
    expect(doc.ragdoll.enabled).toBe(false);
    expect(doc.ragdoll.gravityScale).toBe(1);
    expect(doc.ragdoll.impulseAim).toBe('forward');
    expect(doc.ragdoll.impulseTarget).toBe('hips');
    expect(doc.ragdoll.impulseStrength).toBe(0.68);
    expect(doc.ragdoll.linearDamping).toBe(0.45);
    expect(doc.ragdoll.settleStillSeconds).toBe(2.75);
    expect(doc.ragdoll.simulationSpeed).toBe(1);
    expect(doc.ragdoll.torqueStrength).toBe(0.0015);
    expect(doc.ragdoll.includeArms).toBe(true);
    expect(doc.ragdoll.includeHands).toBe(true);
    expect(doc.ragdoll.selfCollision).toBe(true);
    expect(doc.ragdoll.jointLimits).toBe(true);
    expect(doc.ragdoll.bodyPresets).toEqual({
      height: 'adult',
      build: 'average',
      weight: 'average',
    });
    expect(doc.ragdoll.jointOverrides).toEqual({});
    expect(normalizeCharacter(doc)).toEqual(doc);
  });

  it('normalizes ragdoll bodyPresets and jointOverrides', () => {
    const doc = normalizeCharacter({
      id: 'c_body',
      name: 'Body',
      meshAssetId: 'm_body',
      ragdoll: {
        bodyPresets: { height: 'child', build: 'stocky', weight: 'nope' },
        jointOverrides: {
          'leftUpperLeg>leftLowerLeg': { limitMin: -0.1, limitMax: 1.2 },
          bad: { limitMin: 0, limitMax: 1 },
          'hips>leftUpperLeg': { limitMin: 2, limitMax: 0.5 },
        },
      },
    });
    expect(doc.ragdoll.bodyPresets).toEqual({
      height: 'child',
      build: 'stocky',
      weight: 'average',
    });
    expect(doc.ragdoll.jointOverrides['leftUpperLeg>leftLowerLeg']).toEqual({
      limitMin: -0.1,
      limitMax: 1.2,
    });
    expect(doc.ragdoll.jointOverrides.bad).toBeUndefined();
    // Swapped min/max are ordered.
    expect(doc.ragdoll.jointOverrides['hips>leftUpperLeg']).toEqual({
      limitMin: 0.5,
      limitMax: 2,
    });
  });

  it('normalizes settings and ragdoll stubs', () => {
    const doc = normalizeCharacter({
      id: 'c1',
      name: 'Keeper',
      meshAssetId: 'mesh_keep',
      settings: { defaultClip: 'Armature|clip0|baselayer' },
      ragdoll: { enabled: true, gravityScale: 1.5, impulseStrength: 0.4 },
    });
    expect(doc.settings.defaultClip).toBe('Armature|clip0|baselayer');
    expect(doc.ragdoll.enabled).toBe(false);
    expect(doc.ragdoll.gravityScale).toBe(1.5);
    expect(doc.ragdoll.impulseStrength).toBe(0.4);
    expect(doc.ragdoll.selfCollision).toBe(true);
    expect(doc.ragdoll.jointLimits).toBe(true);
    expect(normalizeCharacter({
      id: 'c_clamp',
      name: 'Clamp',
      meshAssetId: 'm_clamp',
      ragdoll: { impulseStrength: 9, torqueStrength: 9 },
    }).ragdoll).toMatchObject({
      impulseStrength: 1.5,
      torqueStrength: 0.12,
      enabled: false,
      simulationSpeed: 1,
      settleStillSeconds: 2.75,
      selfCollision: true,
      jointLimits: true,
    });
    expect(normalizeCharacter({
      id: 'c2',
      name: 'Empty',
      meshAssetId: 'm2',
      settings: { defaultClip: '' },
      ragdoll: { enabled: 'yes' },
    }).settings.defaultClip).toBe(null);
    expect(normalizeCharacter({
      id: 'c3',
      name: 'Off',
      meshAssetId: 'm3',
      ragdoll: {
        enabled: 'yes',
        gravityScale: 99,
        includeHands: false,
        includeArms: false,
        impulseAim: 'nope',
        impulseTarget: 'chest',
        impulseUpBias: 1.5,
        selfCollision: false,
        jointLimits: false,
      },
    }).ragdoll).toMatchObject({
      enabled: false,
      gravityScale: 3,
      includeHands: true,
      includeArms: false,
      impulseAim: 'forward',
      impulseTarget: 'chest',
      impulseUpBias: 1.5,
      selfCollision: false,
      jointLimits: false,
    });
  });

  it('rejects missing mesh', () => {
    expect(normalizeCharacter({ id: 'x', name: 'No Mesh' })).toBeNull();
  });

  it('accepts legacy docs without schemaVersion as v1 and writes current', () => {
    const doc = normalizeCharacter({ id: 'legacy', name: 'Legacy', meshAssetId: 'm1' });
    expect(doc.schemaVersion).toBe(CHARACTER_SCHEMA_VERSION);
  });

  it('refuses newer schema versions instead of re-stamping them', () => {
    expect(() => assertSupportedCharacterSchemaVersion(CHARACTER_SCHEMA_VERSION + 1))
      .toThrow(/Unsupported character schemaVersion/);
    expect(normalizeCharacter({
      schemaVersion: CHARACTER_SCHEMA_VERSION + 1,
      id: 'future',
      name: 'Future',
      meshAssetId: 'm1',
    })).toBeNull();
  });

  it('refuses non-integer schema versions', () => {
    expect(() => assertSupportedCharacterSchemaVersion(1.5)).toThrow(/Invalid character schemaVersion/);
    expect(normalizeCharacter({
      schemaVersion: '1',
      id: 'badver',
      name: 'Bad',
      meshAssetId: 'm1',
    })).toBeNull();
  });

  it('round-trips an index', () => {
    const index = normalizeCharacterIndex({
      characters: [
        { id: 'a', name: 'A', meshAssetId: 'm1' },
        { id: 'bad' },
      ],
    });
    expect(index.characters).toHaveLength(1);
    expect(index.characters[0].id).toBe('a');
    expect(index.characters[0].settings.defaultClip).toBe(null);
    expect(index.characters[0].ragdoll.enabled).toBe(false);
  });
});

