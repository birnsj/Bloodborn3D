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
import { AiAssetsWorkspace } from '../aiAssets/AiAssetsWorkspace.jsx';
import { CharactersWorkspace } from '../characters/CharactersWorkspace.jsx';
import { AnimationWorkspace } from '../animation/AnimationWorkspace.jsx';
import { ProjectArtWorkspace } from '../projectArt/ProjectArtWorkspace.jsx';
import { LensflareWorkspace } from '../lensflare/LensflareWorkspace.jsx';
import { SkyboxWorkspace } from '../skybox/SkyboxWorkspace.jsx';
import { VideoEditorWorkspace } from '../videoEditor/VideoEditorWorkspace.jsx';
import { ProjectArtFloatViewer } from '../projectArt/ProjectArtFloatViewer.jsx';
import { ImageEditLauncher } from '../imageEdit/ImageEditLauncher.jsx';
import { HoverHelpLayer } from '../../ui/hoverHelp/HoverHelpContext.jsx';
import { TutorialCoachMark } from '../../tutorials/TutorialCoachMark.jsx';
import { AcademyTourBanner } from '../../tutorials/AcademyTourBanner.jsx';
import { AcademyTourCursor } from '../../tutorials/AcademyTourCursor.jsx';
import { AskChatgptPanel } from '../askChatgpt/AskChatgptPanel.jsx';
import { AssetFolderRevealListener } from '../assets/AssetFolderRevealListener.jsx';

export function EditorShell() {
  const { layout, setDockApi } = useLayout();
  const isLevel = layout.workspace === 'level';
  const isProjectArt = layout.workspace === 'projectArt';
  const isAiAssets = layout.workspace === 'ai';
  const isLensflare = layout.workspace === 'lensflare';
  const isSkybox = layout.workspace === 'skybox';
  const isCharacters = layout.workspace === 'characters';
  const isAnimation = layout.workspace === 'animation';
  const isVideo = layout.workspace === 'video';
  const scale = viewScaleFactor(layout.uiScale);

  useEffect(() => {
    if (!isLevel) setDockApi(null);
  }, [isLevel, setDockApi]);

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

        {isLevel ? (
          <>
            <LevelToolBar />
            <div className="bb-workspace bb-workspace--dock">
              <LevelDockWorkspace />
            </div>
          </>
        ) : isProjectArt ? (
          <ProjectArtWorkspace />
        ) : isAiAssets ? (
          <AiAssetsWorkspace />
        ) : isLensflare ? (
          <LensflareWorkspace />
        ) : isSkybox ? (
          // The Skybox top bar is rendered by SkyboxWorkspace, so it can bind to the sky scene
          // editor (its own grid and snap) when that view is open.
          <SkyboxWorkspace />
        ) : isCharacters ? (
          <CharactersWorkspace />
        ) : isAnimation ? (
          <AnimationWorkspace />
        ) : isVideo ? (
          <VideoEditorWorkspace />
        ) : (
          <PlaceholderWorkspace workspaceId={layout.workspace} />
        )}

        <StatusBar />
        <HoverHelpLayer />
        <ProjectArtFloatViewer />
        <ImageEditLauncher />
        <AskChatgptPanel />
        <AssetFolderRevealListener />
        <AcademyTourBanner />
        <AcademyTourCursor />
        <TutorialCoachMark />
      </div>
    </div>
  );
}
