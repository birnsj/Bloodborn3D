import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  createMaterialDefinition,
  normalizeMaterialDefinition,
  overridableMaterialKeys,
} from '../materials/MaterialDefinition.js';
import {
  INSTANCE_DIAGNOSTICS,
  applyInstanceEdit,
  listOverrides,
  rebaseInstanceDraft,
  createMaterialInstance,
  diffMaterialFields,
  isMaterialInstance,
  overridableKeysFor,
  overridesFromDiff,
  resetAllOverrides,
  resetOverride,
  resolveMaterialDefinition,
  resolveMaterialInstance,
  setOverride,
  validateMaterialInstance,
} from '../materials/materialInstance.js';
import {
  cloneMaterialDraft,
  isMaterialDraftDirty,
  materialDraftFingerprint,
  materialDraftToSavePayload,
} from '../editor/materials/materialDraft.js';
import { getMaterialDependents } from '../assets/AssetRegistry.js';
import { analyzeMaterialDuplicates } from '../materials/materialDuplicates.js';
import { createStaticAssetResolver } from '../player/createStaticAssetResolver.js';
import {
  __testResetAssetRoots,
  __testSetAssetRoots,
  createMaterialAssetFromDefinition,
} from '../../vite-plugins/assetFileApi.js';
import {
  materialDefinitionForDisk,
  updateMaterialAsset as updateMaterialAssetFromDefinition,
} from '../../vite-plugins/assetResourceOps.js';

const parent = (extra = {}) => createMaterialDefinition({
  id: 'mat_parent', name: 'Parent', baseColor: '#808080', roughness: 0.5, metalness: 0.1, ...extra,
});

