import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const panelSrc = readFileSync(
  join(root, 'editor/aiAuthoring/AiAuthoringPanel.jsx'),
  'utf8',
);

describe('aiAuthoringPanel', () => {
  it('derives busy status in render instead of writing it from the elapsed timer', () => {
    expect(panelSrc).toMatch(/const shownStatus = busy \? busyStatus : status/);
    expect(panelSrc).toMatch(/setBusyElapsedSec\(Math\.floor/);
    // Stale setStatus from setInterval overwrote Applied and made Generate look one-shot.
    const intervalBlock = panelSrc.match(
      /useEffect\(\(\) => \{\s*if \(!busy\) return undefined;[\s\S]*?\}, \[busy\]\);/,
    );
    expect(intervalBlock?.[0] || '').not.toMatch(/setStatus\(/);
  });

  it('ignores late replies after Cancel via a run id', () => {
    expect(panelSrc).toMatch(/runIdRef/);
    expect(panelSrc).toMatch(/if \(runId !== runIdRef\.current\) return/);
    expect(panelSrc).toMatch(/onCancel[\s\S]*runIdRef\.current \+= 1/);
  });
});
