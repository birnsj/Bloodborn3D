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

  describe('crash safety (a failing replace never loses or corrupts the prior file)', () => {
    /** Fail every rename whose source is a .tmp (the commit step), pass everything else through. */
    const failCommit = () => {
      const real = fs.rename.bind(fs);
      return vi.spyOn(fs, 'rename').mockImplementation(async (from, to) => {
        if (String(from).endsWith('.tmp')) throw Object.assign(new Error('simulated EIO'), { code: 'EIO' });
        return real(from, to);
      });
    };
    const listAll = async (dir) => {
      const out = [];
      for (const e of await fs.readdir(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) out.push(...(await listAll(p)));
        else out.push(p);
      }
      return out;
    };
    const noTemps = (files) => files.filter((p) => /\.(tmp|bak)$/.test(p));

    for (const [label, loader] of [
      ['dev/fsAtomicWrite', () => import('../dev/fsAtomicWrite.js')],
      ['vite-plugins/fsSafety', () => import('../../vite-plugins/fsSafety.js')],
    ]) {
      it(`${label}: Windows-style replace moves the old file aside and restores it when the commit fails`, async () => {
        const mod = await loader();
        const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-atomic-crash-'));
        const dest = path.join(dir, 'doc.json');
        try {
          await mod.atomicWriteJson(dest, { v: 1 });
          const spy = failCommit();
          await expect(mod.atomicWriteJson(dest, { v: 2 })).rejects.toThrow(/simulated EIO/);
          spy.mockRestore();
          expect(JSON.parse(await fs.readFile(dest, 'utf8'))).toEqual({ v: 1 });
          expect(noTemps(await listAll(dir))).toEqual([]);
          // And it recovers: the next write succeeds normally.
          await mod.atomicWriteJson(dest, { v: 3 });
          expect(JSON.parse(await fs.readFile(dest, 'utf8'))).toEqual({ v: 3 });
        } finally {
          vi.restoreAllMocks();
          await fs.rm(dir, { recursive: true, force: true });
        }
      });

      it(`${label}: rename-over-existing failure (Windows EPERM) falls back without deleting the destination first`, async () => {
        const mod = await loader();
        const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-atomic-win-'));
        const dest = path.join(dir, 'doc.json');
        const real = fs.rename.bind(fs);
        const observed = [];
        try {
          await mod.atomicWriteJson(dest, { v: 1 });
          let first = true;
          vi.spyOn(fs, 'rename').mockImplementation(async (from, to) => {
            if (first && String(from).endsWith('.tmp') && to === dest) {
              first = false;
              throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
            }
            // The destination must still be present until it is renamed to .bak.
            if (String(to).endsWith('.bak')) observed.push(JSON.parse(await fs.readFile(dest, 'utf8')));
            return real(from, to);
          });
          await mod.atomicWriteJson(dest, { v: 2 });
          expect(observed).toEqual([{ v: 1 }]);
          expect(JSON.parse(await fs.readFile(dest, 'utf8'))).toEqual({ v: 2 });
          expect(noTemps(await listAll(dir))).toEqual([]);
        } finally {
          vi.restoreAllMocks();
          await fs.rm(dir, { recursive: true, force: true });
        }
      });
    }

    it('Meshy job sidecar + latest pointer keep their prior JSON when the commit fails', async () => {
      const { writeJobSidecar, readJobSidecar } = await import('../dev/meshy/meshySessionState.js');
      const root = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-meshy-'));
      try {
        await writeJobSidecar(root, { jobId: 'job_a', phase: 'running', updatedAt: 1 });
        failCommit();
        await expect(writeJobSidecar(root, { jobId: 'job_a', phase: 'succeeded', updatedAt: 2 })).rejects.toThrow();
        vi.restoreAllMocks();
        expect((await readJobSidecar(root, 'job_a')).phase).toBe('running');
        expect(noTemps(await listAll(root))).toEqual([]);
      } finally {
        vi.restoreAllMocks();
        await fs.rm(root, { recursive: true, force: true });
      }
    });

    it('Meshy latest-job pointer is written atomically', async () => {
      const { writeMeshyLatestJobPointer } = await import('../dev/meshy/meshyJobRecover.js');
      const root = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-meshy-latest-'));
      try {
        await writeMeshyLatestJobPointer(root, { jobId: 'job_a', updatedAt: 1 });
        const latest = (await listAll(root)).find((p) => p.endsWith('latest.json'));
        failCommit();
        await expect(writeMeshyLatestJobPointer(root, { jobId: 'job_b', updatedAt: 2 })).rejects.toThrow();
        vi.restoreAllMocks();
        expect(JSON.parse(await fs.readFile(latest, 'utf8')).jobId).toBe('job_a');
        expect(noTemps(await listAll(root))).toEqual([]);
      } finally {
        vi.restoreAllMocks();
        await fs.rm(root, { recursive: true, force: true });
      }
    });

    it('Tripo MCP job sidecar and reference image survive a failing commit', async () => {
      const { writeTripoMcpJobSidecar, saveTripoMcpReference } = await import('../dev/tripoMcp/tripoMcpSession.js');
      const root = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-tripomcp-'));
      try {
        await writeTripoMcpJobSidecar(root, { id: 'job1', state: 'running', updatedAt: 1 });
        const sidecar = (await listAll(root)).find((p) => p.endsWith('job1.json'));
        failCommit();
        await expect(writeTripoMcpJobSidecar(root, { id: 'job1', state: 'done', updatedAt: 2 })).rejects.toThrow();
        await expect(saveTripoMcpReference(root, Buffer.from('png-bytes'), 'ref.png')).rejects.toThrow();
        vi.restoreAllMocks();
        expect(JSON.parse(await fs.readFile(sidecar, 'utf8')).state).toBe('running');
        const files = await listAll(root);
        expect(noTemps(files)).toEqual([]);
        expect(files.filter((p) => p.endsWith('ref.png'))).toEqual([]);
        // A normal reference save writes the exact bytes.
        const saved = await saveTripoMcpReference(root, Buffer.from('png-bytes'), 'ref.png');
        expect((await fs.readFile(saved.absolutePath)).toString()).toBe('png-bytes');
      } finally {
        vi.restoreAllMocks();
        await fs.rm(root, { recursive: true, force: true });
      }
    });

    it('OpenArt downloads write byte-exact files atomically and enforce the https/host allowlist', async () => {
      const { downloadUrlToFile } = await import('../dev/openart/openArtCli.js');
      const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-openart-'));
      const dest = path.join(dir, 'out.bin');
      const bytes = Uint8Array.from([0, 1, 2, 250, 251, 252, 255]);
      const fetchImpl = vi.fn(async () => ({ ok: true, arrayBuffer: async () => bytes.buffer }));
      try {
        const res = await downloadUrlToFile('https://cdn.openartcdn.com/x.bin', dest, { fetchImpl });
        expect(res.bytes).toBe(bytes.length);
        expect([...(await fs.readFile(dest))]).toEqual([...bytes]);
        await expect(downloadUrlToFile('http://cdn.openartcdn.com/x.bin', dest, { fetchImpl })).rejects.toThrow(/https/);
        await expect(downloadUrlToFile('https://evil.example.com/x.bin', dest, { fetchImpl })).rejects.toThrow(/host/);
        expect(fetchImpl).toHaveBeenCalledTimes(1);
        failCommit();
        await expect(downloadUrlToFile('https://cdn.openartcdn.com/y.bin', dest, {
          fetchImpl: async () => ({ ok: true, arrayBuffer: async () => Uint8Array.from([9, 9]).buffer }),
        })).rejects.toThrow();
        vi.restoreAllMocks();
        expect([...(await fs.readFile(dest))]).toEqual([...bytes]);
        expect(noTemps(await listAll(dir))).toEqual([]);
      } finally {
        vi.restoreAllMocks();
        await fs.rm(dir, { recursive: true, force: true });
      }
    });
  });

  // Static guard kept on purpose: these two writers are not exported, so the contract
  // "never a bare fs.writeFile for credentials / Tripo sidecars" is enforced on source.
  it('static guard: Drive token, Tripo sidecar, ElevenLabs and OpenArt-session writers use atomic helpers', () => {
    expect(readSrc('dev/googleDrive/googleDriveAuth.js')).toMatch(/writeTokens[\s\S]*atomicWriteJson/);
    expect(readSrc('dev/tripo/tripoSession.js')).toMatch(/writeTripoJobSidecar[\s\S]*atomicWriteJson/);
    const eleven = readSrc('dev/elevenlabs/elevenLabsSession.js');
    expect(eleven).toMatch(/atomicWriteFile/);
    expect(eleven).not.toMatch(/await fs\.writeFile\(/);
    const openArtSession = readSrc('dev/openart/openArtSession.js');
    expect(openArtSession).toMatch(/atomicWriteJson/);
    expect(openArtSession).not.toMatch(/await fs\.writeFile\(/);
  });
});
