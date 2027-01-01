/**
 * Tools → Package Game: save-or-cancel, folder pick, existing packager, progress and errors.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startDevApi } from './helpers/devApiHarness.js';
import {
  ensureSavedForPackage,
  hasUnsavedPackageContent,
  packageGameFromEditor,
} from '../editor/packageGame/packageGameAction.js';
import { packageGameApiPlugin } from '../../vite-plugins/packageGameApi.js';
import { HELP_CONTENT } from '../ui/hoverHelp/helpContent.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('package game save gate', () => {
  it('continues when the level and Save All modules are clean', async () => {
    const confirm = vi.fn();
    expect(hasUnsavedPackageContent({ isDirty: false, listDirty: () => [] })).toBe(false);
    await expect(ensureSavedForPackage({
      isDirty: false,
      listDirty: () => [],
      confirm,
      saveAll: vi.fn(),
    })).resolves.toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('offers Save or Cancel and continues only after a successful save', async () => {
    const confirm = vi.fn(async () => true);
    const saveAll = vi.fn(async () => ({ saved: ['Level'], skipped: [], errors: [] }));
    await expect(ensureSavedForPackage({
      isDirty: true,
      listDirty: () => [],
      confirm,
      saveAll,
      alert: vi.fn(),
    })).resolves.toBe(true);
    expect(confirm.mock.calls[0][0]).toContain('Save now');
    expect(confirm.mock.calls[0][1].confirmLabel).toBe('Save');
    expect(confirm.mock.calls[0][1].cancelLabel).toBe('Cancel');
    expect(saveAll).toHaveBeenCalled();
  });

  it('stops when the designer cancels the save prompt', async () => {
    const saveAll = vi.fn();
    await expect(ensureSavedForPackage({
      isDirty: true,
      listDirty: () => [],
      confirm: async () => false,
      saveAll,
    })).resolves.toBe(false);
    expect(saveAll).not.toHaveBeenCalled();
  });
});

describe('package game editor action', () => {
  it('stops when the folder picker is cancelled', async () => {
    const runPackage = vi.fn();
    const result = await packageGameFromEditor({
      isDirty: false,
      saveAll: async () => ({ saved: [], skipped: [], errors: [] }),
      confirm: async () => true,
      pickFolder: async () => ({ cancelled: true, path: null }),
      runPackage,
    });
    expect(result).toEqual({ ok: false, cancelled: true });
    expect(runPackage).not.toHaveBeenCalled();
  });

  it('reports the output path after a successful package', async () => {
    const onUi = vi.fn();
    const notify = vi.fn();
    const result = await packageGameFromEditor({
      isDirty: false,
      saveAll: async () => ({ saved: [], skipped: [], errors: [] }),
      confirm: async () => true,
      pickFolder: async () => ({ cancelled: false, path: 'D:/Games/MyGame' }),
      runPackage: async (_out, { onProgress }) => {
        onProgress?.({ state: 'running', stage: 'writing', message: 'Writing the game package…', percent: 90, outDir: 'D:/Games/MyGame' });
        return { state: 'ok', outDir: 'D:/Games/MyGame', result: { out: 'D:/Games/MyGame' } };
      },
      notify,
      onUi,
    });
    expect(result).toEqual({ ok: true, outDir: 'D:/Games/MyGame' });
    expect(onUi).toHaveBeenCalledWith(expect.objectContaining({ state: 'running', percent: 90 }));
    expect(onUi).toHaveBeenCalledWith(expect.objectContaining({ state: 'ok', percent: 100, outDir: 'D:/Games/MyGame' }));
    expect(notify.mock.calls.every((call) => call[1]?.dialog === false)).toBe(true);
  });

  it('shows a packaging error without claiming success', async () => {
    const onUi = vi.fn();
    const result = await packageGameFromEditor({
      isDirty: false,
      pickFolder: async () => ({ cancelled: false, path: 'D:/Games/MyGame' }),
      runPackage: async () => {
        throw new Error('Production build failed');
      },
      onUi,
    });
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Production build failed');
    expect(onUi).toHaveBeenCalledWith(expect.objectContaining({ state: 'error' }));
  });

  it('refuses a second package while one is running', async () => {
    let release;
    const first = packageGameFromEditor({
      isDirty: false,
      pickFolder: async () => ({ cancelled: false, path: 'D:/Games/One' }),
      runPackage: () => new Promise((resolve) => { release = resolve; }),
      onUi: () => {},
    });
    await vi.waitFor(() => expect(release).toBeTypeOf('function'));
    const second = await packageGameFromEditor({
      isDirty: false,
      pickFolder: async () => ({ cancelled: false, path: 'D:/Games/Two' }),
      runPackage: async () => ({ state: 'ok', result: { out: 'D:/Games/Two' } }),
      alert: async () => {},
      onUi: () => {},
    });
    expect(second.busy).toBe(true);
    release({ state: 'ok', outDir: 'D:/Games/One', result: { out: 'D:/Games/One' } });
    await first;
  });

  it('exposes Tools → Package Game help', () => {
    expect(HELP_CONTENT['tools.packageGame']?.title).toBe('Package Game');
  });
});

describe('package game API', () => {
  it('refuses non-local requests, missing destinations and invalid folders', async () => {
    const api = await startDevApi(packageGameApiPlugin({
      distDir: path.join(os.tmpdir(), 'bb-pkg-no-dist'),
      runBuild: async () => {},
    }));
    try {
      const blocked = await api.request('/api/package-game?action=start', {
        method: 'POST',
        body: { outDir: os.tmpdir() },
        headers: { Origin: 'https://evil.example' },
      });
      expect(blocked.status).toBe(403);
      expect(blocked.json.code).toBe('LOCALHOST_ONLY');

      const missing = await api.request('/api/package-game?action=start', { method: 'POST', body: {} });
      expect(missing.status).toBe(400);

      const invalid = await api.request('/api/package-game?action=start', {
        method: 'POST',
        body: { outDir: path.join(process.cwd(), 'src') },
      });
      expect(invalid.status).toBe(400);
      expect(invalid.json.code).toBe('INVALID_OUT');
    } finally {
      await api.close();
    }
  });

  it('rejects a concurrent start and leaves a previous package if the build fails', async () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-pkg-api-'));
    fs.writeFileSync(path.join(out, 'package-manifest.json'), '{}\n');
    fs.writeFileSync(path.join(out, 'kept.txt'), 'previous');
    let release;
    const api = await startDevApi(packageGameApiPlugin({
      distDir: path.join(os.tmpdir(), 'bb-pkg-no-dist'),
      runBuild: () => new Promise((_, reject) => { release = () => reject(new Error('held build stopped')); }),
    }));
    try {
      const started = await api.request('/api/package-game?action=start', {
        method: 'POST',
        body: { outDir: out },
      });
      expect(started.status).toBe(202);
      expect(started.json.percent).toBe(25);
      const busy = await api.request('/api/package-game?action=start', {
        method: 'POST',
        body: { outDir: out },
      });
      expect(busy.status).toBe(409);
      expect(busy.json.code).toBe('PACKAGE_BUSY');
      await vi.waitFor(() => expect(typeof release).toBe('function'));
      release();
      await vi.waitFor(async () => {
        const status = await api.request('/api/package-game?action=status');
        expect(status.json.state).toBe('error');
      });
      expect(fs.readFileSync(path.join(out, 'kept.txt'), 'utf8')).toBe('previous');
    } finally {
      await api.close();
    }

    const failOut = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-pkg-fail-'));
    fs.writeFileSync(path.join(failOut, 'package-manifest.json'), '{}\n');
    fs.writeFileSync(path.join(failOut, 'kept.txt'), 'previous');
    const failApi = await startDevApi(packageGameApiPlugin({
      distDir: path.join(os.tmpdir(), 'bb-pkg-no-dist'),
      runBuild: async () => { throw new Error('Production build failed'); },
    }));
    try {
      const started = await failApi.request('/api/package-game?action=start', {
        method: 'POST',
        body: { outDir: failOut },
      });
      expect(started.status).toBe(202);
      await vi.waitFor(async () => {
        const status = await failApi.request('/api/package-game?action=status');
        expect(status.json.state).toBe('error');
        expect(status.json.error).toBe('Production build failed');
      });
      expect(fs.readFileSync(path.join(failOut, 'kept.txt'), 'utf8')).toBe('previous');
    } finally {
      await failApi.close();
      fs.rmSync(out, { recursive: true, force: true });
      fs.rmSync(failOut, { recursive: true, force: true });
    }
  });
});
