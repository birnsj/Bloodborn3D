import { describe, expect, it, vi } from 'vitest';
import { promptCreateFolder } from '../editor/promptCreateFolder.js';

describe('promptCreateFolder', () => {
  it('trims the name and creates the folder', async () => {
    const prompt = vi.fn(async () => '  Lighting Rig  ');
    const createCell = vi.fn(() => ({ id: 'f1' }));
    const pos = { x: 1, y: 2, z: 3 };
    const result = await promptCreateFolder(prompt, createCell, pos);
    expect(prompt).toHaveBeenCalledWith('Folder name', {
      title: 'New Folder',
      initialValue: 'Folder',
    });
    expect(createCell).toHaveBeenCalledWith('Lighting Rig', pos);
    expect(result).toEqual({ id: 'f1' });
  });

  it('creates nothing when cancelled or blank', async () => {
    for (const answer of [null, '   ']) {
      const createCell = vi.fn();
      const result = await promptCreateFolder(vi.fn(async () => answer), createCell);
      expect(createCell).not.toHaveBeenCalled();
      expect(result).toBeNull();
    }
  });
});
