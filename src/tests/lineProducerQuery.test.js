import { describe, expect, it } from 'vitest';
import {
  filterLineProducerRows,
  proposalFor,
  reviewTabCounts,
  rowHasProposal,
  rowStatus,
  sortLineProducerRows,
} from '../editor/lineProducer/lineProducerQuery.js';
import { createProposalStore } from '../editor/lineProducer/proposalStore.js';
import { createLineProducerSession } from '../editor/lineProducer/lineProducerSession.js';
import { scanLineProducerRegistry } from '../assets/lineProducerScan.js';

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
    needsReview: Boolean(partial.needsReview),
  };
}

describe('Line Producer query and proposals', () => {
  const rows = [
    row({ id: 'tex_b', name: 'Barrel', folder: 'Project Content/Props' }),
    row({ id: 'tex_a', name: 'Alcove' }),
    row({ id: 'mesh_c', name: 'Crate', kind: 'mesh', kindLabel: 'Mesh', folder: 'Project Content/Meshes' }),
    row({ id: 'tex_d', name: '', needsReview: true }),
  ];

  it('searches, filters by type, and sorts by column', () => {
    const searched = filterLineProducerRows(rows, { query: 'barrel' });
    expect(searched.map((item) => item.id)).toEqual(['tex_b']);
    const meshes = filterLineProducerRows(rows, { kind: 'mesh' });
    expect(meshes.map((item) => item.id)).toEqual(['mesh_c']);
    const engineRows = [
      ...rows.map((item) => ({ ...item, contentRoot: 'Project Content' })),
      {
        ...row({
          id: 'tex_engine',
          name: 'Engine Wall',
          folder: 'Engine Content/Textures',
          path: 'Engine Content/Textures/tex_engine.png',
        }),
        contentRoot: 'Engine Content',
      },
    ];
    expect(filterLineProducerRows(engineRows, { root: 'Engine Content' }).map((item) => item.id))
      .toEqual(['tex_engine']);
    const sorted = sortLineProducerRows(rows, { key: 'name', direction: 'asc' });
    expect(sorted.map((item) => item.id)).toEqual(['tex_d', 'tex_a', 'tex_b', 'mesh_c']);
    const desc = sortLineProducerRows(rows, { key: 'folder', direction: 'desc' });
    expect(desc[0].folder >= desc[desc.length - 1].folder).toBe(true);
  });

  it('starts proposals from current names and folders, then edits and resets in memory', () => {
    const store = createProposalStore();
    store.seedFromRows(rows);
    expect(store.getSnapshot().tex_a).toMatchObject({
      proposedName: 'Alcove',
      proposedFolder: 'Project Content/Textures',
      rootLocked: false,
      manual: false,
    });
    const engineRow = {
      ...row({
        id: 'tex_engine',
        name: 'Engine Wall',
        folder: 'Engine Content/Textures',
        path: 'Engine Content/Textures/tex_engine.png',
      }),
      contentRoot: 'Engine Content',
    };
    store.seedFromRows([...rows, engineRow]);
    expect(store.getSnapshot().tex_engine.rootLocked).toBe(true);
    expect(proposalFor(engineRow, store.getSnapshot()).rootLocked).toBe(true);
    expect(proposalFor(rows[1], store.getSnapshot()).rootLocked).toBe(false);
    store.setProposal('tex_a', { proposedName: 'Alcove Wall', proposedFolder: 'Project Content/Textures' });
    expect(rowHasProposal(rows[1], store.getSnapshot())).toBe(true);
    expect(rowStatus(rows[1], store.getSnapshot())).toBe('proposed');
    expect(filterLineProducerRows(rows, { tab: 'proposed', proposals: store.getSnapshot() }).map((item) => item.id))
      .toEqual(['tex_a']);
    store.reset(rows);
    expect(rowHasProposal(rows[1], store.getSnapshot())).toBe(false);
    expect(reviewTabCounts(rows, store.getSnapshot())).toEqual({
      all: 4,
      unchanged: 3,
      proposed: 0,
      review: 1,
      conflicts: 0,
    });
  });

  it('does not invent review findings beyond missing existing fields', () => {
    expect(filterLineProducerRows(rows, { tab: 'review' }).map((item) => item.id)).toEqual(['tex_d']);
    expect(rowStatus(rows[0], {})).toBe('unchanged');
  });

  it('lists conflict rows without treating a clean proposal as a conflict', () => {
    const store = createProposalStore();
    store.seedFromRows(rows);
    store.setProposal('tex_a', { proposedName: 'Barrel', proposedFolder: 'Project Content/Props' });
    const conflicts = {
      tex_a: { issues: ['Another asset in this folder uses the same display name.'] },
      tex_b: { issues: ['Another asset in this folder uses the same display name.'] },
    };
    expect(filterLineProducerRows(rows, { tab: 'conflicts', proposals: store.getSnapshot(), conflicts })
      .map((item) => item.id).sort()).toEqual(['tex_a', 'tex_b']);
    expect(rowStatus(rows[1], store.getSnapshot(), conflicts)).toBe('conflict');
  });

  it('drops scan results from a previous project and ignores a stale token', () => {
    const session = createLineProducerSession();
    session.setProject('alpha', 'Alpha');
    const first = session.beginScan();
    session.applyScan({
      token: first.token,
      projectId: 'alpha',
      registry: {
        assets: [{
          id: 'tex_a',
          kind: 'texture',
          name: 'Alcove',
          folder: 'Project Content/Textures',
          path: 'Project Content/Textures/tex_a.png',
        }],
      },
    });
    expect(session.getSnapshot().rows.map((item) => item.id)).toEqual(['tex_a']);
    expect(session.getSnapshot().scanning).toBe(false);
    const stale = session.beginScan();
    expect(session.getSnapshot().scanning).toBe(true);
    session.setProject('beta', 'Beta');
    expect(session.getSnapshot().rows).toEqual([]);
    expect(session.getSnapshot().projectName).toBe('Beta');
    expect(session.applyScan({
      token: stale.token,
      projectId: 'alpha',
      registry: {
        assets: [{
          id: 'tex_old',
          kind: 'texture',
          name: 'Old',
          folder: 'Project Content/Textures',
          path: 'Project Content/Textures/tex_old.png',
        }],
      },
    })).toBe(false);
    expect(session.getSnapshot().rows).toEqual([]);
  });

  it('keeps scanned snapshots independent of later registry edits', () => {
    const registry = {
      assets: [{
        id: 'tex_a',
        kind: 'texture',
        name: 'Alcove',
        folder: 'Project Content/Textures',
        path: 'Project Content/Textures/tex_a.png',
        tags: ['stone'],
        meta: { bytes: 12 },
      }],
    };
    const scanned = scanLineProducerRegistry(registry);
    registry.assets[0].name = 'Mutated';
    registry.assets[0].tags.push('changed');
    registry.assets[0].meta.bytes = 99;
    expect(scanned.rows[0].name).toBe('Alcove');
    expect(scanned.rows[0].tags).toEqual(['stone']);
    expect(scanned.rows[0].asset.meta.bytes).toBe(12);
  });
});
