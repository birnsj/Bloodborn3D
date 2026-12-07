import { memo } from 'react';
import { clipDuration, clipEnd, transitionHalves, TRANSITION_LABELS } from '../../core/videoSequence.js';
import { TRACK_HEIGHT } from './timelineGeometry.js';

/** Dragging a source from the bin carries its asset id under this type. */
export const SOURCE_DRAG_TYPE = 'application/x-bloodbound-video-source';

function clipLabel(clip, names) {
  return clip.name || names[clip.assetId] || clip.assetId;
}

function Clip({ clip, ppf, selected, missing, locked, names, onPointerDown }) {
  const width = Math.max(2, clipDuration(clip) * ppf - 1);
  const speed = clip.speed !== 1 ? `${Number(clip.speed.toFixed(2))}×` : '';
  return (
    <div
      className={[
        'bb-ve-clip',
        `bb-ve-clip--${clip.media || 'video'}`,
        selected ? 'is-selected' : '',
        missing ? 'is-missing' : '',
        locked ? 'is-locked' : '',
      ].filter(Boolean).join(' ')}
      style={{ left: clip.startFrame * ppf, width }}
      data-clip-id={clip.id}
      onPointerDown={onPointerDown}
    >
      {clip.fadeInFrames > 0 ? <span className="bb-ve-clip__fade bb-ve-clip__fade--in" style={{ width: clip.fadeInFrames * ppf }} /> : null}
      {clip.fadeOutFrames > 0 ? <span className="bb-ve-clip__fade bb-ve-clip__fade--out" style={{ width: clip.fadeOutFrames * ppf }} /> : null}
      <span className="bb-ve-clip__label">
        {missing ? 'Missing: ' : ''}{clipLabel(clip, names)}
        {speed ? <em>{speed}</em> : null}
      </span>
    </div>
  );
}

/** One track's lane. Memoised so a moving playhead does not re-render every clip. */
function TimelineTrackImpl({
  track, ppf, selectionKey, names, missing, registerLane, onClipPointerDown, onLaneDrop, onLaneDragOver,
  onLanePointerDown, children,
}) {
  const selected = new Set(selectionKey ? selectionKey.split(',') : []);
  return (
    <div
      className={`bb-ve-lane bb-ve-lane--${track.kind}${track.locked ? ' is-locked' : ''}`}
      style={{ height: TRACK_HEIGHT[track.kind] }}
      ref={(el) => registerLane(track.id, el)}
      data-track-id={track.id}
      onDrop={(e) => onLaneDrop(e, track)}
      onDragOver={(e) => onLaneDragOver(e, track)}
      onPointerDown={(e) => onLanePointerDown(e, track)}
    >
      {track.clips.map((clip, i) => {
        const prev = i > 0 ? track.clips[i - 1] : null;
        const tr = clip.transitionIn;
        const transitionBox = tr && prev && clipEnd(prev) === clip.startFrame ? (
          <div
            key={`${clip.id}-t`}
            className={`bb-ve-transition bb-ve-transition--${tr.type}`}
            title={`${TRANSITION_LABELS[tr.type]} · ${tr.frames} frames`}
            style={{
              left: (clip.startFrame - transitionHalves(tr.frames).before) * ppf,
              width: Math.max(4, tr.frames * ppf),
            }}
          />
        ) : null;
        return [
          <Clip
            key={clip.id}
            clip={clip}
            ppf={ppf}
            names={names}
            selected={selected.has(clip.id)}
            missing={missing.has(clip.assetId)}
            locked={track.locked}
            onPointerDown={(e) => onClipPointerDown(e, track, clip)}
          />,
          transitionBox,
        ];
      })}
      {children}
    </div>
  );
}

export const TimelineTrack = memo(TimelineTrackImpl);
