/**
 * Atomic JSON / binary persistence for Node-side Drive / Tripo / Meshy / OpenArt / ElevenLabs.
 */
import { describe, expect, it, vi } from 'vitest';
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

  it('binary write (encoding null) is byte-for-byte identical and cleans .tmp', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-atomic-bin-'));
    const dest = path.join(dir, 'sample.bin');
    const bytes = Buffer.from([0x00, 0xff, 0x10, 0x80, 0x7f, 0x01]);
    await atomicWriteFile(dest, bytes, null);
    expect(Buffer.compare(await fs.readFile(dest), bytes)).toBe(0);
    // Replace keeps prior file intact until the atomic swap completes.
    const next = Buffer.from([0xaa, 0xbb, 0xcc]);
    await atomicWriteFile(dest, next, null);
    expect(Buffer.compare(await fs.readFile(dest), next)).toBe(0);
    const leftovers = (await fs.readdir(dir)).filter((n) => n.endsWith('.tmp') || n.endsWith('.bak'));
    expect(leftovers).toEqual([]);
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('failed write leaves the prior file intact and removes the temp', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-atomic-fail-'));
    const dest = path.join(dir, 'keep.bin');
    const prior = Buffer.from([1, 2, 3, 4]);
    await atomicWriteFile(dest, prior, null);

    const realWrite = fs.writeFile.bind(fs);
    const spy = vi.spyOn(fs, 'writeFile').mockImplementation(async (p, data, enc) => {
      // Let the initial successful setup path alone; fail the next temp write.
      if (String(p).includes('.tmp')) {
        throw Object.assign(new Error('ENOSPC simulated'), { code: 'ENOSPC' });
      }
      return realWrite(p, data, enc);
    });

    await expect(atomicWriteFile(dest, Buffer.from([9, 9, 9]), null)).rejects.toMatchObject({
      code: 'ENOSPC',
    });
    spy.mockRestore();

    expect(Buffer.compare(await fs.readFile(dest), prior)).toBe(0);
    const leftovers = (await fs.readdir(dir)).filter((n) => n.endsWith('.tmp') || n.endsWith('.bak'));
    expect(leftovers).toEqual([]);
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

  it('TD2-07 provider binary/staging sites route through atomicWriteFile / atomicWriteJson', () => {
    const eleven = readSrc('dev/elevenlabs/elevenLabsSession.js');
    expect(eleven).toMatch(/atomicWriteFile/);
    expect(eleven).not.toMatch(/await fs\.writeFile\(/);

    const openArtCli = readSrc('dev/openart/openArtCli.js');
    expect(openArtCli).toMatch(/downloadUrlToFile[\s\S]*atomicWriteFile/);
    expect(openArtCli).not.toMatch(/await fs\.writeFile\(/);

    const openArtSession = readSrc('dev/openart/openArtSession.js');
    expect(openArtSession).toMatch(/atomicWriteJson/);
    expect(openArtSession).not.toMatch(/await fs\.writeFile\(/);

    const tripoMcp = readSrc('dev/tripoMcp/tripoMcpSession.js');
    expect(tripoMcp).toMatch(/downloadToFile[\s\S]*atomicWriteFile/);
    expect(tripoMcp).toMatch(/saveTripoMcpReference[\s\S]*atomicWriteFile/);
    expect(tripoMcp).not.toMatch(/await fs\.writeFile\(/);
  });
});
