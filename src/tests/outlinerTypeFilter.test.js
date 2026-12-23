import { describe, expect, it } from 'vitest';
import {
  OUTLINER_TYPE_FILTER_IDS,
  actorMatchesTypeFilter,
  allOutlinerTypesEnabled,
  outlinerActorTypeId,
} from '../editor/outlinerTypeFilter.js';

describe('outliner type filter', () => {
  it('lists the actor object types used in a level', () => {
    expect(OUTLINER_TYPE_FILTER_IDS).toContain('Brush');
    expect(OUTLINER_TYPE_FILTER_IDS).toContain('Cell');
    expect(OUTLINER_TYPE_FILTER_IDS).toContain('Prefab');
    expect(OUTLINER_TYPE_FILTER_IDS).toContain('NpcCharacter');
  });

  it('reads prefab instances first, then the first component, and labels cells as folders', () => {
    expect(outlinerActorTypeId({
      prefab: { prefabId: 'prefab_crate' },
      components: [{ type: 'Brush' }],
    })).toBe('Prefab');
    expect(outlinerActorTypeId({ components: [{ type: 'Cell' }] })).toBe('Cell');
    expect(outlinerActorTypeId({ components: [{ type: 'Light' }] })).toBe('Light');
  });

  it('hides unchecked types and keeps every actor when all types are on', () => {
    const brush = { components: [{ type: 'Brush' }] };
    const light = { components: [{ type: 'Light' }] };
    const all = new Set(OUTLINER_TYPE_FILTER_IDS);
    expect(allOutlinerTypesEnabled(all)).toBe(true);
    expect(actorMatchesTypeFilter(brush, all)).toBe(true);
    expect(actorMatchesTypeFilter(brush, new Set(['Light']))).toBe(false);
    expect(actorMatchesTypeFilter(light, new Set(['Light']))).toBe(true);
  });
});
