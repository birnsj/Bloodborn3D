import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function sourceFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return name === 'tests' ? [] : sourceFiles(full);
    return /\.(js|jsx)$/.test(name) ? [full] : [];
  });
}

describe('Content Browser selection', () => {
  it('nothing calls the removed single-selection setter', () => {
    // Selection became a list (`selectedAssetIds`); importing or creating an asset that still called
    // `setSelectedAssetId` threw "is not defined" after the asset had already been saved.
    const offenders = sourceFiles(SRC)
      .filter((f) => /\bsetSelectedAssetId\b/.test(readFileSync(f, 'utf8')))
      .map((f) => path.relative(SRC, f));
    expect(offenders).toEqual([]);
  });

  it('asset creation and import select the new asset through selectAsset', () => {
    const src = readFileSync(path.join(SRC, 'editor/assets/browser/useAssetImports.js'), 'utf8');
    expect(src).toMatch(/if \(options\.select !== false\) selectAsset\(result\.asset\.id\)/);
  });
});
