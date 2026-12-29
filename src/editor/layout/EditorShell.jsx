import { useEffect } from 'react';
import { useLayout } from './LayoutContext.jsx';
import { viewScaleFactor } from './viewScale.js';
import { AppMenuBar } from './AppMenuBar.jsx';
import { WorkspaceNav } from './WorkspaceNav.jsx';
import { LevelToolBar } from './LevelToolBar.jsx';
import { StatusBar } from './StatusBar.jsx';
import { EditorBootOverlay } from './EditorBootOverlay.jsx';
import { MinimizedWindowTray } from './MinimizedWindowTray.jsx';
import { PlaceholderWorkspace } from './PlaceholderWorkspace.jsx';
import { EditorIdentityBar } from './EditorIdentityBar.jsx';
import { LevelDockWorkspace } from './LevelDockWorkspace.jsx';
import { WorkspaceToolDock } from './WorkspaceToolDock.jsx';
import { AiAssetDestinationHost } from '../aiAssets/AiAssetDestinationDialog.jsx';
import { ProjectArtFloatViewer } from '../projectArt/ProjectArtFloatViewer.jsx';
import { ImageEditLauncher } from '../imageEdit/ImageEditLauncher.jsx';
import { HoverHelpLayer } from '../../ui/hoverHelp/HoverHelpContext.jsx';
import { TutorialCoachMark } from '../../tutorials/TutorialCoachMark.jsx';
import { AcademyTourBanner } from '../../tutorials/AcademyTourBanner.jsx';
import { AcademyTourCursor } from '../../tutorials/AcademyTourCursor.jsx';
import { AskChatgptPanel } from '../askChatgpt/AskChatgptPanel.jsx';
import { ModularPieceEditorHost } from '../modularPieces/ModularPieceEditorHost.jsx';
import { LineProducerHost } from '../lineProducer/LineProducerHost.jsx';
import { AssetFolderRevealListener } from '../assets/AssetFolderRevealListener.jsx';
import { OutlinerFolderRevealListener } from '../OutlinerFolderRevealListener.jsx';
import { isToolDockWorkspace } from './workspaceToolDock.js';
import {
  LazyAiAssetsWorkspace,
  LazyCanvasWorkspace,
  LazyProjectArtWorkspace,
  LazyWorkspaceHost,
} from './lazyWorkspaces.jsx';
import { preloadWorkspacesWhenIdle } from './lazyWorkspaceLoaders.js';
import { installHorizontalBarScroll } from '../../ui/horizontalBarScroll.js';
import { installUnsavedWorkGuard } from '../persistence/unsavedWork.js';
import { flushDiskSaves } from '../persistence/diskSaveQueue.js';
import { installAssetClosePrompt } from '../persistence/assetCloseGuard.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { connectAllAiProviders } from '../aiAssets/connectAiProviders.js';

function wrapToolDock(workspaceId, node) {
  return (
    <WorkspaceToolDock workspaceId={workspaceId}>
      {node}
    </WorkspaceToolDock>
  );
}

export function EditorShell() {
  const { layout, setDockApi, setToolDockApi } = useLayout();
  const { unsavedClose } = useEditorDialogs();
  const isLevel = layout.workspace === 'level';
  const isProjectArt = layout.workspace === 'projectArt';
  const isAiAssets = layout.workspace === 'ai';
  const isCanvas = layout.workspace === 'canvas';
  const scale = viewScaleFactor(layout.uiScale);

  // After first paint, fetch the other workspace chunks in the background.
  useEffect(() => preloadWorkspacesWhenIdle(), []);

  // Check stored AI provider logins on start. Does not open Log in or spend.
  useEffect(() => {
    void connectAllAiProviders();
  }, []);

  // Ask before closing the tab while anything besides the level is unsaved (the level guards itself).
  useEffect(() => installUnsavedWorkGuard({ onLeaving: () => void flushDiskSaves() }), []);

  // Closing a dirty asset editor asks first. Save writes only when the user chooses Save.
  useEffect(() => installAssetClosePrompt((guard, { switching = false } = {}) => unsavedClose(
    guard.canSave
      ? `${guard.label || 'This asset'} has unsaved changes. Save before ${switching ? 'continuing' : 'closing'}?`
      : `${guard.label || 'This asset'} has unsaved changes. ${switching ? 'Continue' : 'Close'} and discard them?`,
    {
      title: 'Unsaved changes',
      canSave: guard.canSave !== false,
      confirmLabel: guard.canSave === false ? "Don't Save" : 'Save',
      discardLabel: "Don't Save",
      cancelLabel: 'Cancel',
    },
  )), [unsavedClose]);

  useEffect(() => {
    if (!isLevel) setDockApi(null);
  }, [isLevel, setDockApi]);

  useEffect(() => {
    if (!isToolDockWorkspace(layout.workspace)) setToolDockApi(null);
  }, [layout.workspace, setToolDockApi]);

  // Block browser Ctrl/Cmd+wheel zoom so it cannot break the layout.
  // UI scale is View-menu only (STA behavior).
  useEffect(() => {
    const blockBrowserZoom = (event) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
      }
    };
    const blockKeyZoom = (event) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key === '+' || event.key === '-' || event.key === '=' || event.key === '0') {
        event.preventDefault();
      }
    };
    window.addEventListener('wheel', blockBrowserZoom, { passive: false });
    window.addEventListener('keydown', blockKeyZoom, { passive: false });
    const stopHorizontalBars = installHorizontalBarScroll(window);
    return () => {
      window.removeEventListener('wheel', blockBrowserZoom);
      window.removeEventListener('keydown', blockKeyZoom);
      stopHorizontalBars();
    };
  }, []);

  let workspaceBody;
  if (isLevel) {
    workspaceBody = (
      <>
        <LevelToolBar />
        <div className="bb-workspace bb-workspace--dock">
          <EditorIdentityBar editorId="level" />
          <LevelDockWorkspace />
        </div>
      </>
    );
  } else if (isProjectArt) {
    workspaceBody = wrapToolDock('projectArt', <LazyWorkspaceHost label="Project Art"><LazyProjectArtWorkspace /></LazyWorkspaceHost>);
  } else if (isAiAssets) {
    workspaceBody = wrapToolDock('ai', <LazyWorkspaceHost label="AI Assets"><LazyAiAssetsWorkspace /></LazyWorkspaceHost>);
  } else if (isCanvas) {
    workspaceBody = wrapToolDock('canvas', <LazyWorkspaceHost label="Canvas"><LazyCanvasWorkspace /></LazyWorkspaceHost>);
  } else {
    workspaceBody = <PlaceholderWorkspace workspaceId={layout.workspace} />;
  }

  return (
    <div className="bb-stage-viewport">
      <div
        className="bb-app"
        style={{
          width: `${100 / scale}%`,
          height: `${100 / scale}%`,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          ['--bb-ui-scale']: String(scale),
        }}
      >
        <AppMenuBar />
        <WorkspaceNav />

        {workspaceBody}

        <MinimizedWindowTray />
        <StatusBar />
        <HoverHelpLayer />
        <ProjectArtFloatViewer />
        <ImageEditLauncher />
        <AskChatgptPanel />
        <ModularPieceEditorHost />
        <LineProducerHost />
        <AssetFolderRevealListener />
        <OutlinerFolderRevealListener />
        {/* Global so Whiteboard Save mesh can open the folder picker without leaving Canvas. */}
        <AiAssetDestinationHost />
        <AcademyTourBanner />
        <AcademyTourCursor />
        <TutorialCoachMark />
        <EditorBootOverlay />
      </div>
    </div>
  );
}
