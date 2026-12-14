import { describe, expect, it } from 'vitest';
import {
  ASSET_KIND_ICON_COLORS,
  CREATION_CATEGORY_ICON_COLORS,
  WORKSPACE_ICON_COLORS,
  defaultIconColorForFolderPath,
  iconColorForAssetKind,
} from '../assets/assetKindColors.js';
import { getFolderIconColor } from '../assets/contentFolders.js';

describe('assetKindColors', () => {
  it('exposes stable tints for mesh / particle / level thumbs', () => {
    expect(ASSET_KIND_ICON_COLORS.mesh).toBe('#8eb6e0');
    expect(ASSET_KIND_ICON_COLORS.particle).toBe('#ffb060');
    expect(ASSET_KIND_ICON_COLORS.level).toBe('#5cb8ff');
    expect(iconColorForAssetKind('MESH')).toBe('#8eb6e0');
  });

  it('maps creation categories and workspace tabs to those tints', () => {
    expect(CREATION_CATEGORY_ICON_COLORS.geometry).toBe(ASSET_KIND_ICON_COLORS.mesh);
    expect(CREATION_CATEGORY_ICON_COLORS.lights).toBe(ASSET_KIND_ICON_COLORS.light);
    expect(WORKSPACE_ICON_COLORS.materials).toBe(ASSET_KIND_ICON_COLORS.material);
    expect(WORKSPACE_ICON_COLORS.particles).toBe(ASSET_KIND_ICON_COLORS.particle);
    expect(WORKSPACE_ICON_COLORS.textures).toBe(ASSET_KIND_ICON_COLORS.texture);
  });

  it('infers folder defaults from kind-root segments', () => {
    expect(defaultIconColorForFolderPath('Project Content/Materials')).toBe('#d4a574');
    expect(defaultIconColorForFolderPath('Engine Content/Textures/Particles')).toBe('#d4788a');
    expect(defaultIconColorForFolderPath('Project Content/Levels')).toBe('#5cb8ff');
    expect(defaultIconColorForFolderPath('Project Content')).toBeNull();
  });

  it('lets custom folderMeta override the kind default', () => {
    expect(getFolderIconColor('Project Content/Materials', {})).toBe('#d4a574');
    expect(getFolderIconColor('Project Content/Materials', {
      'Project Content/Materials': { iconColor: '#FF00AA' },
    })).toBe('#ff00aa');
  });
});