describe('material instance resolution', () => {
  it('leaves a standalone material untouched', () => {
    const def = parent();
    const { definition, diagnostics } = resolveMaterialInstance(def, null);
    expect(definition).toBe(def);
    expect(diagnostics).toEqual([]);
    expect(isMaterialInstance(def)).toBe(false);
    expect(def.parentId).toBeNull();
    expect(def.overrides).toEqual({});
  });

  it('takes non-overridden fields from the parent and overridden ones from the instance', () => {
    const p = parent();
    const inst = createMaterialInstance(p, { id: 'mat_inst', overrides: { baseColor: '#ff0000' } });
    const a = resolveMaterialInstance(inst, p).definition;
    expect(a.baseColor).toBe('#ff0000');
    expect(a.roughness).toBe(0.5);
    expect(a.id).toBe('mat_inst');
    expect(a.parentId).toBe('mat_parent');

    const changed = normalizeMaterialDefinition({ ...p, roughness: 0.9, baseColor: '#00ff00' });
    const b = resolveMaterialInstance(inst, changed).definition;
    expect(b.roughness).toBe(0.9);
    expect(b.baseColor).toBe('#ff0000');
  });

  it('does not alias the parent and does not mutate it', () => {
    const p = parent({ uvScale: { x: 2, y: 3 } });
    const before = JSON.stringify(p);
    const inst = createMaterialInstance(p, { id: 'mat_inst' });
    const eff = resolveMaterialInstance(inst, p).definition;
    eff.uvScale.x = 99;
    expect(JSON.stringify(p)).toBe(before);
  });

  it('always uses the parent shading model and ignores physical-only overrides on a standard parent', () => {
    const p = parent();
    const inst = normalizeMaterialDefinition({
      id: 'mat_inst', parentId: 'mat_parent', shadingModel: 'physical', overrides: { clearcoat: 1, roughness: 0.2 },
    });
    const { definition, diagnostics } = resolveMaterialInstance(inst, p);
    expect(definition.shadingModel).toBe('standard');
    expect(definition.clearcoat).toBe(p.clearcoat);
    expect(definition.roughness).toBe(0.2);
    expect(diagnostics.map((d) => d.code)).toContain(INSTANCE_DIAGNOSTICS.OVERRIDE_IGNORED);
    expect(overridableKeysFor(p)).not.toContain('clearcoat');
  });

  it('allows physical-only overrides on a physical parent', () => {
    const p = parent({ shadingModel: 'physical' });
    expect(overridableKeysFor(p)).toContain('clearcoat');
    const inst = createMaterialInstance(p, { id: 'mat_inst', overrides: { clearcoat: 0.7 } });
    expect(resolveMaterialInstance(inst, p).definition.clearcoat).toBe(0.7);
  });

  it('never lets an instance override identity or shading model', () => {
    const keys = overridableMaterialKeys();
    for (const k of ['id', 'name', 'shadingModel', 'parentId', 'overrides', 'previewPath']) {
      expect(keys.has ? keys.has(k) : keys.includes(k)).toBe(false);
    }
    const inst = normalizeMaterialDefinition({
      id: 'mat_inst', parentId: 'mat_parent', overrides: { shadingModel: 'physical', name: 'x', roughness: 0.3 },
    });
    expect(inst.overrides).toEqual({ roughness: 0.3 });
  });

  it('degrades with a diagnostic when the parent is missing, itself or an instance', () => {
    const missing = normalizeMaterialDefinition({ id: 'a', parentId: 'gone', overrides: { roughness: 0.2 } });
    const r = resolveMaterialInstance(missing, null);
    expect(r.diagnostics[0].code).toBe(INSTANCE_DIAGNOSTICS.MISSING_PARENT);
    expect(r.definition.roughness).toBe(0.2);

    const self = normalizeMaterialDefinition({ id: 'a', parentId: 'a' });
    expect(resolveMaterialInstance(self, self).diagnostics[0].code).toBe(INSTANCE_DIAGNOSTICS.SELF_PARENT);

    const mid = normalizeMaterialDefinition({ id: 'mid', parentId: 'mat_parent' });
    const leaf = normalizeMaterialDefinition({ id: 'leaf', parentId: 'mid' });
    expect(resolveMaterialInstance(leaf, mid).diagnostics[0].code).toBe(INSTANCE_DIAGNOSTICS.PARENT_IS_INSTANCE);
    expect(validateMaterialInstance(leaf, () => mid).ok).toBe(false);
    expect(validateMaterialInstance(createMaterialInstance(parent(), { id: 'ok' }), () => parent()).ok).toBe(true);
  });

  it('refuses to create an instance of an instance', () => {
    const inst = createMaterialInstance(parent(), { id: 'mat_inst' });
    expect(() => createMaterialInstance(inst)).toThrow();
  });

  it('survives a JSON round trip, including an infinite attenuation distance', () => {
    const p = parent({ shadingModel: 'physical' });
    const inst = createMaterialInstance(p, { id: 'mat_inst', overrides: { clearcoat: 0.4 } });
    const again = normalizeMaterialDefinition(JSON.parse(JSON.stringify(inst)));
    expect(again.parentId).toBe('mat_parent');
    expect(again.overrides).toEqual({ clearcoat: 0.4 });
    const eff = resolveMaterialInstance(again, JSON.parse(JSON.stringify(p)));
    expect(eff.definition.attenuationDistance).toBe(Infinity);
  });

  it('resolves through a lookup', () => {
    const p = parent();
    const inst = createMaterialInstance(p, { id: 'mat_inst', overrides: { roughness: 0.1 } });
    const { definition } = resolveMaterialDefinition(inst, (id) => (id === 'mat_parent' ? p : null));
    expect(definition.roughness).toBe(0.1);
  });
});

