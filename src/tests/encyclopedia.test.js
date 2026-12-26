import { describe, expect, it } from 'vitest';
import {
  ENCYCLOPEDIA_ENTRIES,
  filterEncyclopediaTerms,
  getEncyclopediaTerm,
  groupEncyclopediaByCategory,
  listBrokenEncyclopediaSeeAlso,
  listEncyclopediaTerms,
} from '../ui/hoverHelp/encyclopedia.js';
import { hasEncyclopediaDiagram, listEncyclopediaDiagramIds } from '../ui/hoverHelp/encyclopediaDiagramRegistry.js';
import { getHelpEntry } from '../ui/hoverHelp/helpContent.js';

describe('encyclopedia', () => {
  it('lists a non-empty curated catalog', () => {
    const terms = listEncyclopediaTerms();
    expect(terms.length).toBeGreaterThanOrEqual(25);
    expect(terms.length).toBe(ENCYCLOPEDIA_ENTRIES.length);
    expect(new Set(terms.map((t) => t.id)).size).toBe(terms.length);
  });

  it('filters by term, category, and body', () => {
    expect(filterEncyclopediaTerms('brush').some((t) => t.id === 'brush')).toBe(true);
    expect(filterEncyclopediaTerms('Lighting').every((t) => (
      t.category === 'Lighting'
      || t.body.toLowerCase().includes('lighting')
      || t.term.toLowerCase().includes('lighting')
      || t.id.includes('light')
    ))).toBe(true);
    expect(filterEncyclopediaTerms('100 editor units').some((t) => t.id === 'editor-units')).toBe(true);
    expect(filterEncyclopediaTerms('zzznomatch')).toEqual([]);
  });

  it('resolves every seeAlso id', () => {
    expect(listBrokenEncyclopediaSeeAlso()).toEqual([]);
    const prefab = getEncyclopediaTerm('prefab');
    expect(prefab?.seeAlso?.length).toBeGreaterThan(0);
    for (const id of prefab.seeAlso) {
      expect(getEncyclopediaTerm(id)?.id).toBe(id);
    }
  });

  it('groups by category with sorted terms', () => {
    const groups = groupEncyclopediaByCategory(listEncyclopediaTerms());
    expect(groups.length).toBeGreaterThan(1);
    for (const group of groups) {
      const names = group.terms.map((t) => t.term);
      expect([...names].sort((a, b) => a.localeCompare(b))).toEqual(names);
    }
  });

  it('has Help menu hover content', () => {
    const entry = getHelpEntry('help.encyclopedia');
    expect(entry?.title).toBe('Encyclopedia');
    expect(entry?.body).toMatch(/Help → Encyclopedia/);
  });

  it('includes Lensflare glossary terms', () => {
    expect(getEncyclopediaTerm('lensflare-asset')?.category).toBe('Assets');
    expect(getEncyclopediaTerm('particle-system')?.category).toBe('Assets');
    expect(getEncyclopediaTerm('lensflare-spread')?.category).toBe('Lighting');
    expect(getEncyclopediaTerm('flare-viewport')?.category).toBe('Editor shell');
    expect(getEncyclopediaTerm('game-view')?.category).toBe('Editor shell');
    expect(getEncyclopediaTerm('game-view')?.body).toMatch(/selection stays/i);
    expect(getEncyclopediaTerm('lensflare-asset')?.body).toMatch(/wall/i);
    expect(filterEncyclopediaTerms('lensflare').some((t) => t.id === 'lensflare-asset')).toBe(true);
    expect(filterEncyclopediaTerms('particle').some((t) => t.id === 'particle-system')).toBe(true);
    expect(filterEncyclopediaTerms('spread').some((t) => t.id === 'lensflare-spread')).toBe(true);
    expect(filterEncyclopediaTerms('flare').some((t) => t.id === 'flare-viewport')).toBe(true);
    expect(filterEncyclopediaTerms('game view').some((t) => t.id === 'game-view')).toBe(true);
  });

  it('includes Whiteboard glossary terms', () => {
    expect(getEncyclopediaTerm('whiteboard')?.category).toBe('Workspaces');
    expect(getEncyclopediaTerm('whiteboard-ai-node')?.category).toBe('Workspaces');
    expect(getEncyclopediaTerm('whiteboard')?.body).toMatch(/Object List|Save meshes|Canvases/i);
    expect(getEncyclopediaTerm('whiteboard-ai-node')?.body).toMatch(/mesh|Sheet|Wizard/i);
    expect(filterEncyclopediaTerms('whiteboard').some((t) => t.id === 'whiteboard')).toBe(true);
    expect(getEncyclopediaTerm('project-art')?.seeAlso).toContain('whiteboard');
    expect(getEncyclopediaTerm('openart')?.seeAlso).toContain('whiteboard');
  });

  it('includes Characters / Animation glossary terms', () => {
    const workspaceIds = [
      'characters-workspace',
      'animation-workspace',
      'animation-editor',
      'preview-ik',
      'show-weights',
      'measuring-rig',
      'skeleton-spec',
      'material-maps-strip',
    ];
    for (const id of workspaceIds) {
      const entry = getEncyclopediaTerm(id);
      expect(entry?.category).toBe('Workspaces');
      expect(entry?.body.length).toBeGreaterThan(40);
    }
    expect(filterEncyclopediaTerms('show weights').some((t) => t.id === 'show-weights')).toBe(true);
    expect(filterEncyclopediaTerms('mixamo').some((t) => t.id === 'skeleton-spec')).toBe(true);
    expect(filterEncyclopediaTerms('animation editor').some((t) => t.id === 'animation-editor')).toBe(true);
    expect(filterEncyclopediaTerms('preview ik').some((t) => t.id === 'preview-ik')).toBe(true);
    expect(getEncyclopediaTerm('animation-workspace')?.body).toMatch(/Duplicate/);
    expect(getEncyclopediaTerm('characters-workspace')?.term).toBe('Avatars');
    expect(getEncyclopediaTerm('characters-workspace')?.body).toMatch(/floating window/);
    expect(getEncyclopediaTerm('animation-workspace')?.term).toBe('Motion Shop');
    expect(getEncyclopediaTerm('animation-workspace')?.body).toMatch(/floating window/);
    expect(getEncyclopediaTerm('video-editor')?.term).toMatch(/Movie Works/);
    expect(getEncyclopediaTerm('video-editor')?.body).toMatch(/Open in Movie Works/);
    expect(getEncyclopediaTerm('preview-ik')?.body).toMatch(/horizontal|strength|Plant feet/i);
    expect(getEncyclopediaTerm('show-weights')?.body).toMatch(/Wireframe/);
    expect(getEncyclopediaTerm('skeleton-spec')?.body).toMatch(/Mixamo/);
    expect(getEncyclopediaTerm('material-maps-strip')?.body).toMatch(/Collapsed/i);
  });

  it('includes Metrics category for scale, heights, and texture tiling', () => {
    const metricsIds = [
      'metrics',
      'building-set',
      'wall-module',
      'floor-ceiling',
      'openings-metrics',
      'character-scale',
      'eye-height',
      'texture-tile',
      'texel-density',
      'texture-sizes',
    ];
    for (const id of metricsIds) {
      const entry = getEncyclopediaTerm(id);
      expect(entry?.category).toBe('Metrics');
      expect(entry?.body.length).toBeGreaterThan(40);
    }
    expect(filterEncyclopediaTerms('texture tile').some((t) => t.id === 'texture-tile')).toBe(true);
    expect(filterEncyclopediaTerms('texel').some((t) => t.id === 'texel-density')).toBe(true);
    expect(filterEncyclopediaTerms('2048').some((t) => t.id === 'texel-density')).toBe(true);
    expect(filterEncyclopediaTerms('recommended').some((t) => t.id === 'texture-sizes')).toBe(true);
    expect(filterEncyclopediaTerms('metrics').some((t) => t.id === 'metrics')).toBe(true);
    expect(filterEncyclopediaTerms('building set').some((t) => t.id === 'building-set')).toBe(true);
    expect(filterEncyclopediaTerms('floor').some((t) => t.id === 'floor-ceiling')).toBe(true);
    expect(filterEncyclopediaTerms('door').some((t) => t.id === 'openings-metrics')).toBe(true);
    expect(filterEncyclopediaTerms('character').some((t) => t.id === 'character-scale')).toBe(true);
    const groups = groupEncyclopediaByCategory(listEncyclopediaTerms());
    expect(groups.some((g) => g.category === 'Metrics' && g.terms.length >= 10)).toBe(true);
    expect(getEncyclopediaTerm('texel-density')?.body).toMatch(/2048/);
    expect(getEncyclopediaTerm('texture-sizes')?.body).toMatch(/2048×2048/);
    expect(getEncyclopediaTerm('texture-sizes')?.body).toMatch(/1024×1024/);
    expect(getEncyclopediaTerm('texture-sizes')?.body).toMatch(/4096×4096/);
    expect(getEncyclopediaTerm('building-set')?.body).toMatch(/300 eu/);
    expect(getEncyclopediaTerm('character-scale')?.body).toMatch(/1\.60/);
    expect(getEncyclopediaTerm('character-scale')?.body).toMatch(/eye/i);
    expect(getEncyclopediaTerm('openings-metrics')?.body).toMatch(/100×220/);
  });

  it('resolves Metrics diagram ids to registered schematics', () => {
    expect(listEncyclopediaDiagramIds().sort()).toEqual(['building-set', 'texture-tile', 'texel-density'].sort());
    expect(getEncyclopediaTerm('building-set')?.diagram).toBe('building-set');
    expect(getEncyclopediaTerm('building-set')?.diagrams).toEqual(['building-set', 'texture-tile', 'texel-density']);
    expect(getEncyclopediaTerm('texture-tile')?.diagram).toBe('texture-tile');
    expect(getEncyclopediaTerm('texel-density')?.diagram).toBe('texel-density');
    for (const entry of ENCYCLOPEDIA_ENTRIES) {
      const ids = entry.diagrams?.length ? entry.diagrams : (entry.diagram ? [entry.diagram] : []);
      for (const id of ids) expect(hasEncyclopediaDiagram(id)).toBe(true);
    }
  });
});
