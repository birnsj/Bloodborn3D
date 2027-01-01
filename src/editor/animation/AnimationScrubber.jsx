import { useRef, useState } from 'react';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { formatAnimTime } from './animTimeFormat.js';

function pct(time, duration) {
  if (!(duration > 0) || !Number.isFinite(time)) return 0;
  return Math.max(0, Math.min(100, (time / duration) * 100));
}

function clientXToTime(clientX, el, duration) {
  if (!el || !(duration > 0)) return 0;
  const rect = el.getBoundingClientRect();
  if (!(rect.width > 0)) return 0;
  const u = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  return u * duration;
}

/**
 * Clip scrubber with a visible mark ruler (loop ends + In/Out), band, and seam readout.
 * In/Out flags are draggable when onTrimInChange / onTrimOutChange are provided.
 */
export function AnimationScrubber({
  duration = 0,
  playhead = 0,
  loop = false,
  trimIn = null,
  trimOut = null,
  seam = null,
  busy = false,
  onSeek = null,
  onTrimInChange = null,
  onTrimOutChange = null,
  keyTimes = null,
}) {
  const dur = Math.max(0, Number(duration) || 0);
  const time = Math.max(0, Math.min(Number(playhead) || 0, dur || Number.POSITIVE_INFINITY));
  const inMark = Number.isFinite(Number(trimIn)) ? Number(trimIn) : null;
  const outMark = Number.isFinite(Number(trimOut)) ? Number(trimOut) : null;
  const hasBand = inMark != null && outMark != null && outMark > inMark + 1e-4;
  const showLoopEnds = Boolean(loop) && dur > 0;
  const canDragIn = Boolean(onTrimInChange) && !busy && dur > 0 && inMark != null;
  const canDragOut = Boolean(onTrimOutChange) && !busy && dur > 0 && outMark != null;

  const railRef = useRef(null);
  const [dragging, setDragging] = useState(null); // 'in' | 'out' | null

  const bandLeft = hasBand ? pct(inMark, dur) : (showLoopEnds ? 0 : null);
  const bandWidth = hasBand
    ? pct(outMark, dur) - pct(inMark, dur)
    : (showLoopEnds ? 100 : null);

  const startMarkDrag = (which, event) => {
    if (busy || !(dur > 0)) return;
    if (which === 'in' && !canDragIn) return;
    if (which === 'out' && !canDragOut) return;
    event.preventDefault();
    event.stopPropagation();
    const target = event.currentTarget;
    setDragging(which);
    try {
      target.setPointerCapture?.(event.pointerId);
    } catch { /* ignore */ }

    const applyAt = (clientX) => {
      const rail = railRef.current;
      let next = clientXToTime(clientX, rail, dur);
      // Keep a tiny gap so In/Out cannot cross.
      if (which === 'in') {
        const maxIn = outMark != null ? Math.max(0, outMark - 0.001) : dur;
        next = Math.max(0, Math.min(maxIn, next));
        onTrimInChange?.(next);
        onSeek?.(next);
      } else {
        const minOut = inMark != null ? Math.min(dur, inMark + 0.001) : 0;
        next = Math.max(minOut, Math.min(dur, next));
        onTrimOutChange?.(next);
        onSeek?.(next);
      }
    };

    applyAt(event.clientX);

    const onMove = (ev) => applyAt(ev.clientX);
    const onUp = (ev) => {
      try {
        target.releasePointerCapture?.(ev.pointerId);
      } catch { /* ignore */ }
      setDragging(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  return (
    <div className="bb-animation-editor__scrub-block">
      <div className="bb-animation-editor__scrub">
        <div
          className="bb-animation-editor__scrub-stack"
          {...helpProps('animation.scrubMarks')}
        >
          <div className="bb-animation-editor__scrub-ruler" aria-hidden="true">
            {showLoopEnds && (
              <>
                <span
                  className="bb-animation-editor__scrub-flag is-loop"
                  style={{ left: '0%' }}
                  title={`Loop start · ${formatAnimTime(0)}`}
                >
                  <span className="bb-animation-editor__scrub-flag-stem" />
                  <span className="bb-animation-editor__scrub-flag-label">L</span>
                </span>
                <span
                  className="bb-animation-editor__scrub-flag is-loop"
                  style={{ left: '100%' }}
                  title={`Loop end · ${formatAnimTime(dur)}`}
                >
                  <span className="bb-animation-editor__scrub-flag-stem" />
                  <span className="bb-animation-editor__scrub-flag-label">L</span>
                </span>
              </>
            )}
            {inMark != null && dur > 0 && (
              <span
                className={`bb-animation-editor__scrub-flag is-in${canDragIn ? ' is-draggable' : ''}${dragging === 'in' ? ' is-dragging' : ''}`}
                style={{ left: `${pct(inMark, dur)}%` }}
                title={canDragIn
                  ? `In · ${formatAnimTime(inMark)} — drag to move`
                  : `In · ${formatAnimTime(inMark)}`}
                role={canDragIn ? 'slider' : undefined}
                aria-label={canDragIn ? 'In mark' : undefined}
                aria-valuemin={0}
                aria-valuemax={dur}
                aria-valuenow={canDragIn ? inMark : undefined}
                tabIndex={canDragIn ? 0 : undefined}
                onPointerDown={canDragIn ? (e) => startMarkDrag('in', e) : undefined}
              >
                <span className="bb-animation-editor__scrub-flag-stem" />
                <span className="bb-animation-editor__scrub-flag-label">In</span>
              </span>
            )}
            {outMark != null && dur > 0 && (
              <span
                className={`bb-animation-editor__scrub-flag is-out${canDragOut ? ' is-draggable' : ''}${dragging === 'out' ? ' is-dragging' : ''}`}
                style={{ left: `${pct(outMark, dur)}%` }}
                title={canDragOut
                  ? `Out · ${formatAnimTime(outMark)} — drag to move`
                  : `Out · ${formatAnimTime(outMark)}`}
                role={canDragOut ? 'slider' : undefined}
                aria-label={canDragOut ? 'Out mark' : undefined}
                aria-valuemin={0}
                aria-valuemax={dur}
                aria-valuenow={canDragOut ? outMark : undefined}
                tabIndex={canDragOut ? 0 : undefined}
                onPointerDown={canDragOut ? (e) => startMarkDrag('out', e) : undefined}
              >
                <span className="bb-animation-editor__scrub-flag-stem" />
                <span className="bb-animation-editor__scrub-flag-label">Out</span>
              </span>
            )}
          </div>

          <div className="bb-animation-editor__scrub-track" ref={railRef}>
            <div className="bb-animation-editor__scrub-rail" aria-hidden="true" />
            {bandLeft != null && bandWidth != null && bandWidth > 0 && (
              <div
                className={`bb-animation-editor__scrub-band${hasBand ? ' is-trim' : ' is-loop'}`}
                style={{ left: `${bandLeft}%`, width: `${bandWidth}%` }}
                aria-hidden="true"
              />
            )}
            {showLoopEnds && (
              <>
                <span className="bb-animation-editor__scrub-tick is-loop" style={{ left: '0%' }} />
                <span className="bb-animation-editor__scrub-tick is-loop" style={{ left: '100%' }} />
              </>
            )}
            {inMark != null && dur > 0 && (
              <span
                className={`bb-animation-editor__scrub-tick is-in${canDragIn ? ' is-draggable' : ''}${dragging === 'in' ? ' is-dragging' : ''}`}
                style={{ left: `${pct(inMark, dur)}%` }}
                onPointerDown={canDragIn ? (e) => startMarkDrag('in', e) : undefined}
              />
            )}
            {outMark != null && dur > 0 && (
              <span
                className={`bb-animation-editor__scrub-tick is-out${canDragOut ? ' is-draggable' : ''}${dragging === 'out' ? ' is-dragging' : ''}`}
                style={{ left: `${pct(outMark, dur)}%` }}
                onPointerDown={canDragOut ? (e) => startMarkDrag('out', e) : undefined}
              />
            )}
            {(Array.isArray(keyTimes) ? keyTimes : []).map((keyTime) => (
              <span
                key={`key-${keyTime}`}
                className="bb-animation-editor__scrub-tick is-key"
                style={{ left: `${pct(keyTime, dur)}%` }}
                title={`Key · ${formatAnimTime(keyTime)}`}
              />
            ))}
            <input
              type="range"
              min={0}
              max={dur > 0 ? dur : 1}
              step={0.001}
              value={dur > 0 ? time : 0}
              disabled={busy || !(dur > 0) || Boolean(dragging)}
              onChange={(e) => onSeek?.(Number(e.target.value))}
              aria-label="Clip scrubber"
            />
          </div>
        </div>
        <span className="bb-animation-editor__time bb-muted">
          {formatAnimTime(time)} / {formatAnimTime(dur)}
        </span>
      </div>
      {seam && (
        <div
          className={`bb-animation-editor__seam is-${seam.grade || 'unknown'}`}
          {...helpProps('animation.loopSeam')}
        >
          <span className="bb-animation-editor__seam-pill">{seam.label}</span>
          {Number.isFinite(seam.score) && (
            <span className="bb-muted bb-animation-editor__seam-score">
              {seam.score.toFixed(3)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