describe('material instance override editing', () => {
  it('sets, resets one and resets all overrides', () => {
    const p = parent();
    let inst = createMaterialInstance(p, { id: 'mat_inst' });
    inst = setOverride(inst, 'roughness', 0.9, p);
    inst = setOverride(inst, 'metalness', 0.8, p);
    expect(inst.overrides).toEqual({ roughness: 0.9, metalness: 0.8 });
    inst = resetOverride(inst, 'roughness');
    expect(inst.overrides).toEqual({ metalness: 0.8 });
    expect(resolveMaterialInstance(inst, p).definition.roughness).toBe(p.roughness);
    inst = resetAllOverrides(inst);
    expect(inst.overrides).toEqual({});
  });

  it('drops an override that equals the parent value', () => {
    const p = parent();
    let inst = setOverride(createMaterialInstance(p, { id: 'i' }), 'roughness', 0.9, p);
    inst = setOverride(inst, 'roughness', p.roughness, p);
    expect(inst.overrides).toEqual({});
  });

  it('ignores a key the parent does not allow', () => {
    const p = parent();
    const inst = createMaterialInstance(p, { id: 'i' });
    expect(setOverride(inst, 'clearcoat', 1, p).overrides).toEqual({});
  });

  it('diffs two materials and builds overrides from the diff', () => {
    const a = parent();
    const b = normalizeMaterialDefinition({ ...a, id: 'mat_b', roughness: 0.2, baseColor: '#ffffff' });
    const diff = diffMaterialFields(b, a);
    expect(diff.map((d) => d.key).sort()).toEqual(['baseColor', 'roughness']);
    expect(overridesFromDiff(b, a)).toEqual({ baseColor: '#ffffff', roughness: 0.2 });
    const physical = normalizeMaterialDefinition({ ...a, id: 'mat_c', shadingModel: 'physical' });
    expect(overridesFromDiff(physical, a)).toBeNull();
  });
});

describe('material instance draft editing', () => {
  const setup = () => {
    const p = parent();
    const inst = createMaterialInstance(p, { id: 'mat_inst', overrides: { roughness: 0.9 } });
    return { p, effective: resolveMaterialInstance(inst, p).definition };
  };

  it('turns a form edit of the effective values into an override', () => {
    const { p, effective } = setup();
    const next = normalizeMaterialDefinition({ ...effective, baseColor: '#123456' });
    const out = applyInstanceEdit(effective, next, p);
    expect(out.overrides).toEqual({ roughness: 0.9, baseColor: '#123456' });
    expect(listOverrides(out, p).map((o) => o.key).sort()).toEqual(['baseColor', 'roughness']);
  });

  it('drops the override when the edit matches the parent, and never changes the shading model', () => {
    const { p, effective } = setup();
    const back = normalizeMaterialDefinition({ ...effective, roughness: p.roughness, shadingModel: 'physical' });
    const out = applyInstanceEdit(effective, back, p);
    expect(out.overrides).toEqual({});
    expect(out.shadingModel).toBe('standard');
  });

  it('renames without creating an override', () => {
    const { p, effective } = setup();
    const out = applyInstanceEdit(effective, normalizeMaterialDefinition({ ...effective, name: 'Renamed' }), p);
    expect(out.name).toBe('Renamed');
    expect(out.overrides).toEqual({ roughness: 0.9 });
  });

  it('shows the parent value again after a reset', () => {
    const { p, effective } = setup();
    const out = rebaseInstanceDraft(resetOverride(effective, 'roughness'), p);
    expect(out.roughness).toBe(p.roughness);
    expect(out.overrides).toEqual({});
  });

  it('leaves a standalone draft alone', () => {
    const p = parent();
    const next = normalizeMaterialDefinition({ ...p, roughness: 0.1 });
    expect(applyInstanceEdit(p, next, null)).toBe(next);
  });
});

