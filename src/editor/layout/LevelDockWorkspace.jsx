import { useCallback, useEffect, useRef, useState } from 'react';
import { DockviewReact } from 'dockview-react';
import { ChecklistPanel } from '../checklists/ChecklistPanel.jsx';
import { StickyNotesLayer } from '../stickyNotes/StickyNotesLayer.jsx';
import { TutorialsPanel } from '../../tutorials/TutorialsPanel.jsx';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { useLayout } from './LayoutContext.jsx';
import { dockviewComponents } from './dockviewComponents.js';
import { bloodboundDockTheme } from './dockTheme.js';
import {
  activateViewportPanel,
  applyDefaultDockLayout,
  DOCK_PANELS,
  ensureViewportPanel,
  enlargeTinyFloatingGroups,
  isValidDockLayout,
  closePanelByKey,
  fitOpenImageEditorWindow,
  openImageEditorPanel,
  openMaterialEditorPanel,
  openParticleEditorPanel,
  openTextureEditorPanel,
  patchDockFloatingGroupApi,
} from './dockLayout.js';
import { getImageEditState } from '../imageEdit/imageEditStore.js';
import { viewScaleFactor } from './viewScale.js';
import { consumePanelOpenRequest, usePanelOpenRequest } from './panelOpenRequest.js';
import { createDockTabTearOffController } from './dockTabTearOff.js';
import { isBloodboundExternalDrag } from './dockExternalDrag.js';
import {
  attachFloatingTitlebarClose,
  scanFloatingTitlebarChrome,
} from './floatingTitlebarClose.js';
import { floatingGrab, installFloatingGrabTracking } from './floatingDragGrab.js';

export function LevelDockWorkspace() {
  const {
    setDockApi,
    persistDockLayout,
    syncVisibilityFromDock,
    markLayoutClean,
    captureCurrentSnapshot,
    layout,
  } = useLayout();
  const { settings } = useEditorSettings();
  const openAlreadyTabbed = settings.openAlreadyTabbed === true;

  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const disposablesRef = useRef([]);
  const apiRef = useRef(null);
  const hostRef = useRef(null);
  const [readyApi, setReadyApi] = useState(null);
  const openRequest = usePanelOpenRequest();

  // Grab floating windows at the title-bar press (see floatingDragGrab.js).
  useEffect(() => installFloatingGrabTracking(), []);

  // A request from another workspace (e.g. the Materials / Textures buttons) opens its panel
  // here once this dock exists.
  useEffect(() => {
    if (!readyApi) return;
    if (openRequest?.panel === 'materialEditor') {
      consumePanelOpenRequest();
      openMaterialEditorPanel(readyApi, null, {
        scale: viewScaleFactor(layoutRef.current.uiScale),
        openAlreadyTabbed,
      });
      // Caption inject can miss the first float mutation after Soft-dispose/HMR.
      queueMicrotask(() => scanFloatingTitlebarChrome());
      persistDockLayout();
    } else if (openRequest?.panel === 'particleEditor') {
      consumePanelOpenRequest();
      openParticleEditorPanel(readyApi, null, {
        scale: viewScaleFactor(layoutRef.current.uiScale),
        openAlreadyTabbed,
      });
      queueMicrotask(() => scanFloatingTitlebarChrome());
      persistDockLayout();
    } else if (openRequest?.panel === 'textureEditor') {
      consumePanelOpenRequest();
      openTextureEditorPanel(readyApi, null, {
        scale: viewScaleFactor(layoutRef.current.uiScale),
        openAlreadyTabbed,
      });
      queueMicrotask(() => scanFloatingTitlebarChrome());
      persistDockLayout();
    } else if (openRequest?.panel === 'imageEditor') {
      consumePanelOpenRequest();
      openImageEditorPanel(readyApi, {
        scale: viewScaleFactor(layoutRef.current.uiScale),
        openAlreadyTabbed,
      });
      queueMicrotask(() => scanFloatingTitlebarChrome());
      persistDockLayout();
    } else if (openRequest?.panel === 'viewport') {
      // Level Editor tab clicked from another workspace: land on the Viewport tab.
      consumePanelOpenRequest();
      activateViewportPanel(readyApi);
    }
  }, [readyApi, openRequest, persistDockLayout, openAlreadyTabbed]);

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
    setReadyApi(api);

    for (const d of disposablesRef.current) {
      try { d.dispose?.(); } catch { /* ignore */ }
    }
    disposablesRef.current = [];

    const tearOff = createDockTabTearOffController(api, { persistDockLayout });
    // Prefer the dock host; fall back to the dockview root so caption chrome still injects
    // if bindApi races ahead of the host ref.
    const floatRoot = hostRef.current
      || api.element?.closest?.('.bb-dock-host')
      || api.element?.parentElement
      || api.element;
    const detachFloatClose = attachFloatingTitlebarClose(api, floatRoot);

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

    // The Image Editor edits a picture held in memory, so a saved window with no picture (after a
    // reload) would only be an empty box. The Image Editor tab brings it back.
    if (!getImageEditState().source) closePanelByKey(api, 'imageEditor');

    // Never start (or restore) dockview "maximize" — it hides Outliner/Details/etc.
    const viewportPanel = api.getPanel(DOCK_PANELS.viewport.id);
    if (viewportPanel?.api.isMaximized?.()) {
      viewportPanel.api.exitMaximized();
    }

    enlargeTinyFloatingGroups(api);
    // A window saved while taller than the dock could not be dragged; fit it again on restore.
    fitOpenImageEditorWindow(api, viewScaleFactor(current.uiScale));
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
        transformFloatingGroupDrag={floatingGrab.transform}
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
