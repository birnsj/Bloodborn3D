import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  applyAffixes,
  describeAssetName,
  formatAssetName,
  isGenericAssetLabel,
  stripAffixes,
} from '../assets/lineProducerNaming.js';
import { generateLineProducerProposals } from '../assets/lineProducerGenerate.js';
import {
  defaultLineProducerRules,
  normalizeAffix,
  normalizeLineProducerRules,
  validateLineProducerFolder,
} from '../assets/lineProducerRules.js';
import { scanLineProducerRegistry } from '../assets/lineProducerScan.js';
import { detectLineProducerConflicts } from '../editor/lineProducer/lineProducerConflicts.js';
import { createProposalStore } from '../editor/lineProducer/proposalStore.js';
import { startDevApi } from './helpers/devApiHarness.js';
import {
  lineProducerRulesApiPlugin,
  lineProducerRulesPath,
  readLineProducerRules,
  writeLineProducerRules,
} from '../../vite-plugins/lineProducerRulesApi.js';
import {
  TOOL_ROOT,
  __testResetProjectsWorkspace,
  __testSetProjectsWorkspace,
  getActiveProject,
  setActiveDefaultProject,
  setActiveProjectByDir,
} from '../../vite-plugins/projectWorkspace.js';

function row(partial) {
  return {
    id: partial.id,
    kind: partial.kind || 'texture',
    kindLabel: partial.kindLabel || 'Texture',
    name: partial.name,
    folder: partial.folder || 'Project Content/Textures',
    path: partial.path || `Project Content/Textures/${partial.id}.png`,
    filename: `${partial.id}.png`,
    originalName: partial.originalName || '',
    tags: partial.tags || [],
    provider: partial.provider || '',
    prompt: partial.prompt || '',
    needsReview: Boolean(partial.needsReview),
    asset: {
      id: partial.id,
      kind: partial.kind || 'texture',
      name: partial.name,
      folder: partial.folder || 'Project Content/Textures',
      path: partial.path || `Project Content/Textures/${partial.id}.png`,
      originalName: partial.originalName || '',
      tags: partial.tags || [],
      meta: partial.meta || {},
    },
  };
}

function rulesWith(patch = {}) {
  const rules = defaultLineProducerRules();
  if (patch.texture) rules.types.texture = { ...rules.types.texture, ...patch.texture };
  if (patch.mesh) rules.types.mesh = { ...rules.types.mesh, ...patch.mesh };
  if (patch.subfolders) rules.subfolders = { ...rules.subfolders, ...patch.subfolders };
  return rules;
}

describe('Line Producer naming and rules', () => {
  it('formats each naming convention from the same source words', () => {
    expect(formatAssetName('wooden crate', 'preserve')).toBe('wooden crate');
    expect(formatAssetName('wooden crate', 'title')).toBe('Wooden_Crate');
    expect(formatAssetName('wooden crate', 'pascal')).toBe('WoodenCrate');
    expect(formatAssetName('Wooden Crate', 'snake')).toBe('wooden_crate');
  });

  it('normalizes prefixes and suffixes and does not add them twice', () => {
    expect(normalizeAffix('  T_/  ')).toBe('T_');
    expect(stripAffixes('T_Crate', 'T_', '')).toBe('Crate');
    expect(applyAffixes('Crate', 'T_', '_A')).toBe('T_Crate_A');
    expect(applyAffixes('T_Crate_A', 'T_', '_A')).toBe('T_Crate_A');
  });

  it('recognizes generic generated names, UUIDs, hashes, and task ids', () => {
    expect(isGenericAssetLabel('550e8400-e29b-41d4-a716-446655440000')).toBe(true);
    expect(isGenericAssetLabel('a1b2c3d4e5f6')).toBe(true);
    expect(isGenericAssetLabel('tex_ab12cd34')).toBe(true);
    expect(isGenericAssetLabel('meshy_preview_01')).toBe(true);
    expect(isGenericAssetLabel('untitled')).toBe(true);
    expect(isGenericAssetLabel('output_003')).toBe(true);
    expect(isGenericAssetLabel('Abandoned Parking')).toBe(false);
  });

  it('uses existing descriptive fields and flags missing identity as Needs Review', () => {
    expect(describeAssetName(row({ id: 'tex_a', name: 'Crate' })).core).toBe('Crate');
    expect(describeAssetName(row({
      id: 'tex_b',
      name: '550e8400-e29b-41d4-a716-446655440000',
      originalName: 'stone_wall.png',
    })).core).toBe('stone_wall');
    const prompted = describeAssetName(row({
      id: 'tex_c',
      name: 'untitled',
      tags: ['openart'],
      prompt: 'a rainy cobblestone alley at dusk with lanterns',
    }));
    expect(prompted.needsReview).toBe(true);
    expect(prompted.reason).toMatch(/generation prompt/);
    const missing = describeAssetName(row({
      id: 'tex_d',
      name: '550e8400-e29b-41d4-a716-446655440000',
    }));
    expect(missing.needsReview).toBe(true);
    expect(missing.reason).toMatch(/Not enough descriptive information/);
  });

  it('does not turn a full generation prompt into a filename', () => {
    const prompt = 'Create a highly detailed cinematic photograph of a wet alley with neon signs and fog rolling across the cobblestones while rain falls';
    const described = describeAssetName(row({
      id: 'tex_prompt',
      name: 'untitled',
      prompt,
    }));
    expect(described.needsReview).toBe(true);
    expect(described.core).not.toBe(prompt);
    expect(described.core).toBe('untitled');
  });

  it('does not name from ambiguous tags and keeps a single descriptive tag', () => {
    const one = describeAssetName(row({
      id: 'tex_tag',
      name: 'untitled',
      tags: ['oak door'],
    }));
    expect(one.core).toBe('oak door');
    const many = describeAssetName(row({
      id: 'tex_tags',
      name: 'untitled',
      tags: ['wood', 'metal'],
    }));
    expect(many.needsReview).toBe(true);
    expect(many.reason).toMatch(/ambiguous or conflicting/);
  });
});

