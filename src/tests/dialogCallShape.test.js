import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// EditorDialogContext's confirm/prompt/alert take (message, options). Passing one object
// renders "[object Object]" as the message and drops the title and button labels.
// This scan keeps that call shape from coming back.
const srcRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

function listSources(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name !== 'tests') listSources(full, out);
    } else if (/\.(jsx?|tsx?)$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

describe('dialog call shape', () => {
  it('no source file passes an options object as the first argument of confirm, prompt or alert', () => {
    const offenders = [];
    for (const file of listSources(srcRoot)) {
      const text = readFileSync(file, 'utf8');
      text.split('\n').forEach((line, i) => {
        if (/\b(confirm|prompt|alert)\(\s*\{/.test(line)) {
          offenders.push(`${relative(srcRoot, file)}:${i + 1}: ${line.trim()}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });
});
