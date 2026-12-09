import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  classifySkeletonRig,
} from '../editor/meshy/detectSkeletonRig.js';
import { getHelpEntry } from '../ui/hoverHelp/helpContent.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('detectSkeletonRig', () => {
  it('classifies Mixamo / Meshy and Tripo-native bone sets', () => {
    expect(classifySkeletonRig([
      'Hips', 'Spine', 'LeftArm', 'LeftForeArm', 'LeftUpLeg', 'LeftLeg', 'Head',
    ]).id).toBe('mixamo');
    expect(classifySkeletonRig([
      'mixamorigHips', 'mixamorigLeftArm', 'mixamorigLeftUpLeg',
    ]).label).toMatch(/Mixamo/i);
    expect(classifySkeletonRig([
      'BoneRoot', 'Hip', 'Waist', 'Spine01', 'L_Upperarm', 'L_Forearm', 'L_Thigh', 'L_Calf', 'Head',
    ])).toMatchObject({ id: 'tripo', label: 'Tripo native' });
    expect(classifySkeletonRig([]).id).toBe('none');
    expect(classifySkeletonRig(['Root', 'Bone.001']).id).toBe('other');
  });

  it('wires Rig into preview stats and Characters / Animation inspectors', () => {
    const preview = fs.readFileSync(
      path.join(SRC, 'editor/meshy/MeshyModelPreview.jsx'),
      'utf8',
    );
    expect(preview).toContain('detectSkeletonRigFromRoot');
    expect(preview).toContain('rigLabel: rig.label');
    const chrome = fs.readFileSync(
      path.join(SRC, 'editor/meshy/meshyPreviewChrome.jsx'),
      'utf8',
    );
    expect(chrome).toContain('<dt>Rig</dt>');
    expect(chrome).toContain("from './detectSkeletonRig.js'");
    const anim = fs.readFileSync(
      path.join(SRC, 'editor/animation/AnimationInspectorPanel.jsx'),
      'utf8',
    );
    expect(anim).toContain('animation.targetRig');
    expect(anim).toContain("from '../meshy/detectSkeletonRig.js'");
    const chars = fs.readFileSync(
      path.join(SRC, 'editor/characters/CharactersInspectorPanel.jsx'),
      'utf8',
    );
    expect(chars).toContain('characters.meshRig');
    expect(chars).toContain("from '../meshy/detectSkeletonRig.js'");
  });

  it('documents the rig readout', () => {
    expect(getHelpEntry('animation.targetRig')?.body).toMatch(/Mixamo/i);
    expect(getHelpEntry('characters.meshRig')?.body).toMatch(/Tripo native/i);
  });
});
