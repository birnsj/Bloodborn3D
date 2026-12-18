import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveMeshyRigModelAbsolutePath } from '../dev/meshy/meshySession.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readSrc(rel) {
  return fs.readFileSync(path.join(SRC, rel), 'utf8');
}

describe('meshyAutoRigForCharacter / project mesh Auto-rig', () => {
  it('resolves public/assets mesh paths for Meshy model_url', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-meshy-rig-'));
    const staging = path.join(root, '.meshy-staging');
    const assets = path.join(root, 'public', 'assets', 'Project Content', 'Meshes');
    fs.mkdirSync(assets, { recursive: true });
    fs.mkdirSync(staging, { recursive: true });
    const rel = 'Project Content/Meshes/hero.glb';
    const abs = path.join(assets, 'hero.glb');
    fs.writeFileSync(abs, 'glb');

    const resolved = await resolveMeshyRigModelAbsolutePath(rel, {
      projectRoot: root,
      stagingRoot: staging,
    });
    expect(resolved).toBe(abs);

    await expect(resolveMeshyRigModelAbsolutePath('missing/nope.glb', {
      projectRoot: root,
      stagingRoot: staging,
    })).rejects.toMatchObject({ code: 'SOURCE_REQUIRED' });
  });

  it('wires Animation Meshy Auto-rig for characters without meshyRigTaskId', () => {
    const helper = readSrc('editor/animation/meshyAutoRigForCharacter.js');
    expect(helper).toContain('meshyAutoRigForCharacter');
    expect(helper).toContain('createMeshyRigEstimate');
    expect(helper).toContain('approveMeshyRigging');
    expect(helper).toContain('importMeshyMesh');
    expect(helper).toContain('updateCharacter');
    expect(helper).toContain('meshyRigTaskId');

    const ws = readSrc('editor/animation/AnimationWorkspace.jsx');
    expect(ws).toContain('meshyAutoRigForCharacter');
    expect(ws).toContain('onMeshyAutoRigTarget');
    expect(ws).toContain('hasMeshForAutoRig');

    const panel = readSrc('editor/animation/AnimationInspectorPanel.jsx');
    expect(panel).toContain('Meshy Auto-rig');
    expect(panel).toContain('onMeshyAutoRigTarget');
    expect(panel).toContain('animation.meshyAutoRig');

    // Auto-rig lives in meshyRigSession.js; meshySession.js keeps re-exporting it.
    expect(readSrc('dev/meshy/meshySession.js')).toContain("export * from './meshyRigSession.js'");
    const session = readSrc('dev/meshy/meshyRigSession.js');
    expect(session).toContain('resolveMeshyRigModelAbsolutePath');
    expect(session).toContain('public');
    expect(session).toContain('assets');
  });
});
