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
import { AiAssetsWorkspace } from '../aiAssets/AiAssetsWorkspace.jsx';
import { AiAssetDestinationHost } from '../aiAssets/AiAssetDestinationDialog.jsx';
import { CharactersWorkspace } from '../characters/CharactersWorkspace.jsx';
import { AnimationWorkspace } from '../animation/AnimationWorkspace.jsx';
import { ProjectArtWorkspace } from '../projectArt/ProjectArtWorkspace.jsx';
import { LensflareWorkspace } from '../lensflare/LensflareWorkspace.jsx';
import { SkyboxWorkspace } from '../skybox/SkyboxWorkspace.jsx';
import { VideoEditorWorkspace } from '../videoEditor/VideoEditorWorkspace.jsx';
import { CanvasWorkspace } from '../canvas/CanvasWorkspace.jsx';
import { ProjectArtFloatViewer } from '../projectArt/ProjectArtFloatViewer.jsx';
import { ImageEditLauncher } from '../imageEdit/ImageEditLauncher.jsx';
import { HoverHelpLayer } from '../../ui/hoverHelp/HoverHelpContext.jsx';
import { TutorialCoachMark } from '../../tutorials/TutorialCoachMark.jsx';
import { AcademyTourBanner } from '../../tutorials/AcademyTourBanner.jsx';
import { AcademyTourCursor } from '../../tutorials/AcademyTourCursor.jsx';
import { AskChatgptPanel } from '../askChatgpt/AskChatgptPanel.jsx';
import { AssetFolderRevealListener } from '../assets/AssetFolderRevealListener.jsx';
import { isToolDockWorkspace } from './workspaceToolDock.js';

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
  const isLensflare = layout.workspace === 'lensflare';
  const isSkybox = layout.workspace === 'skybox';
  const isCharacters = layout.workspace === 'characters';
  const isAnimation = layout.workspace === 'animation';
  const isVideo = layout.workspace === 'video';
  const isCanvas = layout.workspace === 'canvas';
  const scale = viewScaleFactor(layout.uiScale);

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
    workspaceBody = wrapToolDock('projectArt', <ProjectArtWorkspace />);
  } else if (isAiAssets) {
    workspaceBody = wrapToolDock('ai', <AiAssetsWorkspace />);
  } else if (isLensflare) {
    workspaceBody = wrapToolDock('lensflare', <LensflareWorkspace />);
  } else if (isSkybox) {
    // The Skybox top bar is rendered by SkyboxWorkspace, so it can bind to the sky scene
    // editor (its own grid and snap) when that view is open.
    workspaceBody = wrapToolDock('skybox', <SkyboxWorkspace />);
  } else if (isCharacters) {
    workspaceBody = wrapToolDock('characters', <CharactersWorkspace />);
  } else if (isAnimation) {
    workspaceBody = wrapToolDock('animation', <AnimationWorkspace />);
  } else if (isVideo) {
    workspaceBody = wrapToolDock('video', <VideoEditorWorkspace />);
  } else if (isCanvas) {
    workspaceBody = wrapToolDock('canvas', <CanvasWorkspace />);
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
