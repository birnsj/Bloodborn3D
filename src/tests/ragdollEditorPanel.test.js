import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ragdollHelpersWanted } from '../editor/characters/ragdollMainPreviewCollision.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

describe('ragdollEditorPanel', () => {
  it('keeps ragdoll fine-tune in the Characters panel on the main preview', () => {
    expect(existsSync(join(root, 'editor/characters/RagdollEditorPanel.jsx'))).toBe(false);
    expect(existsSync(join(root, 'editor/characters/ragdollEditorOrthoBlit.js'))).toBe(false);
    expect(existsSync(join(root, 'editor/characters/setupRagdollEditorOrthoView.js'))).toBe(false);

    const workspace = read('editor/characters/CharactersWorkspace.jsx');
    expect(workspace).not.toContain('RagdollEditorPanel');
    expect(workspace).toContain('ragdollJointEdit={ragdollEditorOpen}');
    expect(workspace).toContain('onRagdollOverlapCount={setRagdollOverlapCount}');

    const inspector = read('editor/characters/CharactersInspectorPanel.jsx');
    expect(inspector).toContain('RagdollFineTuneFields');
    expect(inspector).toContain('Edit ragdoll');

    const fine = read('editor/characters/RagdollFineTuneFields.jsx');
    expect(fine).toContain('RAGDOLL_HEIGHT_OPTIONS');
    expect(fine).toContain('RAGDOLL_BUILD_OPTIONS');
    expect(fine).toContain('RAGDOLL_WEIGHT_OPTIONS');
    expect(fine).toContain('Bend min');
    expect(fine).toContain('Bend max');
    expect(fine).toContain('Reset joint');
    expect(fine).toContain('overlap');

    const preview = read('editor/characters/DefaultPawnCylinderPreview.jsx');
    expect(preview).toContain('ragdollJointEdit');
    expect(preview).toContain('setupRagdollJointEditPreview');
    expect(preview).toContain('createRagdollMainCollisionView');
    expect(preview).not.toContain('setupRagdollEditorOrthoView');
    expect(preview).not.toContain('ragdollEditorViewCanvas');
  });

  it('shows collision helpers while editing even if Show collision is off', () => {
    expect(ragdollHelpersWanted(false, false)).toBe(false);
    expect(ragdollHelpersWanted(true, false)).toBe(true);
    expect(ragdollHelpersWanted(false, true)).toBe(true);
    expect(ragdollHelpersWanted(true, true)).toBe(true);
  });
});
