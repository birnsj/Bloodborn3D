import { useCallback, useEffect, useRef } from 'react';
import { DockviewReact } from 'dockview-react';
import {
  ASSET_DRAG_MIME,
  ASSET_DRAG_MIME_MATERIAL,
  ASSET_DRAG_MIME_LENSFLARE,
} from '../../assets/assetCatalog.js';
import { CREATE_DRAG_MIME } from '../creation/creationTools.js';
import { ChecklistPanel } from '../checklists/ChecklistPanel.jsx';
import { StickyNotesLayer } from '../stickyNotes/StickyNotesLayer.jsx';
import { TutorialsPanel } from '../../tutorials/TutorialsPanel.jsx';
import { useLayout } from './LayoutContext.jsx';
import { dockviewComponents } from './dockPanels.jsx';
import { bloodboundDockTheme } from './dockTheme.js';
import {
  applyDefaultDockLayout,
  DOCK_PANELS,
  ensureViewportPanel,
  enlargeTinyFloatingGroups,
  isValidDockLayout,
  patchDockFloatingGroupApi,
} from './dockLayout.js';
import { createDockTabTearOffController } from './dockTabTearOff.js';
import { attachFloatingTitlebarClose } from './floatingTitlebarClose.js';

/** True when the browser drag carries our asset/create payload (not a dock tab). */
function isBloodboundExternalDrag(event) {
  const native = event?.nativeEvent;
  if (!native?.dataTransfer?.types) return false;
  const types = [...native.dataTransfer.types];
  return types.includes(ASSET_DRAG_MIME)
    || types.includes(ASSET_DRAG_MIME_MATERIAL)
    || types.includes(ASSET_DRAG_MIME_LENSFLARE)
    || types.includes(CREATE_DRAG_MIME);
}

export function LevelDockWorkspace() {
  const {
    setDockApi,
    persistDockLayout,
    syncVisibilityFromDock,
    markLayoutClean,
    captureCurrentSnapshot,
    layout,
  } = useLayout();

  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const disposablesRef = useRef([]);
  const apiRef = useRef(null);
  const hostRef = useRef(null);

  // Dispose listeners on unmount, but do not clear dockApiRef here — StrictMode
  // and Fast Refresh can run cleanup while Dockview stays alive without re-firing
  // onReady. EditorShell clears the API when leaving the Level workspace.
  useEffect(() => () => {
    for (const d of disposablesRef.current) {
      try { d.dispose?.(); } catch { /* ignore */ }
    }
    disposablesRef.current = [];
  }, []);

  const bindApi = useCallback((api) => {
    patchDockFloatingGroupApi(api);
    apiRef.current = api;
    setDockApi(api);

    for (const d of disposablesRef.current) {
      try { d.dispose?.(); } catch { /* ignore */ }
    }
    disposablesRef.current = [];

    const tearOff = createDockTabTearOffController(api, { persistDockLayout });
    const detachFloatClose = attachFloatingTitlebarClose(api, hostRef.current);

    disposablesRef.current.push(
      ...tearOff.disposables,
      { dispose: detachFloatClose },
      api.onDidLayoutChange(() => {
        persistDockLayout();
      }),
      api.onDidRemovePanel((panel) => {
        if (panel?.id === DOCK_PANELS.viewport.id) {
          window.setTimeout(() => {
            if (apiRef.current === api && !api.getPanel(DOCK_PANELS.viewport.id)) {
              ensureViewportPanel(api);
              persistDockLayout();
            }
          }, 0);
        }
        syncVisibilityFromDock();
        persistDockLayout();
      }),
      api.onDidAddPanel(() => {
        syncVisibilityFromDock();
      }),
      // Asset / create-tool HTML5 drags must not trigger dockview split overlays.
      // Tab tear-off overlay/drop handling lives in createDockTabTearOffController
      // (survives StrictMode; onReady is one-shot).
      api.onWillShowOverlay((event) => {
        if (isBloodboundExternalDrag(event) || !event.getData?.()) {
          event.preventDefault();
        }
      }),
      api.onWillDrop((event) => {
        if (isBloodboundExternalDrag(event) || !event.getData?.()) {
          event.preventDefault();
        }
      }),
    );
  }, [setDockApi, persistDockLayout, syncVisibilityFromDock]);

  const onReady = useCallback((event) => {
    const { api } = event;
    const current = layoutRef.current;

    bindApi(api);
    api.clear();

    const saved = current.dockLayout;
    let restored = false;
    if (isValidDockLayout(saved)) {
      try {
        // Strip always-renderer before restore — its overlay lets WebGL cover side panels.
        const cleaned = structuredClone(saved);
        if (cleaned?.panels) {
          for (const panel of Object.values(cleaned.panels)) {
            if (panel?.renderer === 'always') delete panel.renderer;
          }
        }
        api.fromJSON(cleaned);
        ensureViewportPanel(api);
        enlargeTinyFloatingGroups(api);
        restored = true;
      } catch {
        restored = false;
      }
    }

    if (!restored) {
      applyDefaultDockLayout(api);
      if (!current.outlinerVisible) api.getPanel(DOCK_PANELS.outliner.id)?.api.close();
      if (!current.detailsVisible) api.getPanel(DOCK_PANELS.details.id)?.api.close();
      if (!current.worldSettingsVisible) api.getPanel(DOCK_PANELS.worldSettings.id)?.api.close();
      if (!current.contentVisible) api.getPanel(DOCK_PANELS.content.id)?.api.close();
      if (!current.assetViewerVisible) api.getPanel(DOCK_PANELS.assetViewer.id)?.api.close();
    }

    // Never start (or restore) dockview "maximize" — it hides Outliner/Details/etc.
    const viewportPanel = api.getPanel(DOCK_PANELS.viewport.id);
    if (viewportPanel?.api.isMaximized?.()) {
      viewportPanel.api.exitMaximized();
    }

    enlargeTinyFloatingGroups(api);
    syncVisibilityFromDock();
    persistDockLayout();
    // Establish clean baseline after the first dock serialize settles.
    window.setTimeout(() => {
      markLayoutClean(captureCurrentSnapshot());
    }, 0);
  }, [bindApi, persistDockLayout, syncVisibilityFromDock, markLayoutClean, captureCurrentSnapshot]);

  return (
    <div className="bb-dock-host" ref={hostRef}>
      <DockviewReact
        className="bb-dockview"
        theme={bloodboundDockTheme}
        components={dockviewComponents}
        onReady={onReady}
        floatingGroupBounds="boundedWithinViewport"
        floatingGroupDragHandle="titlebar"
        disableFloatingGroups={false}
        singleTabMode="default"
        popoutUrl={`${window.location.pathname}${window.location.search}`}
        getTabContextMenuItems={() => [
          'float',
          'popout',
          'separator',
          'close',
          'closeOthers',
          'closeAll',
        ]}
      />
      {/* Above all dock panels so notes can park over Outliner / Content / Details. */}
      <StickyNotesLayer />
      <ChecklistPanel />
      <TutorialsPanel />
    </div>
  );
}
