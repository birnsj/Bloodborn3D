import { describe, expect, it } from 'vitest';
import {
  ENCYCLOPEDIA_ENTRIES,
  filterEncyclopediaTerms,
  getEncyclopediaTerm,
  groupEncyclopediaByCategory,
  listBrokenEncyclopediaSeeAlso,
  listEncyclopediaTerms,
} from '../ui/hoverHelp/encyclopedia.js';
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
    expect(getEncyclopediaTerm('lensflare-spread')?.category).toBe('Lighting');
    expect(getEncyclopediaTerm('flare-viewport')?.category).toBe('Editor shell');
    expect(filterEncyclopediaTerms('lensflare').some((t) => t.id === 'lensflare-asset')).toBe(true);
    expect(filterEncyclopediaTerms('spread').some((t) => t.id === 'lensflare-spread')).toBe(true);
    expect(filterEncyclopediaTerms('flare').some((t) => t.id === 'flare-viewport')).toBe(true);
  });

  it('includes Metrics category for scale, heights, and texture tiling', () => {
    const metricsIds = [
      'metrics', 'wall-module', 'eye-height', 'texture-tile', 'texel-density', 'texture-sizes',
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
    const groups = groupEncyclopediaByCategory(listEncyclopediaTerms());
    expect(groups.some((g) => g.category === 'Metrics' && g.terms.length >= 6)).toBe(true);
    expect(getEncyclopediaTerm('texel-density')?.body).toMatch(/2048/);
    expect(getEncyclopediaTerm('texture-sizes')?.body).toMatch(/2048×2048/);
    expect(getEncyclopediaTerm('texture-sizes')?.body).toMatch(/1024×1024/);
    expect(getEncyclopediaTerm('texture-sizes')?.body).toMatch(/4096×4096/);
  });
});
