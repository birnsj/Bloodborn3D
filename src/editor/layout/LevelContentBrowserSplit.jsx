import { useCallback, useRef, useState } from 'react';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { ContentBrowser } from './ContentBrowser.jsx';
import { LevelProjectArtGalleryToggle } from './LevelProjectArtGalleryToggle.jsx';
import { LevelProjectArtRail } from './LevelProjectArtRail.jsx';
import {
  clampLevelProjectArtHeight,
  loadLevelProjectArtHeight,
  saveLevelProjectArtHeight,
} from './levelProjectArtSplitPrefs.js';

function RowResizeHandle({ onDelta, ariaLabel, title }) {
  const dragging = useRef(false);

  const onPointerDown = useCallback((e) => {
    e.preventDefault();
    dragging.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    e.currentTarget.classList.add('is-dragging');
  }, []);

  const onPointerMove = useCallback((e) => {
    if (!dragging.current) return;
    onDelta?.(e.movementY);
  }, [onDelta]);

  const onPointerUp = useCallback((e) => {
    if (!dragging.current) return;
    dragging.current = false;
    e.currentTarget.classList.remove('is-dragging');
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
  }, []);

  return (
    <div
      className="bb-resize-h bb-level-content-split__splitter"
      role="separator"
      aria-orientation="horizontal"
      aria-label={ariaLabel}
      title={title || ariaLabel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    />
  );
}

/**
 * Content Browser folder tree with an optional Project Art rail underneath.
 * Does not grow ContentBrowser.jsx.
 */
export function LevelContentBrowserSplit() {
  const { settings } = useEditorSettings();
  const showArt = settings.showLevelProjectArt !== false;
  const galleryToggle = <LevelProjectArtGalleryToggle />;
  const [artH, setArtH] = useState(() => loadLevelProjectArtHeight());
  const artHRef = useRef(artH);

  const onSplitDelta = useCallback((delta) => {
    setArtH((cur) => {
      const next = clampLevelProjectArtHeight(cur - delta);
      artHRef.current = next;
      return next;
    });
  }, []);

  const persistSplit = useCallback(() => {
    saveLevelProjectArtHeight(artHRef.current);
  }, []);

  if (!showArt) {
    return <ContentBrowser docked headActions={galleryToggle} />;
  }

  return (
    <div
      className="bb-level-content-split"
      style={{ '--bb-level-art-h': `${artH}px` }}
    >
      <div className="bb-level-content-split__browser">
        <ContentBrowser docked headActions={galleryToggle} />
      </div>
      <div onPointerUp={persistSplit} onPointerCancel={persistSplit}>
        <RowResizeHandle
          ariaLabel="Resize Project Art"
          title="Resize Project Art"
          onDelta={onSplitDelta}
        />
      </div>
      <div className="bb-level-content-split__art">
        <LevelProjectArtRail />
      </div>
    </div>
  );
}
