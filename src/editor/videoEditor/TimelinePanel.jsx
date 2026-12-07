import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { framesToTimecode, clipsForward } from '../../core/videoSequence.js';
import { addTrackTo, removeTrack, splitAtFrame, splitClipAt } from '../../core/videoSequenceEdit.js';
import { findAsset } from '../../assets/AssetRegistry.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { VeIcon } from './VideoEditorIcons.jsx';
import { SOURCE_DRAG_TYPE, TimelineTrack } from './TimelineTrack.jsx';
import { beginClipGesture } from './timelineGestures.js';
import {
  HEADER_WIDTH,
  RULER_HEIGHT,
  TRACK_HEIGHT,
  contentFrames,
  hitZone,
  rulerTicks,
  snapFrame,
  snapPoints,
} from './timelineGeometry.js';
import {
  pause,
  placeSource,
  redo,
  runEdit,
  setTargetTrack,
  splitAtPlayhead,
  toggleSnap,
  toggleTrackFlag,
  undo,
  zoomBy,
  zoomToFit,
} from './videoEditorActions.js';
import {
  TOOLS,
  clampZoom,
  selectClips,
  sequenceDoc,
  setPlayhead,
  setTool,
  setVideoEditorUi,
  toggleClipSelected,
  useVideoEditor,
} from './videoEditorStore.js';

const toolHelpId = (toolId) => `videoEditor.tool.${toolId}`;

/**
 * Multi-track timeline: tools, ruler, track headers, clips, playhead, snapping and drops from
 * the source bin. All edits go through the sequence document (see videoEditorActions.js).
 */
