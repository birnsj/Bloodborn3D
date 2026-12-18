import { useEffect } from 'react';
import { useLayout } from './LayoutContext.jsx';
import { viewScaleFactor } from './viewScale.js';
import { AppMenuBar } from './AppMenuBar.jsx';
import { MeasuringRigBar } from './MeasuringRigBar.jsx';
import { WorkspaceNav } from './WorkspaceNav.jsx';
import { LevelToolBar } from './LevelToolBar.jsx';
import { StatusBar } from './StatusBar.jsx';
import { PlaceholderWorkspace } from './PlaceholderWorkspace.jsx';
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
import { AssetFolderRevealListener } from '../assets/AssetFolderRevealListener.jsx';
import { isToolDockWorkspace } from './workspaceToolDock.js';
import {
  LazyAiAssetsWorkspace,
  LazyAnimationWorkspace,
  LazyCanvasWorkspace,
  LazyCharactersWorkspace,
  LazyProjectArtWorkspace,
  LazyVideoEditorWorkspace,
  LazyWorkspaceHost,
} from './lazyWorkspaces.jsx';
import { preloadWorkspacesWhenIdle } from './lazyWorkspaceLoaders.js';

function wrapToolDock(workspaceId, node) {
  return (
    <WorkspaceToolDock workspaceId={workspaceId}>
      {node}
    </WorkspaceToolDock>
  );
}

export function EditorShell() {
  const { layout, setDockApi, setToolDockApi } = useLayout();
  const isLevel = layout.workspace === 'level';
  const isProjectArt = layout.workspace === 'projectArt';
  const isAiAssets = layout.workspace === 'ai';
  const isCharacters = layout.workspace === 'characters';
  const isAnimation = layout.workspace === 'animation';
  const isVideo = layout.workspace === 'video';
  const isCanvas = layout.workspace === 'canvas';
  const scale = viewScaleFactor(layout.uiScale);

  // After first paint, fetch the other workspace chunks in the background.
  useEffect(() => preloadWorkspacesWhenIdle(), []);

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
    return () => {
      window.removeEventListener('wheel', blockBrowserZoom);
      window.removeEventListener('keydown', blockKeyZoom);
    };
  }, []);

  let workspaceBody;
  if (isLevel) {
    workspaceBody = (
      <>
        <LevelToolBar />
        <div className="bb-workspace bb-workspace--dock">
          <LevelDockWorkspace />
        </div>
      </>
    );
  } else if (isProjectArt) {
    workspaceBody = wrapToolDock('projectArt', <LazyWorkspaceHost label="Project Art"><LazyProjectArtWorkspace /></LazyWorkspaceHost>);
  } else if (isAiAssets) {
    workspaceBody = wrapToolDock('ai', <LazyWorkspaceHost label="AI Assets"><LazyAiAssetsWorkspace /></LazyWorkspaceHost>);
  } else if (isCharacters) {
    workspaceBody = wrapToolDock('characters', <LazyWorkspaceHost label="Characters"><LazyCharactersWorkspace /></LazyWorkspaceHost>);
  } else if (isAnimation) {
    workspaceBody = wrapToolDock('animation', <LazyWorkspaceHost label="Animation"><LazyAnimationWorkspace /></LazyWorkspaceHost>);
  } else if (isVideo) {
    workspaceBody = wrapToolDock('video', <LazyWorkspaceHost label="Video Editor"><LazyVideoEditorWorkspace /></LazyWorkspaceHost>);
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
        <MeasuringRigBar />

        {workspaceBody}

        <StatusBar />
        <HoverHelpLayer />
        <ProjectArtFloatViewer />
        <ImageEditLauncher />
        <AskChatgptPanel />
        <AssetFolderRevealListener />
        {/* Global so Whiteboard Save mesh can open the folder picker without leaving Canvas. */}
        <AiAssetDestinationHost />
        <AcademyTourBanner />
        <AcademyTourCursor />
        <TutorialCoachMark />
      </div>
    </div>
  );
}
