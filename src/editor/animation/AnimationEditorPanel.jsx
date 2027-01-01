import { useState } from 'react';
import { smoothLoopBlendWindowSec } from '../../animation/editAnimationClip.js';
import { scoreLoopSeam } from '../../animation/loopSeamScore.js';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { VeIcon } from '../videoEditor/VideoEditorIcons.jsx';
import { formatAnimTime } from './animTimeFormat.js';
import { AnimationScrubber } from './AnimationScrubber.jsx';
/**
 * Bottom Animation Editor pane: transport and clip-level edits
 * (marks / Match ends / Speed / Reverse / Strip root),
 * Okay / Stop commit for In–Out, scrubber marks, and loop-seam score.
 * Duplicate / Save As / Rename sit on the Motion Shop inspector action bar.
 * Weapon clips can record, replace, and delete keys at the playhead.
 */
export function AnimationEditorPanel({
  clip = null,
  busy = false,
  playing = false,
  loop = true,
  playhead = 0,
  duration = 0,
  trimIn = null,
  trimOut = null,
  onPlay = null,
  onPause = null,
  onStop = null,
  onLoopChange = null,
  onSeek = null,
  onStep = null,
  onSetTrimIn = null,
  onSetTrimOut = null,
  onClearTrim = null,
  onRecommendLoop = null,
  onApplyTrim = null,
  onSmoothLoop = null,
  onSpeed = null,
  onReverse = null,
  onStripRoot = null,
  keyTimes = null,
  canEditKeys = false,
  hasKeyAtPlayhead = false,
  onRecordKey = null,
  onDeleteKey = null,
  onDurationChange = null,
}) {
  const hasClip = Boolean(clip?.id);
  const dur = Math.max(0, Number(duration) || Number(clip?.duration) || 0);
  const time = Math.max(0, Math.min(Number(playhead) || 0, dur || Number.POSITIVE_INFINITY));
  const inMark = Number.isFinite(Number(trimIn)) ? Number(trimIn) : null;
  const outMark = Number.isFinite(Number(trimOut)) ? Number(trimOut) : null;
  const canTrim = hasClip
    && inMark != null
    && outMark != null
    && outMark > inMark + 1e-4;
  const rangeStart = canTrim ? inMark : 0;
  const rangeEnd = canTrim ? outMark : dur;
  const loopSpan = Math.max(0, rangeEnd - rangeStart);
  const blendMax = loopSpan > 1e-3 ? Math.min(0.75, loopSpan * 0.55) : 0.25;
  const blendMin = Math.min(1 / 30, blendMax);
  const blendStep = 0.001;
  const blendKey = `${clip?.id || ''}:${loopSpan.toFixed(3)}`;
  const [blendState, setBlendState] = useState({ key: '', value: 0 });
  const blendWindow = smoothLoopBlendWindowSec(
    loopSpan,
    blendState.key === blendKey ? blendState.value : null,
  );
  const speedKey = clip?.id || '';
  const [speedState, setSpeedState] = useState({ key: '', value: 1 });
  const speedRate = speedState.key === speedKey
    ? Math.max(0.25, Math.min(4, Number(speedState.value) || 1))
    : 1;

  const seam = hasClip && Array.isArray(clip?.tracks) && clip.tracks.length
    ? scoreLoopSeam(clip.tracks, dur, { start: inMark, end: outMark })
    : null;

  return (
    <section className="bb-animation-editor" aria-label="Animation editor">
      <header className="bb-animation-editor__toolbar">
        <span className="bb-animation-editor__title" {...helpProps('animation.editorPane')}>
          {hasClip ? clip.name : 'Animation Editor'}
        </span>
      </header>

      {!hasClip ? (
        <div className="bb-muted bb-animation-editor__empty">Select a clip to edit playback.</div>
      ) : (
        <>
          <div className="bb-animation-editor__transport" {...tutorialProps('animation.transport')}>
            <div className="bb-animation-editor__buttons" role="toolbar" aria-label="Clip transport">
              <button
                type="button"
                className="bb-anim-toolbtn"
                title={canTrim ? 'Go to In' : 'Go to start'}
                aria-label={canTrim ? 'Go to In' : 'Go to start'}
                disabled={busy}
                onClick={() => onSeek?.(rangeStart)}
                {...helpProps('animation.transport')}
              >
                <VeIcon name="toStart" />
              </button>
              <button
                type="button"
                className="bb-anim-toolbtn"
                title="Step back"
                aria-label="Step back"
                disabled={busy}
                onClick={() => onStep?.(-1 / 30)}
                {...helpProps('animation.transport')}
              >
                <VeIcon name="stepBack" />
              </button>
              <button
                type="button"
                className="bb-anim-toolbtn bb-anim-toolbtn--play"
                title={playing ? 'Pause' : 'Play'}
                aria-label={playing ? 'Pause' : 'Play'}
                disabled={busy}
                onClick={() => (playing ? onPause?.() : onPlay?.())}
                {...helpProps('animation.transport')}
              >
                <VeIcon name={playing ? 'pause' : 'play'} />
              </button>
              <button
                type="button"
                className="bb-anim-toolbtn"
                title="Stop"
                aria-label="Stop"
                disabled={busy}
                onClick={() => onStop?.()}
                {...helpProps('animation.transport')}
              >
                <VeIcon name="stop" />
              </button>
              <button
                type="button"
                className="bb-anim-toolbtn"
                title="Step forward"
                aria-label="Step forward"
                disabled={busy}
                onClick={() => onStep?.(1 / 30)}
                {...helpProps('animation.transport')}
              >
                <VeIcon name="stepForward" />
              </button>
              <button
                type="button"
                className="bb-anim-toolbtn"
                title={canTrim ? 'Go to Out' : 'Go to end'}
                aria-label={canTrim ? 'Go to Out' : 'Go to end'}
                disabled={busy || !(rangeEnd > 0 || canTrim)}
                onClick={() => onSeek?.(rangeEnd)}
                {...helpProps('animation.transport')}
              >
                <VeIcon name="toEnd" />
              </button>
              <label
                className="bb-toolbar-field bb-animation-editor__loop"
                {...helpProps('animation.loop')}
              >
                <input
                  type="checkbox"
                  checked={Boolean(loop)}
                  disabled={busy}
                  onChange={(e) => onLoopChange?.(e.target.checked)}
                />
                <span>Loop</span>
              </label>
            </div>
            <AnimationScrubber
              duration={dur}
              playhead={time}
              loop={loop}
              trimIn={inMark}
              trimOut={outMark}
              seam={seam}
              busy={busy}
              onSeek={onSeek}
              onTrimInChange={onSetTrimIn}
              onTrimOutChange={onSetTrimOut}
              keyTimes={keyTimes}
            />
          </div>

          <div className="bb-animation-editor__tools" aria-label="Clip edit tools">
            <div className="bb-animation-editor__tools-main">
              {canEditKeys && (
                <div
                  className="bb-animation-editor__tools-group"
                  role="toolbar"
                  aria-label="Weapon keys"
                >
                  <button
                    type="button"
                    className="bb-btn bb-btn--small"
                    disabled={busy}
                    onClick={() => onRecordKey?.()}
                    {...helpProps('animation.recordKey')}
                  >
                    {hasKeyAtPlayhead ? 'Replace key' : 'Record key'}
                  </button>
                  <button
                    type="button"
                    className="bb-btn bb-btn--small"
                    disabled={busy || !hasKeyAtPlayhead}
                    onClick={() => onDeleteKey?.()}
                    {...helpProps('animation.deleteKey')}
                  >
                    Delete key
                  </button>
                  <label
                    className="bb-animation-editor__blend"
                    {...helpProps('animation.clipDuration')}
                  >
                    <span className="bb-muted">Duration (s)</span>
                    <ScrubNumberInput
                      className="bb-input bb-animation-editor__blend-input"
                      min={0}
                      step={0.01}
                      value={dur}
                      disabled={busy || !hasClip}
                      aria-label="Clip duration"
                      onChange={(v) => onDurationChange?.(Number(v) || 0)}
                    />
                  </label>
                </div>
              )}
              <div
                className="bb-animation-editor__tools-group"
                role="toolbar"
                aria-label="Loop marks"
              >
                <button
                  type="button"
                  className="bb-btn bb-btn--small"
                  disabled={busy}
                  onClick={() => onSetTrimIn?.(time)}
                  {...helpProps('animation.trimIn')}
                >
                  Set In
                </button>
                <button
                  type="button"
                  className="bb-btn bb-btn--small"
                  disabled={busy}
                  onClick={() => onSetTrimOut?.(time)}
                  {...helpProps('animation.trimOut')}
                >
                  Set Out
                </button>
                <button
                  type="button"
                  className="bb-btn bb-btn--small"
                  disabled={busy || !hasClip || !Array.isArray(clip?.tracks) || !clip.tracks.length}
                  onClick={() => onRecommendLoop?.()}
                  {...helpProps('animation.recommendLoop')}
                >
                  Recommend
                </button>
                <span className="bb-muted bb-animation-editor__trim-marks">
                  In {inMark == null ? '—' : formatAnimTime(inMark)}
                  {' · '}
                  Out {outMark == null ? '—' : formatAnimTime(outMark)}
                </span>
              </div>
              <div
                className="bb-animation-editor__tools-group"
                role="toolbar"
                aria-label="Loop polish"
              >
                <label
                  className="bb-animation-editor__blend"
                  {...helpProps('animation.smoothLoopWindow')}
                >
                  <span className="bb-muted">Blend (s)</span>
                  <ScrubNumberInput
                    className="bb-input bb-animation-editor__blend-input"
                    min={blendMin}
                    max={Math.max(blendMin, blendMax)}
                    step={blendStep}
                    value={Math.max(blendMin, Math.min(blendMax, blendWindow))}
                    disabled={busy || !hasClip || !(loopSpan > 1e-3)}
                    aria-label="Smooth loop blend window"
                    onChange={(v) => {
                      setBlendState({ key: blendKey, value: Number(v) || blendMin });
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="bb-btn bb-btn--small"
                  disabled={busy || !hasClip || !Array.isArray(clip?.tracks) || !clip.tracks.length}
                  onClick={() => onSmoothLoop?.(blendWindow)}
                  {...helpProps('animation.smoothLoop')}
                >
                  Match ends
                </button>
              </div>
              <div
                className="bb-animation-editor__tools-group"
                role="toolbar"
                aria-label="Clip edits"
              >
                <label
                  className="bb-animation-editor__blend"
                  {...helpProps('animation.speedRate')}
                >
                  <span className="bb-muted">Speed (×)</span>
                  <ScrubNumberInput
                    className="bb-input bb-animation-editor__blend-input"
                    min={0.25}
                    max={4}
                    step={0.05}
                    value={speedRate}
                    disabled={busy || !hasClip}
                    aria-label="Clip speed rate"
                    onChange={(v) => {
                      setSpeedState({ key: speedKey, value: Number(v) || 1 });
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="bb-btn bb-btn--small"
                  disabled={busy || !hasClip || Math.abs(speedRate - 1) < 1e-6}
                  onClick={() => onSpeed?.(speedRate)}
                  {...helpProps('animation.speed')}
                >
                  Apply
                </button>
                <button
                  type="button"
                  className="bb-btn bb-btn--small"
                  disabled={busy}
                  onClick={() => onReverse?.()}
                  {...helpProps('animation.reverse')}
                >
                  Reverse
                </button>
                <button
                  type="button"
                  className="bb-btn bb-btn--small"
                  disabled={busy}
                  onClick={() => onStripRoot?.()}
                  {...helpProps('animation.stripRoot')}
                >
                  Strip root
                </button>
              </div>
            </div>
            <div
              className="bb-animation-editor__tools-commit"
              role="group"
              aria-label="Commit marks"
            >
              <button
                type="button"
                className="bb-btn bb-btn--small"
                disabled={busy || (inMark == null && outMark == null)}
                onClick={() => onClearTrim?.()}
                {...helpProps('animation.clearTrim')}
              >
                Stop
              </button>
              <button
                type="button"
                className="bb-btn bb-btn--small bb-btn--primary"
                disabled={busy || !canTrim}
                onClick={() => onApplyTrim?.()}
                {...helpProps('animation.applyTrim')}
              >
                Okay
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
