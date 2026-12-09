import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getHelpEntry } from '../ui/hoverHelp/helpContent.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readSrc(rel) {
  return fs.readFileSync(path.join(SRC, rel), 'utf8');
}

describe('Create Character name prompt', () => {
  it('Meshy and Tripo Results prompt for the character name', () => {
    for (const rel of [
      'editor/meshy/MeshyResults.jsx',
      'editor/tripo/TripoResults.jsx',
    ]) {
      const src = readSrc(rel);
      expect(src, rel).toContain("prompt('Character name'");
      expect(src, rel).toContain("title: 'Create Character'");
      expect(src, rel).toContain('importedAssetName');
      expect(src, rel).toMatch(/createCharacterFromMesh\(\{[\s\S]*?name,/);
      expect(src, rel).not.toMatch(
        /createCharacterFromMesh\(\{[\s\S]*?name:\s*ui\.reference/,
      );
    }
  });

  it('Meshy import persists importedAssetName on the job', () => {
    const api = fs.readFileSync(
      path.resolve(SRC, '../vite-plugins/meshyApi.js'),
      'utf8',
    );
    expect(api).toContain('job.importedAssetName = result?.asset?.name || assetName || null');
    expect(api).toContain('importedAssetName: job.importedAssetName || null');
    const store = readSrc('editor/meshy/meshyUiStore.js');
    expect(store).toContain('importedAssetName:');
  });

  it('documents the name prompt', () => {
    const entry = getHelpEntry('meshy.createCharacter');
    expect(entry?.body).toMatch(/character name/i);
  });
});