describe('Line Producer proposal generation', () => {
  const rows = [
    row({ id: 'tex_b', name: 'Barrel' }),
    row({ id: 'tex_a', name: 'Crate' }),
    row({
      id: 'tex_generic',
      name: '550e8400-e29b-41d4-a716-446655440000',
      originalName: 'oak_door.png',
    }),
  ];

  it('numbers deterministically and repeats the same proposals', () => {
    const rules = rulesWith({
      texture: { numbering: { enabled: true, pad: 2, start: 1 }, prefix: 'T_' },
    });
    const first = generateLineProducerProposals(rows, rules);
    const second = generateLineProducerProposals(rows, rules);
    expect(first).toEqual(second);
    expect(first.tex_a.proposedName).toBe('T_Crate_01');
    expect(first.tex_b.proposedName).toBe('T_Barrel_01');
    expect(first.tex_generic.proposedName).toBe('T_oak_door_01');
  });

  it('numbers matching names in a folder and leaves unrelated names at 01', () => {
    const rules = rulesWith({
      texture: {
        numbering: { enabled: true, pad: 2, start: 1 },
        prefix: 'T_',
        namingFormat: 'title',
      },
    });
    const generated = generateLineProducerProposals([
      row({ id: 'tex_wood_b', name: 'Wood Planks' }),
      row({ id: 'tex_wood_a', name: 'Wood Planks' }),
      row({ id: 'tex_stone', name: 'Stone Wall' }),
    ], rules);
    expect(generated.tex_wood_a.proposedName).toBe('T_Wood_Planks_01');
    expect(generated.tex_wood_b.proposedName).toBe('T_Wood_Planks_02');
    expect(generated.tex_stone.proposedName).toBe('T_Stone_Wall_01');
  });

  it('preserves a valid existing number and does not reuse a number held by an unselected asset', () => {
    const rules = rulesWith({
      texture: {
        numbering: { enabled: true, pad: 2, start: 1 },
        prefix: 'T_',
        namingFormat: 'title',
      },
    });
    const rows = [
      row({ id: 'tex_keep', name: 'T_Wood_Planks_02' }),
      row({ id: 'tex_new', name: 'Wood Planks' }),
    ];
    const generated = generateLineProducerProposals(rows, rules);
    expect(generated.tex_keep.proposedName).toBe('T_Wood_Planks_02');
    expect(generated.tex_new.proposedName).toBe('T_Wood_Planks_01');
    const selected = generateLineProducerProposals(rows, rules, { ids: ['tex_new'] });
    expect(selected.tex_new.proposedName).toBe('T_Wood_Planks_01');
    const occupied = generateLineProducerProposals(
      [
        row({ id: 'tex_keep', name: 'T_Wood_Planks_01' }),
        row({ id: 'tex_new', name: 'Wood Planks' }),
      ],
      rules,
      { ids: ['tex_new'] },
    );
    expect(occupied.tex_new.proposedName).toBe('T_Wood_Planks_02');
  });

  it('does not stack prefixes, suffixes, or numbering on a second pass from the scanned row', () => {
    const rules = rulesWith({
      texture: {
        prefix: 'T_',
        suffix: '_D',
        numbering: { enabled: true, pad: 2, start: 1 },
      },
    });
    const first = generateLineProducerProposals(rows, rules);
    const fromScanAgain = generateLineProducerProposals(rows, rules);
    expect(fromScanAgain.tex_a.proposedName).toBe(first.tex_a.proposedName);
    expect(fromScanAgain.tex_a.proposedName).toBe('T_Crate_D_01');
    const alreadyNamed = generateLineProducerProposals(
      [row({ id: 'tex_a', name: 'T_Crate_D' })],
      rulesWith({ texture: { prefix: 'T_', suffix: '_D' } }),
    );
    expect(alreadyNamed.tex_a.proposedName).toBe('T_Crate_D');
  });

  it('generates only for selected assets when ids are provided', () => {
    const generated = generateLineProducerProposals(rows, defaultLineProducerRules(), { ids: ['tex_a'] });
    expect(Object.keys(generated)).toEqual(['tex_a']);
    expect(generated.tex_a.proposedName).toBe('T_Crate');
  });

  it('keeps a disabled type unchanged and preserves folders when asked', () => {
    const generated = generateLineProducerProposals(rows, rulesWith({
      texture: { enabled: false, prefix: 'T_' },
    }));
    expect(generated.tex_a.proposedName).toBe('Crate');
    expect(generated.tex_a.proposedFolder).toBe('Project Content/Textures');
  });

  it('proposes destination and metadata subfolders without creating them', () => {
    const generated = generateLineProducerProposals(
      [row({ id: 'tex_a', name: 'Crate', tags: ['wood'], provider: 'OpenArt', meta: { title: 'Oak Lid' } })],
      rulesWith({
        texture: { preserveFolder: false, destinationFolder: 'Project Content/Textures/Props' },
        subfolders: { byTag: true, byKind: false, byProvider: true, byMetadata: true },
      }),
    );
    expect(generated.tex_a.proposedFolder).toBe('Project Content/Textures/Props/Wood/OpenArt/Oak_Lid');
  });

  it('lets an unlocked Project Content asset take an Engine Content destination', () => {
    const generated = generateLineProducerProposals(
      [row({ id: 'tex_a', name: 'Crate' })],
      rulesWith({
        texture: { preserveFolder: false, destinationFolder: 'Engine Content/Textures' },
      }),
    );
    expect(generated.tex_a.proposedFolder).toBe('Engine Content/Textures');
    expect(validateLineProducerFolder('Engine Content/Textures').ok).toBe(true);
    const locked = generateLineProducerProposals(
      [row({ id: 'tex_a', name: 'Crate' })],
      rulesWith({
        texture: { preserveFolder: false, destinationFolder: 'Engine Content/Textures' },
      }),
      { proposals: { tex_a: { rootLocked: true } } },
    );
    expect(locked.tex_a.proposedFolder).toBe('Project Content/Textures');
  });

  it('keeps Engine Content type folders on Engine Content when preserve folder is off', () => {
    const generated = generateLineProducerProposals(
      [row({
        id: 'tex_engine',
        name: 'Verify',
        folder: 'Engine Content/Textures',
        path: 'Engine Content/Textures/tex_engine.png',
      })],
      rulesWith({
        texture: { preserveFolder: false, destinationFolder: '' },
      }),
    );
    expect(generated.tex_engine.proposedFolder).toBe('Engine Content/Textures');
    const toProject = generateLineProducerProposals(
      [row({
        id: 'tex_engine',
        name: 'Verify',
        folder: 'Engine Content/Textures',
        path: 'Engine Content/Textures/tex_engine.png',
      })],
      rulesWith({
        texture: { preserveFolder: false, destinationFolder: 'Project Content/Textures' },
      }),
    );
    expect(toProject.tex_engine.proposedFolder).toBe('Engine Content/Textures');
  });

  it('leaves the source registry and rows unchanged', () => {
    const registry = {
      assets: [{
        id: 'tex_a',
        kind: 'texture',
        name: 'Crate',
        folder: 'Project Content/Textures',
        path: 'Project Content/Textures/tex_a.png',
        tags: ['wood'],
        meta: { bytes: 4 },
      }],
    };
    const snapshot = JSON.parse(JSON.stringify(registry));
    const scanned = scanLineProducerRegistry(registry);
    generateLineProducerProposals(scanned.rows, defaultLineProducerRules());
    expect(registry).toEqual(snapshot);
    expect(scanned.rows[0].name).toBe('Crate');
  });
});

