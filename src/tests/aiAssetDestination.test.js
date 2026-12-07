import { describe, expect, it } from 'vitest';
import {
  AI_ASSETS_SEGMENT,
  aiAssetsQuickFolder,
  foldersUnder,
  packageDestinations,
  sanitizePackageName,
} from '../editor/aiAssets/aiAssetDestination.js';

describe('AI asset destination', () => {
  it('keeps a reserved AI Assets folder under the kind root', () => {
    expect(aiAssetsQuickFolder('Meshes')).toBe(`Meshes/${AI_ASSETS_SEGMENT}`);
    expect(foldersUnder(['Meshes/Props'], 'Meshes')).toEqual([
      'Meshes',
      `Meshes/${AI_ASSETS_SEGMENT}`,
      'Meshes/Props',
    ]);
  });

  it('groups a mesh and its textures under the same package name', () => {
    const dest = packageDestinations({
      kindRoot: 'Meshes',
      chosenFolder: 'Meshes/AI Assets',
      packageName: 'Crate/Hero',
      hasCompanions: true,
    });
    expect(dest.packageName).toBe('Crate Hero');
    expect(dest.primaryFolder).toBe('Meshes/AI Assets/Crate Hero');
    expect(dest.textureFolder).toBe('Textures/AI Assets/Crate Hero');
    expect(dest.materialFolder).toBe('Materials/AI Assets/Crate Hero');
    expect(dest.usedAiAssetsFolder).toBe(true);
  });

  it('leaves a single texture in the folder the user picked', () => {
    const dest = packageDestinations({
      kindRoot: 'Textures',
      chosenFolder: 'Textures/Walls',
      packageName: 'Stone',
      hasCompanions: false,
    });
    expect(dest.primaryFolder).toBe('Textures/Walls');
    expect(sanitizePackageName('  ')).toBe('Asset');
  });
});
