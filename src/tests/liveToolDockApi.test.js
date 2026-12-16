import { describe, expect, it } from 'vitest';
import {
  clearLiveToolDockApiIf,
  getLiveToolDockApi,
  setLiveToolDockApi,
} from '../editor/layout/liveToolDockApi.js';

describe('liveToolDockApi', () => {
  it('stores and clears only the owning api', () => {
    const a = { id: 'a' };
    const b = { id: 'b' };
    setLiveToolDockApi(a);
    expect(getLiveToolDockApi()).toBe(a);
    clearLiveToolDockApiIf(b);
    expect(getLiveToolDockApi()).toBe(a);
    clearLiveToolDockApiIf(a);
    expect(getLiveToolDockApi()).toBeNull();
    setLiveToolDockApi(null);
    expect(getLiveToolDockApi()).toBeNull();
  });
});
