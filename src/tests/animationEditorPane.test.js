import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getHelpEntry } from '../ui/hoverHelp/helpContent.js';
import { formatAnimTime } from '../editor/animation/animTimeFormat.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readSrc(rel) {
  return fs.readFileSync(path.join(SRC, rel), 'utf8');
}

describe('animation editor pane', () => {
  it('formats transport time as m:ss.cc', () => {
    expect(formatAnimTime(0)).toBe('0:00.00');
    expect(formatAnimTime(2.97)).toBe('0:02.97');
    expect(formatAnimTime(65.5)).toBe('1:05.50');
  });

  it('wires a resizable bottom editor into AnimationWorkspace', () => {
    const ws = readSrc('editor/animation/AnimationWorkspace.jsx');
    expect(ws).toContain("from './AnimationEditorPanel.jsx'");
    expect(ws).toContain('bb-animation__top');
    expect(ws).toContain('bb-animation__split');
    expect(ws).toContain('bb-animation__bottom');
    expect(ws).toContain('bloodbound.animation.editorSplit.v1');
    expect(ws).toContain('playbackControlled={libraryControlled}');
    expect(ws).toContain('onDuplicate');
    expect(ws).toContain('onSaveAs');
    expect(ws).toContain('cloneSelectedClip');
    expect(ws).toContain('createAnimation');
  });

  it('exposes controlled playback hooks on MeshyModelPreview', () => {
    const preview = readSrc('editor/meshy/MeshyModelPreview.jsx');
    expect(preview).toContain('playbackControlled');
    expect(preview).toContain('playbackPlaying');
    expect(preview).toContain('playbackLoop');
    expect(preview).toContain('playbackSeek');
    expect(preview).toContain('onPlaybackTime');
    expect(preview).toContain('_bbSeekPlayback');
    expect(preview).toContain('_bbSetPlaybackPlaying');
    expect(preview).toContain('_bbPlayback');
  });

  it('AnimationEditorPanel has transport and clip actions', () => {
    const panel = readSrc('editor/animation/AnimationEditorPanel.jsx');
    expect(panel).toContain('Duplicate');
    expect(panel).toContain('Save as');
    expect(panel).toContain('Rename');
    expect(panel).toContain('Loop');
    expect(panel).toContain('Clip scrubber');
    expect(panel).toContain('VeIcon');
    expect(panel).toContain("'play'");
    expect(panel).toContain('name="stop"');
    expect(panel).toContain('bb-anim-toolbtn');
    expect(panel).toContain('animation.editorPane');
    expect(panel).toContain('animation.transport');
    expect(panel).toContain('animation.duplicate');
    expect(panel).toContain('animation.saveAs');
    expect(panel).toContain('animation.rename');
    expect(panel).toContain('animation.loop');
    const icons = readSrc('editor/videoEditor/VideoEditorIcons.jsx');
    expect(icons).toContain('stop:');
  });

  it('documents editor help ids', () => {
    expect(getHelpEntry('animation.editorPane')?.title).toBe('Animation Editor');
    expect(getHelpEntry('animation.transport')?.body).toMatch(/scrub/i);
    expect(getHelpEntry('animation.duplicate')?.body).toMatch(/copy/i);
    expect(getHelpEntry('animation.saveAs')?.body).toMatch(/new library clip/i);
    expect(getHelpEntry('animation.rename')?.body).toMatch(/Renames/i);
    expect(getHelpEntry('animation.loop')?.body).toMatch(/repeats/i);
    expect(getHelpEntry('workspace.animation')?.body).toMatch(/bottom Animation Editor/);
  });
});

