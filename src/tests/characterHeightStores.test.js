import { describe, expect, it, beforeEach } from 'vitest';
import {
  __testResetMeshyUi,
  effectiveRigHeightMeters,
  getMeshyUiState,
  meshySetCharacterAge,
  meshySetRigHeight,
} from '../editor/meshy/meshyUiStore.js';
import {
  getTripoUiState,
  tripoSetCharacterAge,
  tripoSetCharacterHeightMeters,
} from '../editor/tripo/tripoUiStore.js';
import { getCharacterStatureMeters } from '../core/characterHeightPresets.js';

describe('Character Height (Meshy / Tripo stores)', () => {
  beforeEach(() => {
    __testResetMeshyUi();
  });

  it('Meshy: typed Height is flagged and wins; changing Age clears it', () => {
    meshySetCharacterAge('child');
    expect(getMeshyUiState().rigHeightUserSet).toBe(false);
    expect(effectiveRigHeightMeters()).toBeCloseTo(getCharacterStatureMeters('child'), 3);

    meshySetRigHeight(1.9);
    expect(getMeshyUiState().rigHeightUserSet).toBe(true);
    expect(effectiveRigHeightMeters()).toBe(1.9);

    meshySetCharacterAge('adult');
    expect(getMeshyUiState().rigHeightUserSet).toBe(false);
    expect(effectiveRigHeightMeters()).toBeCloseTo(getCharacterStatureMeters('adult'), 3);
  });

  it('Tripo: typed Height is flagged; changing Age clears it', () => {
    tripoSetCharacterAge('teenager');
    expect(getTripoUiState().characterHeightUserSet).toBe(false);
    tripoSetCharacterHeightMeters(1.4);
    expect(getTripoUiState().characterHeightUserSet).toBe(true);
    expect(getTripoUiState().characterHeightMeters).toBe(1.4);
    tripoSetCharacterAge('child');
    expect(getTripoUiState().characterHeightUserSet).toBe(false);
  });
});
