import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { VeIcon } from '../videoEditor/VideoEditorIcons.jsx';
import { formatAnimTime } from './animTimeFormat.js';

/**
 * Bottom Animation Editor pane (clip-level v1): transport + Duplicate / Save as / Rename.
 * No keyframe / track editing in this pass.
 */
export function AnimationEditorPanel({
  clip = null,
  busy = false,
  playing = false,
  loop = true,
  playhead = 0,
  duration = 0,
  onPlay = null,
  onPause = null,
  onStop = null,
  onLoopChange = null,
  onSeek = null,
  onStep = null,
  onDuplicate = null,
  onSaveAs = null,
  onRename = null,
}) {
  const hasClip = Boolean(clip?.id);
  const dur = Math.max(0, Number(duration) || Number(clip?.duration) || 0);
  const time = Math.max(0, Math.min(Number(playhead) || 0, dur || Number.POSITIVE_INFINITY));

  return (
    <section className="bb-animation-editor" aria-label="Animation editor">
      <header className="bb-animation-editor__toolbar">
        <span className="bb-animation-editor__title" {...helpProps('animation.editorPane')}>
          {hasClip ? clip.name : 'Animation Editor'}
        </span>
        <div className="bb-animation-editor__actions">
          <button
            type="button"
            className="bb-btn"
            disabled={!hasClip || busy}
            onClick={() => onDuplicate?.()}
            {...helpProps('animation.duplicate')}
          >
            Duplicate
          </button>
          <button
            type="button"
            className="bb-btn"
            disabled={!hasClip || busy}
            onClick={() => onSaveAs?.()}
            {...helpProps('animation.saveAs')}
          >
            Save as…
          </button>
          <button
            type="button"
            className="bb-btn"
            disabled={!hasClip || busy}
            onClick={() => onRename?.()}
            {...helpProps('animation.rename')}
          >
            Rename…
          </button>
        </div>
      </header>

      {!hasClip ? (
        <div className="bb-muted bb-animation-editor__empty">Select a clip to edit playback.</div>
      ) : (
        <div className="bb-animation-editor__transport" {...helpProps('animation.transport')}>
          <div className="bb-animation-editor__buttons" role="toolbar" aria-label="Clip transport">
            <button
              type="button"
              className="bb-anim-toolbtn"
              title="Go to start"
              aria-label="Go to start"
              disabled={busy}
              onClick={() => onSeek?.(0)}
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
              title="Go to end"
              aria-label="Go to end"
              disabled={busy || !(dur > 0)}
              onClick={() => onSeek?.(dur)}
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
          <div className="bb-animation-editor__scrub">
            <input
              type="range"
              min={0}
              max={dur > 0 ? dur : 1}
              step={0.001}
              value={dur > 0 ? time : 0}
              disabled={busy || !(dur > 0)}
              onChange={(e) => onSeek?.(Number(e.target.value))}
              aria-label="Clip scrubber"
            />
            <span className="bb-animation-editor__time bb-muted">
              {formatAnimTime(time)} / {formatAnimTime(dur)}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
