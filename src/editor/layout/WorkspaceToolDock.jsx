import { useCallback, useEffect, useRef, useState } from 'react';
import { DockviewReact } from 'dockview-react';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { useLayout } from './LayoutContext.jsx';
import { bloodboundDockTheme } from './dockTheme.js';
import {
  closePanelByKey,
  fitOpenAssetEditorWindows,
  activateWorkspaceMainPanel,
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
  toolEditorVisibilityFromApi,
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
import { WorkspaceToolContentContext } from './WorkspaceToolContentContext.jsx';
import { workspaceToolDockComponents } from './workspaceToolDockComponents.js';
import {
  WORKSPACE_MAIN_PANEL_ID,
  WORKSPACE_TOOL_PANEL_IDS,
} from './workspaceToolDock.js';
import { WORKSPACES } from './layoutPrefs.js';
import {
  clearLiveToolDockApiIf,
  setLiveToolDockApi,
} from './liveToolDockApi.js';

function workspaceTitle(workspaceId) {
  return WORKSPACES.find((w) => w.id === workspaceId)?.label || 'Workspace';
}

function ensureWorkspaceMainPanel(api, workspaceId) {
  if (!api) return;
  const existing = api.getPanel(WORKSPACE_MAIN_PANEL_ID);
  if (existing) {
    existing.api?.setTitle?.(workspaceTitle(workspaceId));
    return existing;
  }
  return api.addPanel({
    id: WORKSPACE_MAIN_PANEL_ID,
    component: 'workspaceMain',
    title: workspaceTitle(workspaceId),
    closable: false,
  });
}

/**
 * Wraps a full-screen workspace in a dock host so Image Editor / Materials /
 * Textures / Particles can float over it or dock beside the main content.
 */
export function WorkspaceToolDock({ workspaceId, children }) {
  const { setToolDockApi, clearToolDockApiIf, patch } = useLayout();
  const { settings } = useEditorSettings();
  const openAlreadyTabbed = settings.openAlreadyTabbed === true;

  const { layout } = useLayout();
  const layoutRef = useRef({ workspaceId, uiScale: layout.uiScale });
  const patchRef = useRef(patch);
  useEffect(() => {
    layoutRef.current = { workspaceId, uiScale: layout.uiScale };
  }, [workspaceId, layout.uiScale]);
  useEffect(() => {
    patchRef.current = patch;
  }, [patch]);

  const disposablesRef = useRef([]);
  const apiRef = useRef(null);
  const hostRef = useRef(null);
  const [readyApi, setReadyApi] = useState(null);
  // Top-bar tool buttons patch layout.*Visible when they open a window. Drive the
  // tab-bar class from those flags so a missed dock event cannot hide float chrome.
  const hasToolPanels = WORKSPACE_TOOL_PANEL_IDS.some((id) => Boolean(layout[`${id}Visible`]));
  const openRequest = usePanelOpenRequest();

  const syncToolPanelFlag = useCallback((api) => {
    // Drive top-bar highlights through layout (same React tree — survives HMR).
    patchRef.current?.(toolEditorVisibilityFromApi(api));
  }, []);

  useEffect(() => {
    const disposeGrab = installFloatingGrabTracking();
    installFloatingUiScaleCorrection();
    const disposeTabDock = installFloatingTabDock();
    return () => {
      disposeGrab();
      disposeTabDock();
    };
  }, []);

  useEffect(() => {
    if (!readyApi) return undefined;
    return bindFloatingTabDockApi(readyApi, { persist: () => {} });
  }, [readyApi]);

  useEffect(() => {
    if (!readyApi) return;
    ensureWorkspaceMainPanel(readyApi, workspaceId);
  }, [readyApi, workspaceId]);

  useEffect(() => {
    if (!readyApi) return;
    const panel = openRequest?.panel;
    if (!panel || !WORKSPACE_TOOL_PANEL_IDS.includes(panel)) return;
    // Level dock owns the same request ids when switching to Level; only handle
    // while this host is the active tool surface (non-Level workspace).
    consumePanelOpenRequest();
    const scale = viewScaleFactor(layoutRef.current.uiScale);
    const opts = { scale, openAlreadyTabbed };
    if (panel === 'materialEditor') openMaterialEditorPanel(readyApi, null, opts);
    else if (panel === 'prefabEditor') openPrefabEditorPanel(readyApi, null, opts);
    else if (panel === 'particleEditor') openParticleEditorPanel(readyApi, null, opts);
    else if (panel === 'skyboxEditor') openSkyboxEditorPanel(readyApi, null, opts);
    else if (panel === 'lensflareEditor') openLensflareEditorPanel(readyApi, null, opts);
    else if (panel === 'textureEditor') openTextureEditorPanel(readyApi, null, opts);
    else if (panel === 'imageEditor') openImageEditorPanel(readyApi, opts);
    else if (panel === 'charactersEditor' || panel === 'animationEditor' || panel === 'videoEditor') {
      openFloatingEditorByKey(readyApi, panel, opts);
    }
    queueMicrotask(() => scanFloatingTitlebarChrome());
    syncToolPanelFlag(readyApi);
  }, [readyApi, openRequest, openAlreadyTabbed, syncToolPanelFlag]);

  const bindApi = useCallback((api) => {
    patchDockFloatingGroupApi(api);
    apiRef.current = api;
    setLiveToolDockApi(api);
    setToolDockApi(api);
    setReadyApi(api);
  }, [setToolDockApi]);

  // Subscribe after readyApi so Strict Mode's onReady-once remount still hears add/remove.
  useEffect(() => {
    if (!readyApi) return undefined;
    const api = readyApi;
    for (const d of disposablesRef.current) {
      try { d.dispose?.(); } catch { /* ignore */ }
    }
    disposablesRef.current = [];

    const tearOff = createDockTabTearOffController(api, { persistDockLayout: () => {} });
    const floatRoot = hostRef.current
      || api.element?.closest?.('.bb-dock-host')
      || api.element?.parentElement
      || api.element;
    const detachFloatClose = attachFloatingTitlebarClose(api, floatRoot, {
      // Float X uses group.api.close(), which often skips onDidRemovePanel.
      onClosed: (closedApi) => syncToolPanelFlag(closedApi),
    });
    const detachTabClose = attachAssetTabClose(api, floatRoot);

    disposablesRef.current.push(
      ...tearOff.disposables,
      { dispose: detachFloatClose },
      { dispose: detachTabClose },
      api.onDidRemovePanel((panel) => {
        if (panel?.id === WORKSPACE_MAIN_PANEL_ID) {
          window.setTimeout(() => {
            if (apiRef.current === api && !api.getPanel(WORKSPACE_MAIN_PANEL_ID)) {
              ensureWorkspaceMainPanel(api, layoutRef.current.workspaceId);
            }
          }, 0);
        }
        syncToolPanelFlag(api);
      }),
      api.onDidAddPanel(() => {
        syncToolPanelFlag(api);
      }),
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
    syncToolPanelFlag(api);

    return () => {
      for (const d of disposablesRef.current) {
        try { d.dispose?.(); } catch { /* ignore */ }
      }
      disposablesRef.current = [];
    };
  }, [readyApi, syncToolPanelFlag]);

  const onReady = useCallback((event) => {
    const { api } = event;
    bindApi(api);
    api.clear();
    ensureWorkspaceMainPanel(api, layoutRef.current.workspaceId);
    if (!getImageEditState().source) closePanelByKey(api, 'imageEditor');
    const scale = viewScaleFactor(layoutRef.current.uiScale);
    fitOpenImageEditorWindow(api, scale);
    fitOpenAssetEditorWindows(api, scale);
    syncToolPanelFlag(api);
    // Prefer the workspace body over a leftover Image Editor / Materials tab.
    activateWorkspaceMainPanel(api);
  }, [bindApi, syncToolPanelFlag]);

  // Keep the layout ref / live API owned by this dock instance (Strict Mode safe).
  useEffect(() => {
    if (!readyApi) return undefined;
    setLiveToolDockApi(readyApi);
    setToolDockApi(readyApi);
    return () => {
      clearLiveToolDockApiIf(readyApi);
      clearToolDockApiIf?.(readyApi);
    };
  }, [readyApi, setToolDockApi, clearToolDockApiIf]);

  useEffect(() => () => {
    patchRef.current?.({
      materialEditorVisible: false,
      prefabEditorVisible: false,
      textureEditorVisible: false,
      particleEditorVisible: false,
      skyboxEditorVisible: false,
      lensflareEditorVisible: false,
      imageEditorVisible: false,
      charactersEditorVisible: false,
      animationEditorVisible: false,
      videoEditorVisible: false,
    });
  }, []);

  return (
    <WorkspaceToolContentContext.Provider value={children}>
      <div
        className={`bb-workspace bb-workspace--dock bb-workspace-tool-dock${hasToolPanels ? ' has-tool-panels' : ''}`}
      >
        <div className="bb-dock-host" ref={hostRef}>
          <DockviewReact
            className="bb-dockview"
            theme={bloodboundDockTheme}
            components={workspaceToolDockComponents}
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
        </div>
      </div>
    </WorkspaceToolContentContext.Provider>
  );
}