describe('material instance draft undo / redo snapshots', () => {
  // useMaterialDraft stores clones of the whole draft on its undo/redo stacks, so a restored snapshot
  // must carry the parent link and the overrides, and dirty detection must see an override change.
  const effectiveInstance = (overrides = {}) => {
    const p = parent();
    const inst = createMaterialInstance(p, { id: 'mat_inst', overrides });
    return { p, draft: resolveMaterialInstance(inst, p).definition };
  };

  it('a cloned snapshot keeps the parent link and every override', () => {
    const { draft } = effectiveInstance({ roughness: 0.9 });
    const copy = cloneMaterialDraft(draft);
    expect(copy.parentId).toBe('mat_parent');
    expect(copy.overrides).toEqual({ roughness: 0.9 });
  });

  it('an override edit changes the fingerprint, and restoring the snapshot restores it', () => {
    const { p, draft } = effectiveInstance();
    const before = cloneMaterialDraft(draft);
    const edited = applyInstanceEdit(draft, normalizeMaterialDefinition({ ...draft, roughness: 0.9 }), p);
    expect(materialDraftFingerprint(edited)).not.toBe(materialDraftFingerprint(before));
    expect(isMaterialDraftDirty(before, edited)).toBe(true);
    // undo: put the snapshot back
    const undone = cloneMaterialDraft(before);
    expect(undone.overrides).toEqual({});
    expect(isMaterialDraftDirty(before, undone)).toBe(false);
    // redo: the edited snapshot comes back with its override
    expect(cloneMaterialDraft(edited).overrides).toEqual({ roughness: 0.9 });
  });

  it('resetting an override is itself undoable (the pre-reset snapshot still has it)', () => {
    const { p, draft } = effectiveInstance({ roughness: 0.9 });
    const beforeReset = cloneMaterialDraft(draft);
    const after = rebaseInstanceDraft(resetOverride(draft, 'roughness'), p);
    expect(after.overrides).toEqual({});
    expect(isMaterialDraftDirty(beforeReset, after)).toBe(true);
    expect(cloneMaterialDraft(beforeReset).overrides).toEqual({ roughness: 0.9 });
    expect(cloneMaterialDraft(beforeReset).roughness).toBe(0.9);
  });

  it('the payload that is saved is sparse and keeps the parent', () => {
    const { p, draft } = effectiveInstance({ roughness: 0.9 });
    const saved = materialDraftToSavePayload(applyInstanceEdit(draft, normalizeMaterialDefinition({ ...draft, metalness: 0.4 }), p));
    expect(saved.parentId).toBe('mat_parent');
    expect(saved.overrides).toEqual({ roughness: 0.9, metalness: 0.4 });
  });
});

describe('material duplicate analysis', () => {
  const textured = (id, extra = {}) => createMaterialDefinition({
    id, name: id, baseColorMapId: 'tex_a', normalMapId: 'tex_n', ...extra,
  });

  it('groups standalone materials that share textures and reports what differs', () => {
    const report = analyzeMaterialDuplicates([
      textured('a'),
      textured('b', { roughness: 0.2 }),
      textured('c', { roughness: 0.2, metalness: 0.5 }),
      textured('other', { baseColorMapId: 'tex_z' }),
      createMaterialDefinition({ id: 'plain_1' }),
      createMaterialDefinition({ id: 'plain_2' }),
    ]);
    expect(report).toHaveLength(1);
    const group = report[0];
    expect(group.members.map((m) => m.id).sort()).toEqual(['a', 'b', 'c']);
    const parentId = group.parentId;
    expect(group.members.find((m) => m.id === parentId).differences).toEqual([]);
  });

  it('skips instances, singletons and untextured materials, and changes nothing', () => {
    const a = textured('a');
    const inst = createMaterialInstance(a, { id: 'inst' });
    const before = JSON.stringify([a, inst]);
    expect(analyzeMaterialDuplicates([a, inst])).toEqual([]);
    expect(JSON.stringify([a, inst])).toBe(before);
  });
});

describe('material instance storage', () => {
  it('writes an instance sparse and a standalone file with no instance fields', () => {
    const p = parent();
    const inst = createMaterialInstance(p, { id: 'mat_inst', overrides: { roughness: 0.2 } });
    const disk = materialDefinitionForDisk(inst);
    expect(Object.keys(disk).sort()).toEqual([
      'createdAt', 'id', 'name', 'overrides', 'parentId', 'previewPath', 'schemaVersion', 'shadingModel', 'type', 'updatedAt',
    ].sort());
    expect(disk.overrides).toEqual({ roughness: 0.2 });

    const standalone = materialDefinitionForDisk(p);
    expect('parentId' in standalone).toBe(false);
    expect('overrides' in standalone).toBe(false);
  });

  it('finds dependents from registry meta', () => {
    const registry = { assets: [
      { id: 'mat_parent', kind: 'material', meta: {} },
      { id: 'a', kind: 'material', meta: { parentId: 'mat_parent' } },
      { id: 'b', kind: 'material', meta: { parentId: 'other' } },
      { id: 'c', kind: 'texture', meta: { parentId: 'mat_parent' } },
    ] };
    expect(getMaterialDependents(registry, 'mat_parent').map((e) => e.id)).toEqual(['a']);
  });
});