describe('Line Producer conflicts and manual proposals', () => {
  const rows = [
    row({ id: 'tex_a', name: 'Crate' }),
    row({ id: 'tex_b', name: 'Barrel' }),
    row({ id: 'tex_c', name: 'crate' }),
  ];

  it('detects duplicate and case-insensitive collisions, including unchanged assets', () => {
    const proposals = {
      tex_b: { proposedName: 'Crate', proposedFolder: 'Project Content/Textures' },
    };
    const conflicts = detectLineProducerConflicts(rows, proposals, rows.map((item) => item.asset));
    expect(conflicts.tex_a.issues.join(' ')).toMatch(/Existing conflict/);
    expect(conflicts.tex_b.issues.join(' ')).toMatch(/New conflict|same display name/);
    expect(conflicts.tex_c.issues.join(' ')).toMatch(/Existing conflict/);
    expect(conflicts.tex_a.suggestedName).toMatch(/_0\d$/);
  });

  it('keeps an existing conflict visible without treating an unrelated proposal as blocked', () => {
    const conflictRows = [
      row({ id: 'tex_a', name: 'Crate' }),
      row({ id: 'tex_c', name: 'Crate' }),
      row({ id: 'tex_b', name: 'Barrel' }),
    ];
    const conflicts = detectLineProducerConflicts(conflictRows, {
      tex_b: { proposedName: 'Keg', proposedFolder: 'Project Content/Textures' },
    }, conflictRows.map((item) => item.asset));
    expect(conflicts.tex_a.kind).toBe('existing');
    expect(conflicts.tex_c.kind).toBe('existing');
    expect(conflicts.tex_b).toBeUndefined();
  });

  it('flags a collision with a registry asset that is not in the review table', () => {
    const conflicts = detectLineProducerConflicts(
      [row({ id: 'tex_a', name: 'Crate' })],
      { tex_a: { proposedName: 'Room', proposedFolder: 'Project Content/Textures' } },
      [
        { id: 'tex_a', name: 'Crate', folder: 'Project Content/Textures' },
        { id: 'lvl_room', name: 'Room', folder: 'Project Content/Textures' },
      ],
    );
    expect(conflicts.tex_a.issues.join(' ')).toMatch(/New conflict|same display name/);
  });

  it('flags invalid names, invalid folders, and long values', () => {
    const proposals = {
      tex_a: { proposedName: 'bad/name', proposedFolder: 'Engine Content/Textures' },
      tex_b: { proposedName: 'x'.repeat(129), proposedFolder: `Project Content/${'a'.repeat(200)}` },
    };
    const conflicts = detectLineProducerConflicts(rows, proposals);
    expect(conflicts.tex_a.issues.join(' ')).toMatch(/path separators/);
    expect(conflicts.tex_b.issues.join(' ')).toMatch(/128|180|characters/);
    const locked = detectLineProducerConflicts(rows, {
      tex_a: { proposedName: 'Crate', proposedFolder: 'Engine Content/Textures', rootLocked: true },
    });
    expect(locked.tex_a.issues.join(' ')).toMatch(/Unlock this asset/);
  });

  it('keeps a manual proposal unless replace is requested', () => {
    const store = createProposalStore();
    store.seedFromRows(rows);
    store.setProposal('tex_a', { proposedName: 'Handmade', proposedFolder: 'Project Content/Textures' });
    const generated = generateLineProducerProposals(rows, defaultLineProducerRules());
    store.applyGenerated(generated, { replaceManual: false });
    expect(store.getSnapshot().tex_a.proposedName).toBe('Handmade');
    expect(store.getSnapshot().tex_b.proposedName).toBe('T_Barrel');
    store.applyGenerated(generated, { replaceManual: true });
    expect(store.getSnapshot().tex_a.proposedName).toBe('T_Crate');
  });
});

