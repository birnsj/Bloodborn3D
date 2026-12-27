import { useCallback, useEffect, useRef, useState } from 'react';
import { DockviewReact } from 'dockview-react';
import { ChecklistPanel } from '../checklists/ChecklistPanel.jsx';
import { StickyNotesLayer } from '../stickyNotes/StickyNotesLayer.jsx';
import { TutorialsPanel } from '../../tutorials/TutorialsPanel.jsx';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { useLayout } from './LayoutContext.jsx';
import { FocusDetailsOnSelection } from './FocusDetailsOnSelection.jsx';
import { dockviewComponents } from './dockviewComponents.js';
import { bloodboundDockTheme } from './dockTheme.js';
import {
  activateViewportPanel,
  applyDefaultDockLayout,
  DOCK_PANELS,
  ensureViewportPanel,
  ensureContentBrowserWidth,
  enlargeTinyFloatingGroups,
  isValidDockLayout,
  closePanelByKey,
  fitOpenAssetEditorWindows,
  fitOpenImageEditorWindow,
  openImageEditorPanel,
  openMaterialEditorPanel,
  openPrefabEditorPanel,
  openParticleEditorPanel,
  openSkyboxEditorPanel,
  openLensflareEditorPanel,
  openTextureEditorPanel,
  openFloatingEditorByKey,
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
import { assetTabContextMenuItems, attachAssetTabClose } from './assetTabClose.js';
import { floatingGrab, installFloatingGrabTracking } from './floatingDragGrab.js';
import { installFloatingUiScaleCorrection } from './floatingUiScale.js';
import {
  bindFloatingTabDockApi,
  dockDropPositionResolver,
  installFloatingTabDock,
  refuseFloatingGroupDock,
} from './floatingTabDock.js';
import { installLevelProjectArtPreviewDrop } from './levelProjectArtPreviewDrop.js';

export function LevelDockWorkspace() {
  const {
    setDockApi,
    persistDockLayout,
    syncVisibilityFromDock,
    markLayoutClean,
    captureCurrentSnapshot,
    setSuspendDockPersist,
    layout,
  } = useLayout();
  const { settings } = useEditorSettings();
  const openAlreadyTabbed = settings.openAlreadyTabbed === true;

  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const disposablesRef = useRef([]);
  const apiRef = useRef(null);
  const hostRef = useRef(null);
  const unmountingRef = useRef(false);
  const [readyApi, setReadyApi] = useState(null);
  const openRequest = usePanelOpenRequest();

  const safePersistDockLayout = useCallback(() => {
    if (unmountingRef.current) return;
    persistDockLayout();
  }, [persistDockLayout]);

  // Grab floating windows at the title-bar press (see floatingDragGrab.js).
  // Suspend dock persist while dragging so every move does not setLayout + re-render.
  useEffect(() => {
    floatingGrab.setHooks({
      onGrabStart: () => setSuspendDockPersist?.(true),
      onGrabEnd: () => {
        setSuspendDockPersist?.(false);
        safePersistDockLayout();
      },
    });
    const dispose = installFloatingGrabTracking();
    installFloatingUiScaleCorrection();
    const disposeTabDock = installFloatingTabDock();
    const disposeArtDrop = installLevelProjectArtPreviewDrop(hostRef.current);
    return () => {
      dispose();
      disposeTabDock();
      disposeArtDrop();
      floatingGrab.setHooks({});
    };
  }, [setSuspendDockPersist, safePersistDockLayout]);

  // Bind after readyApi so StrictMode's onReady-once remount still finds the dock.
  useEffect(() => {
    if (!readyApi) return undefined;
    return bindFloatingTabDockApi(readyApi, {
      persist: safePersistDockLayout,
      onDragStart: () => setSuspendDockPersist?.(true),
      onDragEnd: () => setSuspendDockPersist?.(false),
    });
  }, [readyApi, safePersistDockLayout, setSuspendDockPersist]);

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
      safePersistDockLayout();
    } else if (openRequest?.panel === 'prefabEditor') {
      consumePanelOpenRequest();
      openPrefabEditorPanel(readyApi, null, {
        scale: viewScaleFactor(layoutRef.current.uiScale),
        openAlreadyTabbed,
      });
      queueMicrotask(() => scanFloatingTitlebarChrome());
      safePersistDockLayout();
    } else if (openRequest?.panel === 'particleEditor') {
      consumePanelOpenRequest();
      openParticleEditorPanel(readyApi, null, {
        scale: viewScaleFactor(layoutRef.current.uiScale),
        openAlreadyTabbed,
      });
      queueMicrotask(() => scanFloatingTitlebarChrome());
      safePersistDockLayout();
    } else if (openRequest?.panel === 'skyboxEditor') {
      consumePanelOpenRequest();
      openSkyboxEditorPanel(readyApi, null, {
        scale: viewScaleFactor(layoutRef.current.uiScale),
        openAlreadyTabbed,
      });
      queueMicrotask(() => scanFloatingTitlebarChrome());
      safePersistDockLayout();
    } else if (openRequest?.panel === 'lensflareEditor') {
      consumePanelOpenRequest();
      openLensflareEditorPanel(readyApi, null, {
        scale: viewScaleFactor(layoutRef.current.uiScale),
        openAlreadyTabbed,
      });
      queueMicrotask(() => scanFloatingTitlebarChrome());
      safePersistDockLayout();
    } else if (openRequest?.panel === 'textureEditor') {
      consumePanelOpenRequest();
      openTextureEditorPanel(readyApi, null, {
        scale: viewScaleFactor(layoutRef.current.uiScale),
        openAlreadyTabbed,
      });
      queueMicrotask(() => scanFloatingTitlebarChrome());
      safePersistDockLayout();
    } else if (openRequest?.panel === 'imageEditor') {
      consumePanelOpenRequest();
      openImageEditorPanel(readyApi, {
        scale: viewScaleFactor(layoutRef.current.uiScale),
        openAlreadyTabbed,
      });
      queueMicrotask(() => scanFloatingTitlebarChrome());
      safePersistDockLayout();
    } else if (
      openRequest?.panel === 'charactersEditor'
      || openRequest?.panel === 'animationEditor'
      || openRequest?.panel === 'videoEditor'
    ) {
      consumePanelOpenRequest();
      openFloatingEditorByKey(readyApi, openRequest.panel, {
        scale: viewScaleFactor(layoutRef.current.uiScale),
        openAlreadyTabbed,
      });
      queueMicrotask(() => scanFloatingTitlebarChrome());
      safePersistDockLayout();
    } else if (openRequest?.panel === 'viewport') {
      // Level Editor tab clicked from another workspace: land on the Viewport tab.
      consumePanelOpenRequest();
      activateViewportPanel(readyApi);
    }
  }, [readyApi, openRequest, safePersistDockLayout, openAlreadyTabbed]);

  // Dispose listeners on unmount, but do not clear dockApiRef here — StrictMode
  // and Fast Refresh can run cleanup while Dockview stays alive without re-firing
  // onReady. EditorShell clears the API when leaving the Level workspace.
  useEffect(() => () => {
    unmountingRef.current = true;
    for (const d of disposablesRef.current) {
      try { d.dispose?.(); } catch { /* ignore */ }
    }
    disposablesRef.current = [];
  }, []);

  const bindApi = useCallback((api) => {
    patchDockFloatingGroupApi(api);
    unmountingRef.current = false;
    apiRef.current = api;
    setDockApi(api);
    setReadyApi(api);
    setSuspendDockPersist?.(false);

    for (const d of disposablesRef.current) {
      try { d.dispose?.(); } catch { /* ignore */ }
    }
    disposablesRef.current = [];

    const tearOff = createDockTabTearOffController(api, { persistDockLayout: safePersistDockLayout });
    // Prefer the dock host; fall back to the dockview root so caption chrome still injects
    // if bindApi races ahead of the host ref.
    const floatRoot = hostRef.current
      || api.element?.closest?.('.bb-dock-host')
      || api.element?.parentElement
      || api.element;
    const detachFloatClose = attachFloatingTitlebarClose(api, floatRoot, {
      // Float X uses group.api.close(), which often skips onDidRemovePanel.
      onClosed: () => {
        syncVisibilityFromDock();
        safePersistDockLayout();
      },
    });
    const detachTabClose = attachAssetTabClose(api, floatRoot);

    disposablesRef.current.push(
      ...tearOff.disposables,
      { dispose: detachFloatClose },
      { dispose: detachTabClose },
      api.onDidLayoutChange(() => {
        safePersistDockLayout();
      }),
      api.onDidRemovePanel((panel) => {
        if (panel?.id === DOCK_PANELS.viewport.id) {
          window.setTimeout(() => {
            if (apiRef.current === api && !api.getPanel(DOCK_PANELS.viewport.id)) {
              ensureViewportPanel(api);
              safePersistDockLayout();
            }
          }, 0);
        }
        syncVisibilityFromDock();
        safePersistDockLayout();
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
        refuseFloatingGroupDock(event);
      }),
      api.onWillDrop((event) => {
        if (isBloodboundExternalDrag(event) || !event.getData?.()) {
          event.preventDefault();
        }
        refuseFloatingGroupDock(event);
      }),
    );
  }, [setDockApi, setSuspendDockPersist, safePersistDockLayout, syncVisibilityFromDock]);

  const onReady = useCallback((event) => {
    const { api } = event;
    const current = layoutRef.current;
    const scale = viewScaleFactor(current.uiScale);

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
    ensureContentBrowserWidth(api);
    // Restored floats often come back squashed (UI-scale save); fit tool windows again.
    fitOpenImageEditorWindow(api, scale);
    fitOpenAssetEditorWindows(api, scale);
    const editorOpts = { scale, openAlreadyTabbed };
    if (current.charactersEditorVisible && !api.getPanel(DOCK_PANELS.charactersEditor.id)) {
      openFloatingEditorByKey(api, 'charactersEditor', editorOpts);
    }
    if (current.animationEditorVisible && !api.getPanel(DOCK_PANELS.animationEditor.id)) {
      openFloatingEditorByKey(api, 'animationEditor', editorOpts);
    }
    if (current.videoEditorVisible && !api.getPanel(DOCK_PANELS.videoEditor.id)) {
      openFloatingEditorByKey(api, 'videoEditor', editorOpts);
    }
    syncVisibilityFromDock();
    safePersistDockLayout();
    // Establish clean baseline after the first dock serialize settles.
    window.setTimeout(() => {
      markLayoutClean(captureCurrentSnapshot());
    }, 0);
  }, [bindApi, safePersistDockLayout, syncVisibilityFromDock, markLayoutClean, captureCurrentSnapshot, openAlreadyTabbed]);

  return (
    <div className="bb-dock-host" ref={hostRef}>
      <FocusDetailsOnSelection dockReady={Boolean(readyApi)} />
      <DockviewReact
        className="bb-dockview"
        theme={bloodboundDockTheme}
        components={dockviewComponents}
        onReady={onReady}
        floatingGroupBounds="boundedWithinViewport"
            floatingGroupDragHandle="tabbar"
        transformFloatingGroupDrag={floatingGrab.transform}
        dropPositionResolver={dockDropPositionResolver}
        disableFloatingGroups={false}
        singleTabMode="default"
        popoutUrl={`${window.location.pathname}${window.location.search}`}
        getTabContextMenuItems={({ panel, api }) => assetTabContextMenuItems(api, panel)}
      />
      {/* Above all dock panels so notes can park over Outliner / Content / Details. */}
      <StickyNotesLayer />
      <ChecklistPanel />
      <TutorialsPanel />
    </div>
  );
}