describe('material instance server and player', () => {
  let tmp;
  beforeEach(async () => {
    tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-mat-inst-'));
    __testSetAssetRoots(tmp);
  });
  afterEach(async () => {
    __testResetAssetRoots();
    await fs.rm(tmp, { recursive: true, force: true });
  });

  it('creates an instance whose registry meta shows the effective values', async () => {
    const parentAsset = await createMaterialAssetFromDefinition({ name: 'P', baseColor: '#102030', roughness: 0.4 });
    const inst = await createMaterialAssetFromDefinition({
      name: 'I', parentId: parentAsset.asset.id, overrides: { roughness: 0.9 },
    });
    expect(inst.asset.meta.parentId).toBe(parentAsset.asset.id);
    expect(inst.asset.meta.baseColor).toBe('#102030');
    expect(inst.asset.meta.roughness).toBe(0.9);
    const onDisk = JSON.parse(await fs.readFile(path.join(tmp, inst.asset.path), 'utf8'));
    expect(onDisk.overrides).toEqual({ roughness: 0.9 });
    expect(onDisk.baseColor).toBeUndefined();
  });

  it('rejects a missing parent and an instance parent', async () => {
    await expect(createMaterialAssetFromDefinition({ name: 'X', parentId: 'nope' }))
      .rejects.toMatchObject({ code: 'INVALID_MATERIAL_PARENT' });
    const p = await createMaterialAssetFromDefinition({ name: 'P' });
    const i = await createMaterialAssetFromDefinition({ name: 'I', parentId: p.asset.id });
    await expect(createMaterialAssetFromDefinition({ name: 'Y', parentId: i.asset.id }))
      .rejects.toMatchObject({ code: 'INVALID_MATERIAL_PARENT' });
  });

  it('refreshes dependents when the parent changes and the player resolves through the parent', async () => {
    const p = await createMaterialAssetFromDefinition({ name: 'P', baseColor: '#102030', roughness: 0.4 });
    const i = await createMaterialAssetFromDefinition({
      name: 'I', parentId: p.asset.id, overrides: { roughness: 0.9 },
    });
    const updated = await updateMaterialAssetFromDefinition(p.asset.id, { baseColor: '#aa0000' });
    expect(updated.dependents).toEqual([i.asset.id]);
    const dep = updated.registry.assets.find((a) => a.id === i.asset.id);
    expect(dep.meta.baseColor).toBe('#aa0000');
    expect(dep.meta.roughness).toBe(0.9);

    const resolver = await createStaticAssetResolver({
      fetchJson: async (url) => {
        if (url.endsWith('registry.json')) return updated.registry;
        const hit = updated.registry.assets.find((a) => url.endsWith(a.path));
        if (!hit) throw new Error(`no file for ${url}`);
        return JSON.parse(await fs.readFile(path.join(tmp, hit.path), 'utf8'));
      },
    });
    const def = await resolver.getMaterialDefinition(i.asset.id);
    expect(def.baseColor).toBe('#aa0000');
    expect(def.roughness).toBe(0.9);
  });

  it('keeps resolving after the instance is renamed', async () => {
    const p = await createMaterialAssetFromDefinition({ name: 'P', baseColor: '#102030' });
    const i = await createMaterialAssetFromDefinition({ name: 'I', parentId: p.asset.id });
    const renamed = await updateMaterialAssetFromDefinition(i.asset.id, { name: 'Renamed' });
    expect(renamed.asset.name).toBe('Renamed');
    expect(renamed.asset.meta.parentId).toBe(p.asset.id);
    expect(renamed.asset.meta.baseColor).toBe('#102030');
  });

  it('will not turn a parent that has instances into an instance', async () => {
    const a = await createMaterialAssetFromDefinition({ name: 'A' });
    await createMaterialAssetFromDefinition({ name: 'B', parentId: a.asset.id });
    const c = await createMaterialAssetFromDefinition({ name: 'C' });
    await expect(updateMaterialAssetFromDefinition(a.asset.id, { parentId: c.asset.id }))
      .rejects.toMatchObject({ code: 'INVALID_MATERIAL_PARENT' });
  });
});
