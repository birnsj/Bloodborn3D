import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { findAsset } from '../../assets/AssetRegistry.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { InspectorPanel } from './InspectorPanel.jsx';
import { ProgramMonitor } from './ProgramMonitor.jsx';
import { SequenceBar } from './SequenceBar.jsx';
import { SourceBin } from './SourceBin.jsx';
import { TimelinePanel } from './TimelinePanel.jsx';
import { startPlaybackClock } from './playbackClock.js';
import { pause, placeSource, zoomToFit } from './videoEditorActions.js';
import { handleVideoEditorKey } from './videoEditorKeys.js';
import { saveSequence } from './sequenceFiles.js';
import { getVideoEditorState, sequenceDoc, setMessage, useVideoEditor } from './videoEditorStore.js';
import { useAssetCloseGuard } from '../useAssetCloseGuard.js';
import { useEditorKeyScope } from '../useEditorKeyScope.js';
import { ownedMapKeyScopeFor } from '../ownedMap/ownedMapKeyboardScope.js';

const SPLIT_MIN = 28;
const SPLIT_MAX = 75;

/**
 * Video Editor workspace: source bin, program monitor and inspector over a multi-track
 * timeline. The sequence is plain JSON saved as a `timeline` asset; Export renders an mp4.
 */
export function VideoEditorWorkspace() {
  const { registry, refreshRegistry } = useAssetBrowser();
  const st = useVideoEditor();
  const rootRef = useRef(null);
  const [topPct, setTopPct] = useState(52);

  const selectedEntry = st.ui.selectedSourceId ? findAsset(registry, st.ui.selectedSourceId) : null;
  const latest = useRef({ selectedEntry });
  useLayoutEffect(() => {
    latest.current = { selectedEntry };
  });

  const save = useCallback(async () => {
    const asset = await saveSequence({ refreshRegistry });
    if (!asset && getVideoEditorState().dirty) throw new Error('Could not save the sequence');
    return asset;
  }, [refreshRegistry]);
  // The sequence outlives this window, so Don't Save has to revert it.
  useAssetCloseGuard('videoEditor', {
    label: 'Movie Works sequence',
    dirty: st.dirty,
    save,
    discard: () => sequenceDoc.revert(),
    discardOnClose: true,
  });

  useEffect(() => startPlaybackClock(), []);
  // Leaving the workspace stops playback so media elements are not left running unseen.
  useEffect(() => () => pause(), []);

  useEditorKeyScope(rootRef, { focusOnMount: true });

  useEffect(() => {
    const onKey = (event) => {
      // Delete or Space pressed in the Level (or another editor) is not for the timeline.
      if (ownedMapKeyScopeFor(event.target)?.rootRef !== rootRef) return;
      const handled = handleVideoEditorKey(event, {
        placeSelectedSource: (mode) => {
          const entry = latest.current.selectedEntry;
          if (entry) placeSource(entry, { mode });
          else setMessage('Pick a clip or sound in the source bin first.');
        },
        fitView: () => zoomToFit(Math.max(300, (rootRef.current?.clientWidth || 1000) - 220)),
        save,
      });
      if (handled) event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save]);

  const startSplit = (e) => {
    e.preventDefault();
    const root = rootRef.current;
    const move = (ev) => {
      const rect = root.getBoundingClientRect();
      const pct = ((ev.clientY - rect.top) / rect.height) * 100;
      setTopPct(Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, pct)));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', () => window.removeEventListener('pointermove', move), { once: true });
  };

  return (
    <div className="bb-workspace bb-workspace--video" ref={rootRef}>
      <SequenceBar registry={registry} refreshRegistry={refreshRegistry} />
      <div className="bb-ve-top" style={{ flexBasis: `${topPct}%` }}>
        <SourceBin registry={registry} selectedEntry={selectedEntry} />
        <ProgramMonitor registry={registry} />
        <InspectorPanel registry={registry} />
      </div>
      <div className="bb-ve-split" onPointerDown={startSplit} role="separator" aria-orientation="horizontal" />
      <div className="bb-ve-bottom">
        <TimelinePanel registry={registry} />
      </div>
      <div className={`bb-ve-status${st.ui.message ? ' is-warning' : ''}`} role="status">
        {st.ui.message || 'Drag a clip from the source bin onto a track. V Selection · C Razor · B Ripple · N Roll · Y Slip · U Slide · Space Play.'}
      </div>
    </div>
  );
}
