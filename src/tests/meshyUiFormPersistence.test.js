import { describe, expect, it, beforeEach } from 'vitest';
import {
  __testResetMeshyUi,
  getMeshyUiState,
  meshySetFormValue,
  shouldSeedFormFromCatalog,
} from '../editor/meshy/meshyUiStore.js';
import { createDefaultMeshyFormValues } from '../providers/meshy/meshyModels.js';

describe('Meshy UI form persistence', () => {
  beforeEach(() => {
    __testResetMeshyUi();
  });

  it('does not reset remesh settings when switching category', () => {
    meshySetFormValue('model_type', 'standard');
    meshySetFormValue('ai_model', 'meshy-7.1');
    meshySetFormValue('should_remesh', true);
    meshySetFormValue('topology', 'quad');
    meshySetFormValue('target_polycount', 20000);
    meshySetFormValue('decimation_mode', '2');
    meshySetFormValue('save_pre_remeshed_model', true);

    meshySetFormValue('asset_category', 'character');
    const form = getMeshyUiState().formValues;
    expect(form.asset_category).toBe('character');
    expect(form.model_type).toBe('standard');
    expect(form.ai_model).toBe('meshy-7.1');
    expect(form.should_remesh).toBe(true);
    expect(form.topology).toBe('quad');
    expect(form.target_polycount).toBe(20000);
    expect(form.decimation_mode).toBe('2');
    expect(form.save_pre_remeshed_model).toBe(true);
  });

  it('forces triangle + remesh off when selecting a Smart Topology model', () => {
    meshySetFormValue('model_type', 'standard');
    meshySetFormValue('should_remesh', true);
    meshySetFormValue('topology', 'quad');
    meshySetFormValue('ai_model', 'meshy-t2.5');
    const form = getMeshyUiState().formValues;
    expect(form.model_type).toBe('smart-topology');
    expect(form.topology).toBe('triangle');
    expect(form.should_remesh).toBe(false);
  });

  it('only seeds catalog defaults when form is still the baseline', () => {
    const baseline = createDefaultMeshyFormValues();
    const catalog = { defaults: { ...baseline, target_polycount: 9999 } };
    expect(shouldSeedFormFromCatalog(baseline, catalog)).toBe(true);
    expect(shouldSeedFormFromCatalog({
      ...baseline,
      asset_category: 'character',
      target_polycount: 15000,
    }, catalog)).toBe(false);
  });
});
