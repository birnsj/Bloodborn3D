/**
 * Hidden selections, consecutive Selected only numbering, and Conflicts tab
 * agreement with the Apply planner.
 */
import { describe, expect, it } from 'vitest';
import { detectLineProducerConflicts } from '../assets/lineProducerConflicts.js';
import { generateLineProducerProposals } from '../assets/lineProducerGenerate.js';
import { planLineProducerApply } from '../assets/lineProducerApply.js';
import { defaultLineProducerRules } from '../assets/lineProducerRules.js';
import {
  applyIdsForChoice,
  hiddenSelectedIds,
  selectionSummary,
} from '../editor/lineProducer/lineProducerSelection.js';

function row(partial) {
  return {
    id: partial.id,
    kind: 'texture',
    name: partial.name,
    folder: partial.folder || 'Project Content/Textures',
    path: partial.path || `Project Content/Textures/${partial.id}.png`,
    filename: `${partial.id}.png`,
    originalName: '',
    tags: [],
  };
}

function numberedRules() {
  const rules = defaultLineProducerRules();
  rules.types.texture.prefix = 'T_';
  rules.types.texture.namingFormat = 'title';
  rules.types.texture.numbering = { enabled: true, pad: 2, start: 1 };
  return rules;
}

describe('Line Producer hidden selection', () => {
  const visible = [row({ id: 'tex_a', name: 'Crate' })];

  it('counts selected rows the filters hide and keeps them in the summary', () => {
    const selected = new Set(['tex_a', 'tex_b', 'tex_c']);
    expect(hiddenSelectedIds(selected, visible)).toEqual(['tex_b', 'tex_c']);
    expect(selectionSummary(3, 2)).toBe('3 selected (2 hidden by filters)');
    expect(selectionSummary(1, 0)).toBe('1 selected');
  });

  it('drops hidden ids only when the user chooses visible selected assets', () => {
    const selected = ['tex_a', 'tex_b'];
    expect(applyIdsForChoice(selected, visible, 'all')).toEqual(selected);
    expect(applyIdsForChoice(selected, visible, 'visible')).toEqual(['tex_a']);
  });
});

describe('Line Producer selected-only numbering', () => {
  const rows = [
    row({ id: 'tex_a', name: 'Wood Planks' }),
    row({ id: 'tex_b', name: 'Wood Planks' }),
    row({ id: 'tex_keep', name: 'T_Wood_Planks_03' }),
  ];

  it('gives the second Selected only pass the next free number', () => {
    const rules = numberedRules();
    const first = generateLineProducerProposals(rows, rules, { ids: ['tex_a'], registryAssets: rows });
    expect(first.tex_a.proposedName).toBe('T_Wood_Planks_01');
    const proposals = {
      tex_a: { ...first.tex_a, manual: false },
    };
    const second = generateLineProducerProposals(rows, rules, {
      ids: ['tex_b'],
      registryAssets: rows,
      proposals,
    });
    expect(second.tex_b.proposedName).toBe('T_Wood_Planks_02');
    const again = generateLineProducerProposals(rows, rules, {
      ids: ['tex_b'],
      registryAssets: rows,
      proposals: { ...proposals, tex_b: { ...second.tex_b } },
    });
    expect(again.tex_b.proposedName).toBe('T_Wood_Planks_02');
  });

  it('reserves a manual proposal and an existing registry number', () => {
    const rules = numberedRules();
    const generated = generateLineProducerProposals(rows, rules, {
      ids: ['tex_b'],
      registryAssets: rows,
      proposals: {
        tex_a: { proposedName: 'T_Wood_Planks_01', proposedFolder: 'Project Content/Textures', manual: true },
      },
    });
    expect(generated.tex_a).toBeUndefined();
    expect(generated.tex_b.proposedName).toBe('T_Wood_Planks_02');
  });

  it('still keeps a valid existing number on the asset being generated', () => {
    const rules = numberedRules();
    const named = [row({ id: 'tex_keep', name: 'T_Wood_Planks_04' })];
    const generated = generateLineProducerProposals(named, rules, { registryAssets: named });
    expect(generated.tex_keep.proposedName).toBe('T_Wood_Planks_04');
  });
});

describe('Line Producer conflict agreement', () => {
  const rows = [
    row({ id: 'tex_a', name: 'Crate' }),
    row({ id: 'tex_b', name: 'Barrel' }),
  ];
  const assets = rows.map((item) => ({
    id: item.id, kind: 'texture', name: item.name, folder: item.folder, path: item.path,
  }));

  it('does not treat an unchecked proposal as a conflict for the selected batch', () => {
    const proposals = {
      tex_a: { proposedName: 'Shared', proposedFolder: rows[0].folder },
      tex_b: { proposedName: 'Shared', proposedFolder: rows[1].folder },
    };
    const conflicts = detectLineProducerConflicts(rows, proposals, assets, ['tex_a']);
    const plan = planLineProducerApply({
      rows, proposals, selectedIds: ['tex_a'], registryAssets: assets,
    });
    expect(conflicts.tex_a).toBeUndefined();
    expect(plan.canApply).toBe(true);
  });

  it('flags the same new name conflict the planner blocks when both are selected', () => {
    const proposals = {
      tex_a: { proposedName: 'Shared', proposedFolder: rows[0].folder },
      tex_b: { proposedName: 'Shared', proposedFolder: rows[1].folder },
    };
    const conflicts = detectLineProducerConflicts(rows, proposals, assets, ['tex_a', 'tex_b']);
    const plan = planLineProducerApply({
      rows, proposals, selectedIds: ['tex_a', 'tex_b'], registryAssets: assets,
    });
    expect(plan.canApply).toBe(false);
    expect(conflicts.tex_a.kind).toBe('introduced');
    expect(conflicts.tex_b.issues.join(' ')).toMatch(/New conflict/);
  });

  it('flags a path collision the planner blocks', () => {
    const twins = [
      row({ id: 'tex_a', name: 'Crate', path: 'Project Content/Textures/same.png' }),
      row({ id: 'tex_b', name: 'Barrel', path: 'Project Content/Props/same.png', folder: 'Project Content/Props' }),
    ];
    twins[0].filename = 'same.png';
    twins[1].filename = 'same.png';
    const assetsBoth = twins.map((item) => ({
      id: item.id, kind: 'texture', name: item.name, folder: item.folder, path: item.path,
    }));
    const proposals = {
      tex_b: { proposedName: 'Barrel', proposedFolder: 'Project Content/Textures' },
    };
    const plan = planLineProducerApply({
      rows: twins, proposals, selectedIds: ['tex_b'], registryAssets: assetsBoth,
    });
    const conflicts = detectLineProducerConflicts(twins, proposals, assetsBoth, ['tex_b']);
    expect(plan.blocked[0].reason).toMatch(/file with that name already exists/);
    expect(conflicts.tex_b.kind).toBe('path');
    expect(conflicts.tex_b.issues.join(' ')).toMatch(/file with that name already exists/);
  });

  it('keeps an existing duplicate labeled existing when neither row is changing', () => {
    const dupes = [
      row({ id: 'tex_a', name: 'Crate' }),
      row({ id: 'tex_c', name: 'Crate' }),
    ];
    const conflicts = detectLineProducerConflicts(
      dupes,
      {},
      dupes,
      ['tex_a', 'tex_c'],
    );
    expect(conflicts.tex_a.kind).toBe('existing');
    expect(conflicts.tex_c.kind).toBe('existing');
  });
});
