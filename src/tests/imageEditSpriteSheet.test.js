import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  detectionMessage,
  draftFromSheet,
  patchDraft,
  previewFps,
  sameSheet,
  sheetFromDraft,
} from '../editor/imageEdit/spriteSheetDraft.js';
import { HELP_CONTENT } from '../ui/hoverHelp/helpContent.js';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

describe('Edit Image sprite sheet draft', () => {
  it('starts from the saved record, or 1×1 (not a sheet) when there is none', () => {
    expect(draftFromSheet(null)).toMatchObject({ columns: 1, rows: 1, frameCount: 1, speed: 'none' });
    expect(draftFromSheet({ columns: 7, rows: 7, frameCount: 48 }))
      .toMatchObject({ columns: 7, rows: 7, frameCount: 48, speed: 'none' });
    expect(draftFromSheet({ columns: 3, rows: 1, fps: 0 }).speed).toBe('stills');
    expect(draftFromSheet({ columns: 4, rows: 4, fps: 24 })).toMatchObject({ speed: 'fps', fps: 24 });
  });

  it('resets the frame count to every cell when the grid changes, and clamps it otherwise', () => {
    const d = draftFromSheet({ columns: 7, rows: 7, frameCount: 48 });
    expect(patchDraft(d, { columns: 8 }).frameCount).toBe(56);
    expect(patchDraft(d, { frameCount: 99 }).frameCount).toBe(49);
    expect(patchDraft(d, { columns: 4, rows: 4, frameCount: 13 }).frameCount).toBe(13);
    expect(patchDraft(d, { columns: 0 }).columns).toBe(1);
  });

  it('saves a clean record: no fps key without a preference, fps 0 for stills, null for 1×1', () => {
    expect(sheetFromDraft(draftFromSheet({ columns: 7, rows: 7, frameCount: 48 })))
      .toEqual({ columns: 7, rows: 7, frameCount: 48 });
    expect(sheetFromDraft({ columns: 3, rows: 1, frameCount: 3, speed: 'stills', fps: 12 }))
      .toEqual({ columns: 3, rows: 1, frameCount: 3, fps: 0 });
    expect(sheetFromDraft({ columns: 4, rows: 2, frameCount: 8, speed: 'fps', fps: 30 }))
      .toEqual({ columns: 4, rows: 2, frameCount: 8, fps: 30 });
    expect(sheetFromDraft(draftFromSheet(null))).toBeNull();
    expect(sameSheet({ columns: 7, rows: 7 }, { columns: 7, rows: 7, frameCount: 49 })).toBe(true);
  });

  it('previews stills slowly and animations at their speed', () => {
    expect(previewFps({ speed: 'stills' })).toBeLessThan(3);
    expect(previewFps({ speed: 'fps', fps: 30 })).toBe(30);
    expect(previewFps({ speed: 'none' })).toBe(12);
  });

  it('describes detection results', () => {
    expect(detectionMessage({ best: null })).toMatch(/single image/);
    expect(detectionMessage({ best: { columns: 7, rows: 7, frameCount: 48, method: 'gutters', confidence: 'high' } }))
      .toMatch(/7×7, 48 frames \(high confidence, empty gaps/);
  });
});

describe('Edit Image Sprite Sheet section wiring', () => {
  const panel = read('../editor/imageEdit/ImageEditPanel.jsx');
  const section = read('../editor/imageEdit/SpriteSheetSection.jsx');
  const hook = read('../editor/imageEdit/useSpriteSheetEditor.js');

  it('the panel shows the section and the frame grid only on the unedited picture', () => {
    expect(panel).toMatch(/<SpriteSheetSection[^>]*locked=\{!unchanged\}/);
    expect(panel).toMatch(/sheetEd\.showGrid && unchanged && !cropMode \? \(\s*<SpriteSheetOverlay/);
  });

  it('saves through the texture meta patch and never on the default sample or non-textures', () => {
    expect(hook).toMatch(/updateTextureMeta\(assetId, \{ spriteSheet: sheet \}\)/);
    expect(hook).toMatch(/source\?\.origin === 'texture' && !source\.isDefaultSample/);
  });

  it('every control has hover help, and the section itself has none', () => {
    const ids = [...section.matchAll(/(?:helpProps\('|help=")(imageEdit\.sheet\w+)/g)].map((m) => m[1]);
    expect(new Set(ids)).toEqual(new Set([
      'imageEdit.sheetShowGrid', 'imageEdit.sheetColumns', 'imageEdit.sheetRows', 'imageEdit.sheetFrames',
      'imageEdit.sheetSpeed', 'imageEdit.sheetFps', 'imageEdit.sheetDetect', 'imageEdit.sheetCandidate',
      'imageEdit.sheetSave', 'imageEdit.sheetRevert',
    ]));
    for (const id of ids) expect(HELP_CONTENT[id]).toBeTruthy();
    expect(section).not.toMatch(/<Collapsible[^>]*helpProps/);
    expect(section).not.toMatch(/<div className="bb-ie__group"[^>]*helpProps/);
  });
});
