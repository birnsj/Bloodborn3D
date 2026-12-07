import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CliShimError, nodeEntryFromCmdShim, resolveCliSpawn } from '../dev/cli/resolveSpawn.js';

const SHIM = [
  '@ECHO off',
  'SETLOCAL',
  'SET dp0=%~dp0',
  'endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\node_modules\\@elevenlabs\\cli\\bin\\cli.js" %*',
].join('\r\n');

function makeShimDir({ withEntry = true, shim = SHIM } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-shim-'));
  fs.writeFileSync(path.join(dir, 'tool.cmd'), shim);
  if (withEntry) {
    const entry = path.join(dir, 'node_modules', '@elevenlabs', 'cli', 'bin', 'cli.js');
    fs.mkdirSync(path.dirname(entry), { recursive: true });
    fs.writeFileSync(entry, '// entry');
  }
  return dir;
}

describe('shell-free CLI spawn resolution', () => {
  it('runs a .js entry through node', () => {
    const r = resolveCliSpawn('C:/cli/bin/cli.js', ['--text', 'a & b'], { windows: true, nodePath: 'node' });
    expect(r).toEqual({ spawnExe: 'node', spawnArgs: ['C:/cli/bin/cli.js', '--text', 'a & b'], shell: false });
  });

  it('passes an .exe or extensionless binary straight through', () => {
    expect(resolveCliSpawn('/usr/bin/meshy', ['x'], { windows: false })).toEqual({
      spawnExe: '/usr/bin/meshy', spawnArgs: ['x'], shell: false,
    });
    expect(resolveCliSpawn('C:/bin/tool.exe', ['x'], { windows: true }).shell).toBe(false);
  });

  it('resolves an npm .cmd shim to its node entry and keeps metacharacters as plain argv', () => {
    const dir = makeShimDir();
    try {
      const text = 'Tom & Jerry | "quoted" > out %PATH%';
      const r = resolveCliSpawn(path.join(dir, 'tool.cmd'), ['speech', '--text', text], { windows: true, nodePath: 'node' });
      expect(r.shell).toBe(false);
      expect(r.spawnExe).toBe('node');
      expect(r.spawnArgs[0]).toBe(path.join(dir, 'node_modules', '@elevenlabs', 'cli', 'bin', 'cli.js'));
      expect(r.spawnArgs.slice(1)).toEqual(['speech', '--text', text]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('refuses a .cmd shim whose entry cannot be found instead of using a shell', () => {
    const missing = makeShimDir({ withEntry: false });
    const unknown = makeShimDir({ shim: '@echo off\r\nsomething-else %*' });
    try {
      expect(() => resolveCliSpawn(path.join(missing, 'tool.cmd'), [], { windows: true })).toThrow(CliShimError);
      expect(() => resolveCliSpawn(path.join(unknown, 'tool.cmd'), [], { windows: true })).toThrow(/without a shell/);
      expect(nodeEntryFromCmdShim(path.join(unknown, 'missing.cmd'))).toBeNull();
    } finally {
      fs.rmSync(missing, { recursive: true, force: true });
      fs.rmSync(unknown, { recursive: true, force: true });
    }
  });

  it('does not treat .cmd specially off Windows', () => {
    expect(resolveCliSpawn('/opt/tool.cmd', ['a'], { windows: false })).toEqual({
      spawnExe: '/opt/tool.cmd', spawnArgs: ['a'], shell: false,
    });
  });

  it('no dev CLI adapter or API plugin asks Node for a shell', () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
    const files = [
      'src/dev/meshy/meshyCli.js',
      'src/dev/elevenlabs/elevenLabsCli.js',
      'src/dev/cli/resolveSpawn.js',
    ];
    for (const file of files) {
      const source = fs.readFileSync(path.join(root, file), 'utf8');
      expect(source, file).not.toMatch(/shell:\s*true/);
    }
  });
});
