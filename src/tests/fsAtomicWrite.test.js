/**
 * Atomic JSON persistence for Node-side Drive / Tripo / Meshy sidecars.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { atomicWriteFile, atomicWriteJson } from '../dev/fsAtomicWrite.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readSrc(rel) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('fsAtomicWrite', () => {
  it('writes JSON via temp+rename and leaves prior content intact until replace', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-atomic-'));
    const dest = path.join(dir, 'tokens.json');
    await atomicWriteJson(dest, { ok: true, n: 1 });
    expect(JSON.parse(await fs.readFile(dest, 'utf8'))).toEqual({ ok: true, n: 1 });
    await atomicWriteJson(dest, { ok: true, n: 2 });
    expect(JSON.parse(await fs.readFile(dest, 'utf8'))).toEqual({ ok: true, n: 2 });
    // No leftover .tmp beside the destination after a successful write.
    const leftovers = (await fs.readdir(dir)).filter((n) => n.endsWith('.tmp'));
    expect(leftovers).toEqual([]);
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('atomicWriteFile supports plain text bodies', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-atomic-txt-'));
    const dest = path.join(dir, 'note.txt');
    await atomicWriteFile(dest, 'hello\n', 'utf8');
    expect(await fs.readFile(dest, 'utf8')).toBe('hello\n');
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('replace-over-existing leaves no .tmp/.bak and keeps the new body', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-atomic-replace-'));
    const dest = path.join(dir, 'index.json');
    await atomicWriteJson(dest, { characters: [{ id: 'a' }] });
    await atomicWriteJson(dest, { characters: [{ id: 'a' }, { id: 'b' }] });
    expect(JSON.parse(await fs.readFile(dest, 'utf8')).characters.map((c) => c.id)).toEqual(['a', 'b']);
    const leftovers = (await fs.readdir(dir)).filter((n) => n.endsWith('.tmp') || n.endsWith('.bak'));
    expect(leftovers).toEqual([]);
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('Windows replace path moves aside instead of deleting the destination first', () => {
    const src = readSrc('dev/fsAtomicWrite.js');
    const plugin = readSrc('../vite-plugins/fsSafety.js');
    for (const body of [src, plugin]) {
      expect(body).toMatch(/\.bak/);
      expect(body).toMatch(/movedAside/);
      expect(body).not.toMatch(/fs\.rm\(destPath/);
    }
  });

  it('Drive tokens and Tripo/Meshy job sidecars use atomicWriteJson', () => {
    expect(readSrc('dev/googleDrive/googleDriveAuth.js')).toMatch(/atomicWriteJson/);
    expect(readSrc('dev/googleDrive/googleDriveAuth.js')).toMatch(/writeTokens[\s\S]*atomicWriteJson/);
    expect(readSrc('dev/tripo/tripoSession.js')).toMatch(/writeTripoJobSidecar[\s\S]*atomicWriteJson/);
    expect(readSrc('dev/tripoMcp/tripoMcpSession.js')).toMatch(/writeTripoMcpJobSidecar[\s\S]*atomicWriteJson/);
    expect(readSrc('dev/meshy/meshySessionState.js')).toMatch(/writeJobSidecar[\s\S]*atomicWriteJson/);
    expect(readSrc('dev/meshy/meshyJobRecover.js')).toMatch(/writeMeshyLatestJobPointer[\s\S]*atomicWriteJson/);
  });
});
