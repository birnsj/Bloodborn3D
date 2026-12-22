/**
 * Native OS open/save dialogs for levels and path → level-name mapping.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  pickOpenFileDialog,
  pickSaveFileDialog,
} from '../../vite-plugins/pickNativeFile.js';
import { pickFolderDialog } from '../../vite-plugins/pickFolder.js';
import { runCommand } from '../../vite-plugins/nativeDialogRunner.js';
import {
  __testSetLevelsDir,
  levelNameFromAbsolutePath,
  levelPickMismatch,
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

  it('Windows dialogs get a shown top-most owner so they open in front of the browser', async () => {
    const seen = [];
    const run = async (_cmd, args) => {
      seen.push(args.join(' '));
      return { code: 0, stdout: '', stderr: '' };
    };
    await pickOpenFileDialog({ platform: 'win32', run });
    await pickSaveFileDialog({ platform: 'win32', run });
    await pickFolderDialog({ platform: 'win32', run });
    expect(seen).toHaveLength(3);
    for (const script of seen) {
      expect(script).toContain('TopMost = $true');
      expect(script).toContain('$owner.Show()');
      expect(script).toContain('[void]$owner.Activate()');
      expect(script).toContain('$owner.Close()');
    }
    expect(seen[0]).toContain('ShowDialog($owner)');
    expect(seen[0]).toContain('OpenFileDialog');
    expect(seen[1]).toContain('ShowDialog($owner)');
    expect(seen[1]).toContain('SaveFileDialog');
    expect(seen[2]).toContain('IFileOpenDialog');
    expect(seen[2]).toContain('FOS_PICKFOLDERS');
    expect(seen[2]).toContain('PickFolder');
    expect(seen[2]).toContain('GetForegroundHwnd');
    expect(seen[2]).toContain('SetForegroundWindow');
    expect(seen[2]).toContain('HWND_TOPMOST');
    expect(seen[2]).toContain('keybd_event');
    expect(seen[2]).toContain('LockSetForegroundWindow');
    expect(seen[2]).toContain('SetApartmentState');
    expect(seen[2]).not.toContain('FolderBrowserDialog');
  });

  it('shares one in-flight folder pick so a second request does not start another dialog', async () => {
    let started = 0;
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    const run = async () => {
      started += 1;
      await gate;
      return { code: 0, stdout: 'D:\\picked\n', stderr: '' };
    };
    const first = pickFolderDialog({ platform: 'win32', run });
    const second = pickFolderDialog({ platform: 'win32', run });
    release();
    expect(await first).toBe('D:\\picked');
    expect(await second).toBe('D:\\picked');
    expect(started).toBe(1);
  });

  it('kills a dialog process nobody answers and reports it as cancelled', async () => {
    const started = Date.now();
    const result = await runCommand(
      process.execPath,
      ['-e', 'setTimeout(() => {}, 60000)'],
      { timeoutMs: 150 },
    );
    expect(result.timedOut).toBe(true);
    expect(result.code).toBe(1);
    expect(Date.now() - started).toBeLessThan(5000);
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

  describe('Explorer choice must resolve to the same file the editor will load / save', () => {
    let tmp = null;

    afterEach(async () => {
      __testSetLevelsDir(null);
      if (tmp) await fs.rm(tmp, { recursive: true, force: true });
      tmp = null;
    });

    async function makeAssets() {
      tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-level-pick-'));
      const project = path.join(tmp, 'Project Content', 'Levels');
      const engine = path.join(tmp, 'Engine Content', 'Levels');
      await fs.mkdir(project, { recursive: true });
      await fs.mkdir(engine, { recursive: true });
      setLevelsAssetsRoot(tmp);
      return { project, engine };
    }

    it('accepts a new file in the folder the server would write to', async () => {
      const { project } = await makeAssets();
      const target = path.join(project, 'hall.json');
      expect(await levelPickMismatch(levelNameFromAbsolutePath(target), target)).toBe(null);
    });

    it('refuses a new acceptance-* file in Project Content (server would save it to Engine Content)', async () => {
      const { project } = await makeAssets();
      const target = path.join(project, 'acceptance-foo.json');
      const name = levelNameFromAbsolutePath(target);
      expect(name).toBe('acceptance-foo.json');
      const message = await levelPickMismatch(name, target);
      expect(message).toContain('Engine Content/Levels');
    });

    it('refuses a new ordinary file in Engine Content (server would save it to Project Content)', async () => {
      const { engine } = await makeAssets();
      const target = path.join(engine, 'hall.json');
      const message = await levelPickMismatch(levelNameFromAbsolutePath(target), target);
      expect(message).toContain('Project Content/Levels');
    });

    it('accepts an existing file where it lives, and refuses a shadowed same-named copy', async () => {
      const { project, engine } = await makeAssets();
      await fs.writeFile(path.join(project, 'hall.json'), '{}');
      await fs.writeFile(path.join(engine, 'hall.json'), '{}');
      const inProject = path.join(project, 'hall.json');
      const inEngine = path.join(engine, 'hall.json');
      expect(await levelPickMismatch('hall.json', inProject)).toBe(null);
      expect(await levelPickMismatch('hall.json', inEngine)).toContain('Project Content/Levels');
    });
  });
});
