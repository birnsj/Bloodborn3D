/**
 * Face pick must be applied before actor select. selectActors updates surface state with a
 * functional updater; selecting first wiped a just-painted right-click / drop tint.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function src(rel) {
  return readFileSync(path.join(root, 'src', rel), 'utf8');
}

describe('surface pick before actor select', () => {
  it('viewport right-click sets the face before selectActor', () => {
    const text = src('editor/viewport/viewportContextMenu.js');
    const face = text.indexOf('setSelectedSurface(hitPick)');
    const actor = text.indexOf('selectActor(hitPick.actorId');
    expect(face).toBeGreaterThan(-1);
    expect(actor).toBeGreaterThan(face);
  });

  it('material canvas drop sets the face before selectActor', () => {
    const text = src('editor/viewport/canvasDropHandlers.js');
    const blockStart = text.indexOf("if (kind === 'material')");
    const block = text.slice(blockStart, blockStart + 900);
    const face = block.indexOf('setSelectedSurface({');
    const actor = block.indexOf('selectActor(hit.actorId)');
    expect(face).toBeGreaterThan(-1);
    expect(actor).toBeGreaterThan(face);
  });

  it('does not clear the runtime face tint inside selectActors’ state updater', () => {
    const text = src('editor/provider/useSelectionAndCreation.js');
    expect(text).toMatch(/nextSelectedSurfacesAfterActorChange\(prev, next, worldRef\.current\)/);
    expect(text).not.toMatch(/setSelectedSurfacesState\(\(prev\) => \{\s*const kept = nextSelectedSurfacesAfterActorChange[\s\S]*?setSurfaceSelection\?\.\(null\)/);
  });

  it('only clears the face pick when leaving Surface / Align / UV, not while staying in Select', () => {
    const text = src('editor/provider/useSurfaceAndGeometryModes.js');
    expect(text).toMatch(/prevSurfaceToolRef/);
    expect(text).toMatch(/if \(!toolKeepsSurfaceSelection\(prev\)\) return;/);
    // Old bug: clear whenever tool was not a face tool (wiped right-click tint).
    expect(text).not.toMatch(
      /if \(toolKeepsSurfaceSelection\(tool\)\) return;\s*clearSelectedSurfaceState\(\);/,
    );
  });
});
