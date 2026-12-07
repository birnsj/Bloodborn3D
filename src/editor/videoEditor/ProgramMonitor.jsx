import { useEffect, useMemo, useRef, useState } from 'react';
import { framesToTimecode } from '../../core/videoSequence.js';
import { publicAssetUrl } from '../../io/assetFileApi.js';
import { VeIcon } from './VideoEditorIcons.jsx';
import { MonitorEngine } from './monitorEngine.js';
import { computeMonitorLayers, fitBox } from './monitorState.js';
import {
  goToEdit,
  goToEnd,
  goToStart,
  markIn,
  markOut,
  stepFrames,
  togglePlay,
} from './videoEditorActions.js';
import { useVideoEditor } from './videoEditorStore.js';

/**
 * Program monitor: plays the sequence with native media elements (no WebGL), letterboxed to the
 * sequence's aspect ratio. The preview is approximate; Export renders the real result.
 */
export function ProgramMonitor({ registry }) {
  const { seq, ui, duration } = useVideoEditor();
  const stageRef = useRef(null);
  const frameRef = useRef(null);
  const engineRef = useRef(null);
  const [stage, setStage] = useState({ w: 0, h: 0 });

  const urls = useMemo(() => {
    const map = {};
    for (const a of registry?.assets || []) {
      if (a.kind === 'video' || a.kind === 'audio') {
        const base = publicAssetUrl(a.path);
        const v = Number(a.updatedAt) || 0;
        map[a.id] = base ? `${base}${base.includes('?') ? '&' : '?'}v=${v}` : null;
      }
    }
    return map;
  }, [registry]);

  useEffect(() => {
    const el = stageRef.current;
    const ro = new ResizeObserver(() => setStage({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setStage({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const engine = new MonitorEngine(frameRef.current);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const layers = computeMonitorLayers(seq, ui.playhead, (id) => urls[id] || null);
    engine.sync(layers, { playing: ui.playing, shuttle: ui.shuttle, fps: seq.fps });
  }, [seq, ui.playhead, ui.playing, ui.shuttle, urls]);

  const box = fitBox(stage.w - 16, stage.h - 16, seq.width / seq.height);
  const tc = (f) => framesToTimecode(f, seq.fps);
  const speedLabel = ui.playing && Math.abs(ui.shuttle) !== 1 ? ` ${ui.shuttle}×` : '';

  return (
    <section className="bb-ve-panel bb-ve-monitor" aria-label="Program monitor">
      <header className="bb-ve-panel__head">
        <span className="bb-ve-panel__title">Program</span>
        <span className="bb-ve-monitor__meta">{seq.name} · {seq.width}×{seq.height} · {Number(seq.fps.toFixed(3))} fps</span>
      </header>
      <div className="bb-ve-monitor__stage" ref={stageRef}>
        <div className="bb-ve-monitor__frame" ref={frameRef} style={{ width: box.w, height: box.h }} />
      </div>
      <footer className="bb-ve-monitor__transport">
        <span className="bb-ve-monitor__tc">{tc(ui.playhead)}{speedLabel}</span>
        <div className="bb-ve-toolbar">
          <button type="button" className="bb-ve-toolbtn" title="Mark In (I)" onClick={markIn}>{'{'}</button>
          <button type="button" className="bb-ve-toolbtn" title="Mark Out (O)" onClick={markOut}>{'}'}</button>
          <button type="button" className="bb-ve-toolbtn" title="Go to start (Home)" onClick={goToStart}><VeIcon name="toStart" /></button>
          <button type="button" className="bb-ve-toolbtn" title="Previous edit (Up)" onClick={() => goToEdit(-1)}>«</button>
          <button type="button" className="bb-ve-toolbtn" title="Back 1 frame (Left)" onClick={() => stepFrames(-1)}><VeIcon name="stepBack" /></button>
          <button type="button" className="bb-ve-toolbtn bb-ve-toolbtn--play" title="Play / pause (Space)" onClick={togglePlay}>
            {ui.playing ? <VeIcon name="pause" /> : <VeIcon name="play" />}
          </button>
          <button type="button" className="bb-ve-toolbtn" title="Forward 1 frame (Right)" onClick={() => stepFrames(1)}><VeIcon name="stepForward" /></button>
          <button type="button" className="bb-ve-toolbtn" title="Next edit (Down)" onClick={() => goToEdit(1)}>»</button>
          <button type="button" className="bb-ve-toolbtn" title="Go to end (End)" onClick={goToEnd}><VeIcon name="toEnd" /></button>
        </div>
        <span className="bb-ve-monitor__tc bb-ve-monitor__tc--total">{tc(duration)}</span>
      </footer>
    </section>
  );
}
