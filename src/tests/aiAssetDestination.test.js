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
    expect(aiAssetsQuickFolder('Project Content/Meshes')).toBe(`Project Content/Meshes/${AI_ASSETS_SEGMENT}`);
    expect(foldersUnder(['Project Content/Meshes/Props'], 'Project Content/Meshes')).toEqual([
      'Project Content/Meshes',
      `Project Content/Meshes/${AI_ASSETS_SEGMENT}`,
      'Project Content/Meshes/Props',
    ]);
  });

  it('groups a mesh and its textures under the same package name', () => {
    const dest = packageDestinations({
      kindRoot: 'Project Content/Meshes',
      chosenFolder: 'Project Content/Meshes/AI Assets',
      packageName: 'Crate/Hero',
      hasCompanions: true,
    });
    expect(dest.packageName).toBe('Crate Hero');
    expect(dest.primaryFolder).toBe('Project Content/Meshes/AI Assets/Crate Hero');
    expect(dest.textureFolder).toBe('Project Content/Textures/AI Assets/Crate Hero');
    expect(dest.materialFolder).toBe('Project Content/Materials/AI Assets/Crate Hero');
    expect(dest.usedAiAssetsFolder).toBe(true);
  });

  it('leaves a single texture in the folder the user picked', () => {
    const dest = packageDestinations({
      kindRoot: 'Project Content/Textures',
      chosenFolder: 'Project Content/Textures/Walls',
      packageName: 'Stone',
      hasCompanions: false,
    });
    expect(dest.primaryFolder).toBe('Project Content/Textures/Walls');
    expect(sanitizePackageName('  ')).toBe('Asset');
  });
});
