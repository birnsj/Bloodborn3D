/**
 * Image Editor saves: an unedited texture or Project Art picture can be saved as a new copy
 * (Save as New Texture, Save to Project Art). Apply to Result still needs an edit, because it would
 * replace the staged result with identical pixels.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const panel = fs.readFileSync(path.resolve(here, '..', 'editor/imageEdit/ImageEditPanel.jsx'), 'utf8');

/** The `disabled={...}` expression of the button that calls `save(destination)`. */
function disabledFor(destination) {
  const re = new RegExp(`disabled=\\{([^}]*)\\}\\s*onClick=\\{\\(\\) => save\\('${destination}'\\)\\}`);
  const m = re.exec(panel);
  if (!m) throw new Error(`no save button for ${destination}`);
  return m[1];
}

describe('Image Editor: saving an unedited picture', () => {
  it('Save as New Texture and Save to Project Art do not wait for an edit', () => {
    expect(disabledFor('texture')).not.toMatch(/unchanged/);
    expect(disabledFor('projectArt')).not.toMatch(/unchanged/);
  });

  it('Apply to Result still needs an edit (it would replace the result with the same pixels)', () => {
    const re = /disabled=\{([^}]*)\}\s*onClick=\{\(\) => save\('result'\)\}/;
    expect(re.exec(panel)?.[1]).toMatch(/unchanged/);
  });

  it('save() refuses an unedited Apply to Result but not the copies', () => {
    expect(panel).toMatch(/\(unchanged && destination === 'result'\)/);
  });

  it('the footer still says there are no changes yet, so the user knows the copy is unedited', () => {
    expect(panel).toContain("'No changes yet.'");
  });

  it('a copy still waits for the picture to be ready and for any save in progress', () => {
    expect(disabledFor('texture')).toMatch(/!ready/);
    expect(disabledFor('texture')).toMatch(/busy/);
    expect(disabledFor('projectArt')).toMatch(/!ready/);
    expect(disabledFor('projectArt')).toMatch(/busy/);
  });
});
