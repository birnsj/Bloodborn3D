/**
 * Outliner visibility eye: one eye icon at the far left of each actor row toggles the actor's
 * visibility. It replaced the older dot on the right side, so there is only one hide control.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { IconEye, IconEyeOff } from '../ui/icons.jsx';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('outliner visibility eye', () => {
  it('draws a different icon for visible and hidden actors', () => {
    const shown = IconEye({});
    const hidden = IconEyeOff({});
    expect(shown.props).not.toEqual(hidden.props);
    expect(hidden.props.children.length).toBeGreaterThan(shown.props.children.length);
  });

  it('sits before the twist on actor rows and no longer has the right-side dot', () => {
    const src = readFileSync(join(root, 'editor/layout/SceneOutliner.jsx'), 'utf8');
    const eyeAt = src.indexOf('bb-outliner-eye');
    const twistAt = src.indexOf('className="bb-outliner-twist"');
    expect(eyeAt).toBeGreaterThan(0);
    expect(eyeAt).toBeLessThan(twistAt);
    expect(src).not.toContain("? '○' : '●'");
  });

  it('keeps the Hide/Show behaviour and the help entry on the eye', () => {
    const src = readFileSync(join(root, 'editor/layout/SceneOutliner.jsx'), 'utf8');
    expect(src).toContain("setSelectedActorFlags({ visible: actor.visible === false })");
    expect(src).toContain("'outliner.visibility'");
  });
});
