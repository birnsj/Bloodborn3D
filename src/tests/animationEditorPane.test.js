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
    expect(ws).toContain('bb-animation__center');
    expect(ws).toContain('bb-animation__split');
    expect(ws).toContain('bb-animation__bottom');
    expect(ws).not.toContain('bb-animation__top');
    expect(ws).toContain('bloodbound.animation.editorSplit.v1');
    expect(ws).toContain('playbackControlled={libraryControlled}');
    expect(ws).toContain('playbackRange={libraryControlled ? playbackRange : null}');
    expect(ws).toContain('onPlaybackPlayingChange');
    expect(ws).toContain('onDuplicate');
    expect(ws).toContain('onSaveAs');
    expect(ws).toContain('cloneSelectedClip');
    expect(ws).toContain('createAnimation');
    expect(ws).toContain('editAnimationClipTracks');
    expect(ws).toContain('applySavedClipEdit');
    expect(ws).toContain('useTrimMarks');
    expect(ws).toContain('Save loop region');
    expect(ws).toContain('onApplyTrim');
    expect(ws).toContain('onRecommendLoop');
    expect(ws).toContain('recommendLoopPoints');
    expect(ws).toContain('onSmoothLoop');
    expect(ws).toContain("'smoothLoop'");
    expect(ws).toContain('smoothLoopBlendWindowSec');
    expect(ws).toContain('windowSec');
    expect(ws).toContain('onStripRoot');
    expect(ws).toContain('setAnimationTargetKind');
    expect(ws).toContain('targetKind === \'weapon\'');
    expect(ws).toContain('stagedWeapon');
    expect(ws).toContain('onRecordKey');
    expect(ws).toContain('clipCopyAssetIds');
    expect(ws).toContain('useDraftUndoHotkey');
    expect(ws).toContain('useDraftSaveHotkey');
    expect(ws).not.toContain('characterId: source.characterId || targetCharacter');
  });

  it('exposes controlled playback hooks on MeshyModelPreview', () => {
    const preview = readSrc('editor/meshy/MeshyModelPreview.jsx');
    expect(preview).toContain('playbackControlled');
    expect(preview).toContain('playbackPlaying');
    expect(preview).toContain('playbackLoop');
    expect(preview).toContain('playbackRange');
    expect(preview).toContain('playbackSeek');
    expect(preview).toContain('onPlaybackTime');
    expect(preview).toContain('onPlaybackPlayingChange');
    expect(preview).toContain('enforcePlaybackRange');
    expect(preview).toContain('_bbSeekPlayback');
    expect(preview).toContain('_bbSetPlaybackPlaying');
    expect(preview).toContain('_bbSetPlaybackRange');
    expect(preview).toContain('_bbPlayback');
  });

  it('AnimationEditorPanel has transport and clip actions', () => {
    const panel = readSrc('editor/animation/AnimationEditorPanel.jsx');
    expect(panel).not.toContain('SAVE_AS_LABEL');
    expect(panel).toContain('Loop');
    expect(panel).toContain('VeIcon');
    expect(panel).toContain("'play'");
    expect(panel).toContain('name="stop"');
    expect(panel).toContain('bb-anim-toolbtn');
    expect(panel).toContain('animation.editorPane');
    expect(panel).toContain('animation.transport');
    expect(panel).toContain('animation.loop');
    const inspector = readSrc('editor/animation/AnimationInspectorPanel.jsx');
    expect(inspector).toContain('Duplicate');
    expect(inspector).toContain('SAVE_AS_LABEL');
    expect(inspector).toContain('Rename');
    expect(inspector).toContain('animation.duplicate');
    expect(inspector).toContain('animation.saveAs');
    expect(inspector).toContain('animation.rename');
    expect(inspector).toContain('animation.targetKind');
    expect(inspector).toContain('animation.targetWeapon');
    expect(inspector).toContain('label: \'Save\'');
    expect(inspector).toContain('label: \'New\'');
    expect(panel).toContain('Record key');
    expect(panel).toContain('Delete key');
    expect(panel).toContain('animation.recordKey');
    expect(panel).toContain('Set In');
    expect(panel).toContain('Set Out');
    expect(panel).toContain('Okay');
    expect(panel).toContain('Stop');
    expect(panel).toContain('Recommend');
    expect(panel).toContain('Match ends');
    expect(panel).toContain('bb-animation-editor__tools-group');
    expect(panel).toContain('bb-animation-editor__tools-commit');
    expect(panel).toContain('bb-btn--primary');
    expect(panel).toContain('bb-animation-editor__blend');
    expect(panel).toContain('ScrubNumberInput');
    expect(panel).not.toMatch(/type="range"/);
    expect(panel).toContain('animation.smoothLoopWindow');
    expect(panel).toMatch(/>\s*Apply\s*</);
    expect(panel).toContain('animation.speedRate');
    expect(panel).toContain('Clip speed rate');
    expect(panel).toContain('Reverse');
    expect(panel).toContain('Strip root');
    expect(panel).toContain('animation.applyTrim');
    expect(panel).toContain('animation.clearTrim');
    expect(panel).toContain('animation.recommendLoop');
    expect(panel).toContain('animation.smoothLoop');
    expect(panel).toContain('animation.speed');
    expect(panel).toContain('animation.reverse');
    expect(panel).toContain('animation.stripRoot');
    expect(panel).toContain('AnimationScrubber');
    expect(panel).toContain('scoreLoopSeam');
    const scrubber = readSrc('editor/animation/AnimationScrubber.jsx');
    expect(scrubber).toContain('Clip scrubber');
    expect(scrubber).toContain('bb-animation-editor__scrub-flag');
    expect(scrubber).toContain('bb-animation-editor__scrub-tick');
    expect(scrubber).toContain('bb-animation-editor__scrub-ruler');
    expect(scrubber).toContain('is-loop');
    expect(scrubber).toContain('is-in');
    expect(scrubber).toContain('is-out');
    expect(scrubber).toContain('animation.loopSeam');
    expect(scrubber).toContain('animation.scrubMarks');
    expect(scrubber).toContain('seam-pill');
    expect(scrubber).toContain('onTrimInChange');
    expect(scrubber).toContain('is-draggable');
    expect(scrubber).toContain('startMarkDrag');
    expect(panel).toContain('onTrimInChange={onSetTrimIn}');
    expect(panel).toContain('onTrimOutChange={onSetTrimOut}');


    const icons = readSrc('editor/videoEditor/VideoEditorIcons.jsx');
    expect(icons).toContain('stop:');
  });

  it('documents editor help ids', () => {
    expect(getHelpEntry('animation.editorPane')?.title).toBe('Animation Editor');
    expect(getHelpEntry('animation.transport')?.body).toMatch(/scrub/i);
    expect(getHelpEntry('animation.duplicate')?.body).toMatch(/copy/i);
    expect(getHelpEntry('animation.saveAs')?.body).toMatch(/In and Out|region|crop/i);
    expect(getHelpEntry('animation.rename')?.body).toMatch(/Renames/i);
    expect(getHelpEntry('animation.loop')?.body).toMatch(/repeats/i);
    expect(getHelpEntry('animation.applyTrim')?.body).toMatch(/In–Out|In-Out|marks/i);
    expect(getHelpEntry('animation.recommendLoop')?.body).toMatch(/frame-match|marks|pose/i);
    expect(getHelpEntry('animation.smoothLoop')?.title).toBe('Match ends');
    expect(getHelpEntry('animation.smoothLoop')?.body).toMatch(/Out|In|Match/i);
    expect(getHelpEntry('animation.smoothLoopWindow')?.body).toMatch(/dense|frames|before Out|morph/i);
    expect(getHelpEntry('animation.scrubMarks')?.body).toMatch(/[Dd]rag/);
    expect(getHelpEntry('animation.speedRate')?.body).toMatch(/0\.25|rate/i);
    expect(getHelpEntry('animation.speedRate')?.tips).toMatch(/Drag the number sideways/);
    expect(getHelpEntry('animation.smoothLoopWindow')?.tips).toMatch(/Drag the number sideways/);
    expect(getHelpEntry('animation.speed')?.body).toMatch(/[Bb]ake|Speed rate|times/i);
    expect(getHelpEntry('animation.reverse')?.body).toMatch(/Reverse/i);
    expect(getHelpEntry('animation.stripRoot')?.body).toMatch(/Hips|root/i);
    expect(getHelpEntry('animation.scrubMarks')?.body).toMatch(/In|Out|loop/i);
    expect(getHelpEntry('animation.loopSeam')?.body).toMatch(/Good|Fair|Poor|seam/i);
    expect(getHelpEntry('animation.meshyAutoRig')?.title).toBe('Meshy Auto-rig');
    expect(getHelpEntry('animation.meshyAutoRig')?.body).toMatch(/meshyRigTaskId|task id|Text-to-Motion/i);
    expect(getHelpEntry('animation.plantFeet')?.title).toBe('Plant feet');
    expect(getHelpEntry('animation.plantFeet')?.body).toMatch(/CCD|ground|feet/i);
    expect(getHelpEntry('animation.plantHands')?.title).toBe('Plant hands');
    expect(getHelpEntry('animation.lookAt')?.title).toBe('Look at camera');
    expect(getHelpEntry('animation.plantFeetBlend')?.body).toMatch(/strength|CCD|pose/i);
    expect(getHelpEntry('animation.plantHandsBlend')?.title).toBe('Hands strength');
    expect(getHelpEntry('animation.lookAtBlend')?.title).toBe('Look-at strength');
    expect(getHelpEntry('animation.plantFloorOffset')?.body).toMatch(/slider|Floor|plant/i);
    expect(getHelpEntry('workspace.animation')?.body).toMatch(/Animation Editor/);
    expect(getHelpEntry('animation.targetKind')?.title).toBe('Target');
    expect(getHelpEntry('animation.recordKey')?.body).toMatch(/playhead/i);
    expect(getHelpEntry('animation.newWeaponClip')?.title).toBe('New');
  });
});

