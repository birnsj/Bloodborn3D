/**
 * Native OS open/save dialogs for levels and path → level-name mapping.
 */
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  pickOpenFileDialog,
  pickSaveFileDialog,
} from '../../vite-plugins/pickNativeFile.js';
import {
  __testSetLevelsDir,
  levelNameFromAbsolutePath,
  setLevelsAssetsRoot,
} from '../../vite-plugins/levelFileApi.js';

describe('native file dialogs', () => {
  it('pickOpenFileDialog returns the path from the Windows runner', async () => {
    const chosen = await pickOpenFileDialog({
      platform: 'win32',
      run: async () => ({ code: 0, stdout: 'D:\\game\\level.json\n', stderr: '' }),
    });
    expect(chosen).toBe('D:\\game\\level.json');
    const cancelled = await pickOpenFileDialog({
      platform: 'win32',
      run: async () => ({ code: 0, stdout: '', stderr: '' }),
    });
    expect(cancelled).toBe(null);
  });

  it('pickSaveFileDialog returns the path from the Windows runner', async () => {
    const chosen = await pickSaveFileDialog({
      platform: 'win32',
      fileName: 'room.json',
      run: async (_cmd, args) => {
        expect(args.join(' ')).toContain('SaveFileDialog');
        expect(args.join(' ')).toContain('room.json');
        return { code: 0, stdout: 'D:\\out\\room.json', stderr: '' };
      },
    });
    expect(chosen).toBe('D:\\out\\room.json');
  });

  it('levelNameFromAbsolutePath maps assets Levels paths to short names', () => {
    const assets = path.resolve('D:/BloodBound3D/public/assets');
    setLevelsAssetsRoot(assets);
    __testSetLevelsDir(null);
    const projectLevel = path.join(assets, 'Project Content', 'Levels', 'hall.json');
    expect(levelNameFromAbsolutePath(projectLevel)).toBe('hall.json');
    const tutorial = path.join(assets, 'Engine Content', 'Levels', 'tutorials', 'empty.json');
    expect(levelNameFromAbsolutePath(tutorial)).toBe('tutorials/empty.json');
    expect(levelNameFromAbsolutePath(path.join(assets, 'Textures', 'x.json'))).toBe(null);
  });
});
