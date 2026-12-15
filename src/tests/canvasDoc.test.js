import { describe, expect, it } from 'vitest';
import {
  CANVAS_SCHEMA_VERSION,
  addConnector,
  createCanvas,
  createConnector,
  createImageItem,
  createStickyItem,
  descendantIds,
  fitImageCardSize,
  hiddenItemIds,
  normalizeCanvas,
  removeItems,
  setCanvasBackground,
  setItemCollapsed,
  upsertItem,
} from '../core/canvasDoc.js';
import { CanvasDocument } from '../editor/canvas/CanvasDocument.js';

describe('canvasDoc', () => {
  it('creates and round-trips a board with items and connectors', () => {
    const a = createStickyItem({ id: 'n1', x: 10, y: 20, text: 'Root' });
    const b = createStickyItem({ id: 'n2', x: 200, y: 20, text: 'Child' });
    const img = createImageItem({ id: 'i1', artItemId: 'art_1', artPath: 'Concepts/a.png' });
    let doc = createCanvas({ name: 'Mood', items: [a, b, img] });
    doc = addConnector(doc, createConnector({ id: 'e1', from: 'n1', to: 'n2' }));
    const normalized = normalizeCanvas(doc);
    expect(normalized.schemaVersion).toBe(CANVAS_SCHEMA_VERSION);
    expect(normalized.name).toBe('Mood');
    expect(normalized.items).toHaveLength(3);
    expect(normalized.connectors).toHaveLength(1);
    expect(normalized.connectors[0]).toMatchObject({ from: 'n1', to: 'n2' });
  });

  it('rejects bad schema and drops connectors to missing items', () => {
    expect(() => normalizeCanvas({ schemaVersion: 99, name: 'x', items: [], connectors: [] }))
      .toThrow(/schemaVersion/);
    const sticky = createStickyItem({ id: 'only' });
    const raw = {
      schemaVersion: 1,
      name: 'x',
      items: [sticky],
      connectors: [{ id: 'e', from: 'only', to: 'gone' }, { id: 'e2', from: 'only', to: 'only' }],
    };
    const doc = normalizeCanvas(raw);
    expect(doc.connectors).toHaveLength(0);
  });

  it('collapses mindmap branches', () => {
    let doc = createCanvas({
      items: [
        createStickyItem({ id: 'root' }),
        createStickyItem({ id: 'a' }),
        createStickyItem({ id: 'b' }),
      ],
    });
    doc = addConnector(doc, createConnector({ from: 'root', to: 'a' }));
    doc = addConnector(doc, createConnector({ from: 'a', to: 'b' }));
    expect(descendantIds(doc, 'root')).toEqual(['a', 'b']);
    doc = setItemCollapsed(doc, 'root', true);
    expect([...hiddenItemIds(doc)].sort()).toEqual(['a', 'b']);
    doc = setItemCollapsed(doc, 'root', false);
    expect(hiddenItemIds(doc).size).toBe(0);
  });

  it('fits image cards to natural aspect ratio', () => {
    expect(fitImageCardSize(1920, 1080)).toEqual({ w: 280, h: 158 });
    expect(fitImageCardSize(1080, 1920)).toEqual({ w: 158, h: 280 });
    expect(fitImageCardSize(100, 100)).toEqual({ w: 100, h: 100 });
  });

  it('stores a named board background', () => {
    let doc = createCanvas({ name: 'Mood' });
    expect(doc.background).toBe('default');
    doc = setCanvasBackground(doc, 'navy');
    expect(normalizeCanvas(doc).background).toBe('navy');
    expect(setCanvasBackground(doc, 'nope').background).toBe('default');
  });

  it('removeItems also clears connectors and collapse state', () => {
    let doc = createCanvas({
      items: [createStickyItem({ id: 'a' }), createStickyItem({ id: 'b' })],
      collapsedIds: ['a'],
    });
    doc = addConnector(doc, createConnector({ from: 'a', to: 'b' }));
    doc = removeItems(doc, ['a']);
    expect(doc.items.map((i) => i.id)).toEqual(['b']);
    expect(doc.connectors).toHaveLength(0);
    expect(doc.collapsedIds).toEqual([]);
  });
});

describe('CanvasDocument history', () => {
  it('undoes an upsert', () => {
    const doc = new CanvasDocument(createCanvas({ name: 'Board' }));
    const sticky = createStickyItem({ id: 's1', text: 'Hi' });
    doc.apply('Add', (c) => upsertItem(c, sticky));
    expect(doc.canvas.items).toHaveLength(1);
    expect(doc.dirty).toBe(true);
    doc.undo();
    expect(doc.canvas.items).toHaveLength(0);
    doc.redo();
    expect(doc.canvas.items[0].text).toBe('Hi');
    doc.markSaved();
    expect(doc.dirty).toBe(false);
  });
});