export function TimelinePanel({ registry }) {
  const st = useVideoEditor();
  const { seq, ui, selection, duration } = st;
  const ppf = ui.pxPerFrame;

  const scrollRef = useRef(null);
  const laneRefs = useRef(new Map());
  const [viewWidth, setViewWidth] = useState(800);

  // Latest state for handlers that must stay referentially stable (the lanes are memoised).
  const latest = useRef({ ...st, registryRef: registry });
  useLayoutEffect(() => {
    latest.current = { ...st, registryRef: registry };
  });

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setViewWidth(el.clientWidth));
    ro.observe(el);
    setViewWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const rows = useMemo(() => [
    ...seq.tracks.filter((t) => t.kind === 'video').reverse(),
    ...seq.tracks.filter((t) => t.kind === 'audio'),
  ], [seq.tracks]);

  const names = useMemo(() => {
    const map = {};
    for (const a of registry?.assets || []) map[a.id] = a.name;
    return map;
  }, [registry]);
  const missing = useMemo(() => {
    const out = new Set();
    for (const t of seq.tracks) for (const c of t.clips) if (!findAsset(registry, c.assetId)) out.add(c.assetId);
    return out;
  }, [seq.tracks, registry]);

  const viewFrames = Math.ceil(Math.max(0, viewWidth - HEADER_WIDTH) / ppf);
  const totalFrames = contentFrames(duration, viewFrames);
  const contentWidth = HEADER_WIDTH + totalFrames * ppf;
  const rowsHeight = rows.reduce((h, t) => h + TRACK_HEIGHT[t.kind], 0);

  const registerLane = useCallback((id, el) => {
    if (el) laneRefs.current.set(id, el);
    else laneRefs.current.delete(id);
  }, []);

  // The editor can be drawn scaled (View → UI scale), so pointer coordinates are screen pixels
  // while widths and scroll offsets are layout pixels. Convert before doing frame math.
  const uiScale = () => {
    const el = scrollRef.current;
    return el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1;
  };
  /** Fractional timeline frame under a pointer x. */
  const frameAtExact = (clientX) => {
    const el = scrollRef.current;
    const x = (clientX - el.getBoundingClientRect().left) / uiScale() + el.scrollLeft - HEADER_WIDTH;
    return x / latest.current.ui.pxPerFrame;
  };
  const frameAt = (clientX) => Math.max(0, Math.round(frameAtExact(clientX)));
  const trackAt = (clientY) => {
    for (const [id, el] of laneRefs.current) {
      const r = el.getBoundingClientRect();
      if (clientY >= r.top && clientY < r.bottom) return id;
    }
    return null;
  };
  const snapped = (frame, { exclude = [] } = {}) => {
    const { seq: s, ui: u } = latest.current;
    if (!u.snap) return frame;
    return snapFrame(frame, snapPoints(s, { exclude, playhead: u.playhead }), u.pxPerFrame).frame;
  };

  // ---- Clip pointer handling ----------------------------------------------------------

  const onClipPointerDown = useCallback((e, track, clip) => {
    if (e.button !== 0) return;
    const { ui: u, seq: s, selection: sel } = latest.current;
    if (u.tool === 'hand' || u.tool === 'zoom') return; // handled on the scroller
    e.stopPropagation();
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const scale = uiScale();
    const zone = hitZone((e.clientX - rect.left) / scale, rect.width / scale);
    const frame = frameAt(e.clientX);

    if (u.tool === 'razor') {
      const at = snapped(frame);
      runEdit('Razor', (cur) => (e.shiftKey ? splitAtFrame(cur, at) : splitClipAt(cur, clip.id, at)));
      return;
    }
    if (u.tool === 'trackForward') {
      selectClips(clipsForward(s, clip.startFrame, e.shiftKey ? null : track.id));
      return;
    }
    if (e.shiftKey && u.tool === 'select') {
      toggleClipSelected(clip.id);
      return;
    }
    if (!sel.includes(clip.id)) selectClips([clip.id]);
    const gesture = beginClipGesture({
      tool: u.tool,
      clipId: clip.id,
      zone,
      pointerFrame: frame,
      doc: sequenceDoc,
      selection: sel.includes(clip.id) ? sel : [clip.id],
      ppf: u.pxPerFrame,
      snapOn: u.snap,
      playhead: u.playhead,
    });
    if (!gesture) return;
    const move = (ev) => gesture.update({ frame: frameAt(ev.clientX), trackId: trackAt(ev.clientY) });
    const up = () => {
      window.removeEventListener('pointermove', move);
      gesture.end();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
  }, []);

  const onLanePointerDown = useCallback((e) => {
    if (e.button !== 0 || latest.current.ui.tool === 'hand' || latest.current.ui.tool === 'zoom') return;
    selectClips([]);
  }, []);

  // Hand and Zoom act anywhere in the scroller, on clips too.
  const onScrollerPointerDown = (e) => {
    if (e.button !== 0) return;
    const { tool } = latest.current.ui;
    if (tool === 'hand') {
      e.preventDefault();
      const el = scrollRef.current;
      const start = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
      const move = (ev) => {
        const s = uiScale();
        el.scrollLeft = start.left - (ev.clientX - start.x) / s;
        el.scrollTop = start.top - (ev.clientY - start.y) / s;
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', () => window.removeEventListener('pointermove', move), { once: true });
    } else if (tool === 'zoom') {
      e.preventDefault();
      zoomAround(e.altKey ? 1 / 1.6 : 1.6, e.clientX);
    }
  };

  /** Zoom keeping the frame under `clientX` where it is. */
  const zoomAround = (factor, clientX) => {
    const el = scrollRef.current;
    const old = latest.current.ui.pxPerFrame;
    const next = clampZoom(old * factor);
    const anchorFrame = frameAtExact(clientX);
    const anchorOffset = (clientX - el.getBoundingClientRect().left) / uiScale();
    setVideoEditorUi({ pxPerFrame: next });
    requestAnimationFrame(() => {
      el.scrollLeft = Math.max(0, HEADER_WIDTH + anchorFrame * next - anchorOffset);
    });
  };

  const onWheel = (e) => {
    if (e.ctrlKey || e.altKey) {
      e.preventDefault();
      zoomAround(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX);
    }
  };

  // ---- Ruler scrub ---------------------------------------------------------------------

  const onRulerPointerDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    pause();
    const set = (ev) => setPlayhead(snapped(frameAt(ev.clientX)));
    set(e);
    window.addEventListener('pointermove', set);
    window.addEventListener('pointerup', () => window.removeEventListener('pointermove', set), { once: true });
  };

  // ---- Drops from the source bin ------------------------------------------------------

  const onLaneDragOver = useCallback((e) => {
    if (e.dataTransfer?.types?.includes(SOURCE_DRAG_TYPE)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  }, []);

  const onLaneDrop = useCallback((e, track) => {
    const id = e.dataTransfer?.getData(SOURCE_DRAG_TYPE);
    if (!id) return;
    e.preventDefault();
    const entry = findAsset(latest.current.registryRef, id);
    if (!entry) return;
    placeSource(entry, {
      trackId: track.id,
      startFrame: snapped(frameAt(e.clientX)),
      mode: e.ctrlKey || e.metaKey ? 'insert' : 'overwrite',
    });
  }, []);

  // ---- Render --------------------------------------------------------------------------

  const ticks = rulerTicks(ppf, seq.fps, 0, totalFrames);
  const selectionKey = selection.join(',');
  const playheadX = HEADER_WIDTH + ui.playhead * ppf;

  const fit = () => zoomToFit(Math.max(200, viewWidth - HEADER_WIDTH));
  const removeTarget = (track) => runEdit('Remove track', (s) => removeTrack(s, track.id));

  return (
    <div className="bb-ve-timeline">
      <div className="bb-ve-timeline__bar">
        <div className="bb-ve-toolbar" role="toolbar" aria-label="Timeline tools">
          {TOOLS.map((tool) => {
            return (
              <button
                key={tool.id}
                type="button"
                className={`bb-ve-toolbtn${ui.tool === tool.id ? ' is-active' : ''}`}
                aria-pressed={ui.tool === tool.id}
                title={`${tool.label} (${tool.key})`}
                onClick={() => setTool(tool.id)}
                {...helpProps(toolHelpId(tool.id))}
              >
                <VeIcon name={tool.id} />
              </button>
            );
          })}
        </div>
        <div className="bb-ve-toolbar">
          <button
            type="button"
            className={`bb-ve-toolbtn${ui.snap ? ' is-active' : ''}`}
            aria-pressed={ui.snap}
            title="Snapping (S)"
            onClick={toggleSnap}
            {...helpProps('videoEditor.snap')}
          >
            <VeIcon name="magnet" />
          </button>
          <button type="button" className="bb-ve-toolbtn" title="Add edit at the playhead (Ctrl+K)" onClick={splitAtPlayhead} {...helpProps('videoEditor.addEdit')}>
            <VeIcon name="cut" />
          </button>
          <button type="button" className="bb-ve-toolbtn" title="Zoom out (-)" onClick={() => zoomBy(1 / 1.4)}><VeIcon name="zoomOut" /></button>
          <button type="button" className="bb-ve-toolbtn" title="Zoom in (=)" onClick={() => zoomBy(1.4)}><VeIcon name="zoomIn" /></button>
          <button type="button" className="bb-ve-toolbtn" title="Fit the sequence (\)" onClick={fit}><VeIcon name="fit" /></button>
        </div>
        <div className="bb-ve-toolbar">
          <button type="button" className="bb-ve-textbtn" onClick={() => runEdit('Add video track', (s) => addTrackTo(s, 'video'))} {...helpProps('videoEditor.addTrack')}>+ Video track</button>
          <button type="button" className="bb-ve-textbtn" onClick={() => runEdit('Add audio track', (s) => addTrackTo(s, 'audio'))} {...helpProps('videoEditor.addTrack')}>+ Audio track</button>
        </div>
        <div className="bb-ve-toolbar bb-ve-toolbar--right">
          <button type="button" className="bb-ve-textbtn" disabled={!st.canUndo} onClick={undo}>Undo</button>
          <button type="button" className="bb-ve-textbtn" disabled={!st.canRedo} onClick={redo}>Redo</button>
        </div>
      </div>

      <div
        className={`bb-ve-scroll bb-ve-scroll--${ui.tool}`}
        ref={scrollRef}
        onPointerDownCapture={onScrollerPointerDown}
        onWheel={onWheel}
      >
        <div className="bb-ve-content" style={{ width: contentWidth, height: RULER_HEIGHT + rowsHeight }}>
          <div className="bb-ve-ruler" style={{ height: RULER_HEIGHT }}>
            <div className="bb-ve-ruler__corner" style={{ width: HEADER_WIDTH }}>
              <span>{framesToTimecode(ui.playhead, seq.fps)}</span>
            </div>
            <div className="bb-ve-ruler__lane" onPointerDown={onRulerPointerDown}>
              {seq.markIn != null && seq.markOut != null ? (
                <div
                  className="bb-ve-ruler__range"
                  style={{ left: seq.markIn * ppf, width: (seq.markOut - seq.markIn) * ppf }}
                />
              ) : null}
              {ticks.map((t) => (
                <div key={t.frame} className={`bb-ve-tick${t.major ? ' is-major' : ''}`} style={{ left: t.frame * ppf }}>
                  {t.major ? <span>{framesToTimecode(t.frame, seq.fps)}</span> : null}
                </div>
              ))}
              {seq.markers.map((m) => (
                <div key={m.id} className="bb-ve-marker" style={{ left: m.frame * ppf }} title={m.label || `Marker at ${framesToTimecode(m.frame, seq.fps)}`} />
              ))}
              {seq.markIn != null ? <div className="bb-ve-mark bb-ve-mark--in" style={{ left: seq.markIn * ppf }} title="In" /> : null}
              {seq.markOut != null ? <div className="bb-ve-mark bb-ve-mark--out" style={{ left: seq.markOut * ppf }} title="Out" /> : null}
              <div className="bb-ve-playhead bb-ve-playhead--ruler" style={{ left: ui.playhead * ppf }} aria-hidden="true">
                <div className="bb-ve-playhead__cap" />
              </div>
            </div>
          </div>

          {rows.map((track) => (
            <div key={track.id} className="bb-ve-row" style={{ height: TRACK_HEIGHT[track.kind] }}>
              <div
                className={`bb-ve-header bb-ve-header--${track.kind}${(track.kind === 'video' ? st.targetVideoTrackId : st.targetAudioTrackId) === track.id ? ' is-target' : ''}`}
                style={{ width: HEADER_WIDTH }}
              >
                <button
                  type="button"
                  className="bb-ve-header__name"
                  title="Target this track for Insert, Overwrite, Lift and Extract"
                  onClick={() => setTargetTrack(track.id)}
                  {...helpProps('videoEditor.trackTarget')}
                >
                  {track.name}
                </button>
                <button type="button" className={`bb-ve-flag${track.muted ? ' is-on' : ''}`} title={track.kind === 'video' ? 'Hide track' : 'Mute track'} aria-pressed={track.muted} onClick={() => toggleTrackFlag(track.id, 'muted')}>M</button>
                <button type="button" className={`bb-ve-flag${track.solo ? ' is-on' : ''}`} title="Solo track" aria-pressed={track.solo} onClick={() => toggleTrackFlag(track.id, 'solo')}>S</button>
                <button type="button" className={`bb-ve-flag${track.locked ? ' is-on' : ''}`} title="Lock track" aria-pressed={track.locked} onClick={() => toggleTrackFlag(track.id, 'locked')}>L</button>
                <button type="button" className="bb-ve-flag bb-ve-flag--remove" title="Remove track" onClick={() => removeTarget(track)}>×</button>
              </div>
              <TimelineTrack
                track={track}
                ppf={ppf}
                selectionKey={selectionKey}
                names={names}
                missing={missing}
                registerLane={registerLane}
                onClipPointerDown={onClipPointerDown}
                onLaneDrop={onLaneDrop}
                onLaneDragOver={onLaneDragOver}
                onLanePointerDown={onLanePointerDown}
              />
            </div>
          ))}

          <div className="bb-ve-playhead" style={{ left: playheadX }} aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