describe('Line Producer rule persistence', () => {
  let tmpRoot = null;
  let api = null;

  async function writeFixture(dir, slug, registryName) {
    await fs.mkdir(path.join(dir, 'assets'), { recursive: true });
    await fs.writeFile(path.join(dir, 'project.json'), JSON.stringify({
      schemaVersion: 1,
      name: slug,
      slug,
    }));
    await fs.writeFile(
      path.join(dir, 'assets', 'registry.json'),
      JSON.stringify({ assets: [{ id: 'tex_keep', name: registryName }] }),
    );
  }

  beforeEach(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-lineprod-rules-'));
    await __testSetProjectsWorkspace({
      projectsDir: path.join(tmpRoot, 'projects'),
      activeFile: path.join(tmpRoot, 'active-project.json'),
    });
    api = await startDevApi(lineProducerRulesApiPlugin());
  });

  afterEach(async () => {
    if (api) await api.close();
    api = null;
    await setActiveDefaultProject();
    __testResetProjectsWorkspace();
    if (tmpRoot) {
      await fs.rm(tmpRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
      tmpRoot = null;
    }
  });

  it('stores BloodBound rules beside the tool, not as a global shared file', () => {
    expect(lineProducerRulesPath({ id: 'bloodbound', projectDir: null })).toBe(
      path.join(TOOL_ROOT, '.editor-local', 'line-producer-rules.bloodbound.json'),
    );
    expect(lineProducerRulesPath({ id: 'other', projectDir: null })).not.toBe(
      lineProducerRulesPath({ id: 'bloodbound', projectDir: null }),
    );
  });

  it('saves and reloads rules for one project without touching the registry', async () => {
    const projectDir = path.join(tmpRoot, 'alpha');
    await writeFixture(projectDir, 'alpha', 'Keep Alpha');
    const registryPath = path.join(projectDir, 'assets', 'registry.json');
    const before = await fs.readFile(registryPath, 'utf8');
    await setActiveProjectByDir(projectDir);
    const next = defaultLineProducerRules();
    next.types.texture.prefix = 'TEX_';
    const saved = await writeLineProducerRules(next);
    expect(saved.types.texture.prefix).toBe('TEX_');
    expect((await readLineProducerRules()).types.texture.prefix).toBe('TEX_');
    expect(await fs.readFile(registryPath, 'utf8')).toBe(before);
    expect(lineProducerRulesPath(getActiveProject())).toBe(
      path.join(projectDir, '.editor-local', 'line-producer-rules.json'),
    );
  });

  it('keeps rules separate when switching projects and rejects a mismatched save', async () => {
    const alpha = path.join(tmpRoot, 'alpha');
    const beta = path.join(tmpRoot, 'beta');
    await writeFixture(alpha, 'alpha', 'Alpha');
    await writeFixture(beta, 'beta', 'Beta');

    await setActiveProjectByDir(alpha);
    const alphaRules = defaultLineProducerRules();
    alphaRules.types.mesh.prefix = 'MESH_';
    const putAlpha = await api.request('/api/line-producer-rules', {
      method: 'PUT',
      body: { projectId: 'alpha', rules: alphaRules },
    });
    expect(putAlpha.status).toBe(200);

    await setActiveProjectByDir(beta);
    const getBeta = await api.request('/api/line-producer-rules');
    expect(getBeta.json.projectId).toBe('beta');
    expect(getBeta.json.rules.types.mesh.prefix).toBe('SM_');

    const mismatch = await api.request('/api/line-producer-rules', {
      method: 'PUT',
      body: { projectId: 'alpha', rules: alphaRules },
    });
    expect(mismatch.status).toBe(409);

    const betaRules = defaultLineProducerRules();
    betaRules.types.audio.prefix = 'AUD_';
    await api.request('/api/line-producer-rules', {
      method: 'PUT',
      body: { projectId: 'beta', rules: betaRules },
    });

    await setActiveProjectByDir(alpha);
    const getAlpha = await api.request('/api/line-producer-rules');
    expect(getAlpha.json.rules.types.mesh.prefix).toBe('MESH_');
    expect(getAlpha.json.rules.types.audio.prefix).toBe('S_');
    expect(JSON.parse(await fs.readFile(path.join(alpha, 'assets', 'registry.json'), 'utf8')).assets[0].name)
      .toBe('Alpha');
    expect(JSON.parse(await fs.readFile(path.join(beta, 'assets', 'registry.json'), 'utf8')).assets[0].name)
      .toBe('Beta');
  });

  it('normalizes unknown stored fields back to the schema defaults', () => {
    const normalized = normalizeLineProducerRules({
      types: { texture: { prefix: '  TX_  ', namingFormat: 'nope' } },
    });
    expect(normalized.types.texture.prefix).toBe('TX_');
    expect(normalized.types.texture.namingFormat).toBe('preserve');
    expect(normalized.types.mesh.prefix).toBe('SM_');
  });
});
