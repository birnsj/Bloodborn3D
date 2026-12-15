import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('Canvas prompt + provider Generate', () => {
  it('wires a prompt field, provider dropdown, and Generate into the toolbar', () => {
    const bar = read('editor/canvas/CanvasToolbar.jsx');
    expect(bar).toContain('CanvasPromptGenerate');
    const panel = read('editor/canvas/CanvasPromptGenerate.jsx');
    expect(panel).toContain('openArtApplySeed');
    expect(panel).toContain('selectAiProvider');
    expect(panel).toContain("setWorkspace('ai')");
    expect(panel).toContain('Generation prompt');
    expect(panel).toContain('Generation provider');
    expect(panel).not.toContain('confirmSpend');
    expect(panel).not.toContain('openArtEstimate');
  });
});
