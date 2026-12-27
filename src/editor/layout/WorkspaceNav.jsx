import { Fragment } from 'react';
import { WORKSPACE_ICON_COLORS } from '../../assets/assetKindColors.js';
import { IconGlobe, IconImageEdit, IconLight, IconParticles, IconTexture } from '../../ui/icons.jsx';
import { WORKSPACE_ICONS } from '../../ui/workspaceIcons.js';
import { tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { TOOL_DISPLAY_NAME, TOOL_MARK_URL } from '../productIdentity.js';
import { useLayout } from './LayoutContext.jsx';
import {
  activateViewportPanel,
  activateWorkspaceMainPanel,
  closeAllWorkspaceToolPanels,
  closePanelByKey,
  DOCK_PANELS,
  isFloatingPanelFrontmost,
} from './dockLayout.js';
import { requestPanelOpen } from './panelOpenRequest.js';
import { dockablePanelForWorkspace, isDockableWorkspace, isToolDockWorkspace } from './workspaceToolDock.js';
import { useOpenDockableEditor } from './useOpenDockableEditor.js';
import { useOpenMaterialEditor } from '../materials/useOpenMaterialEditor.js';
import { useOpenPrefabEditor } from '../prefabs/useOpenPrefabEditor.js';
import { useOpenParticleEditor } from '../particles/useOpenParticleEditor.js';
import { useOpenSkyboxEditor } from '../skybox/useOpenSkyboxEditor.js';
import { useOpenLensflareEditor } from '../lensflare/useOpenLensflareEditor.js';
import { useOpenTextureEditor } from '../assets/useOpenTextureEditor.js';
import { useOpenImageEditor } from '../imageEdit/useOpenImageEditor.js';
import { getLiveToolDockApi } from './liveToolDockApi.js';

function TabIcon({ color, children }) {
  return (
    <span className="bb-workspace-tab__icon" style={color ? { color } : undefined} aria-hidden>
      {children}
    </span>
  );
}

/** Workspaces with real editor UI today (others are shell placeholders).
 *  Materials is a tool-dock button, not a WORKSPACES id — do not list it here. */
const LIVE_WORKSPACES = new Set([
  'level',
  'projectArt',
  'ai',
  'characters',
  'animation',
  'video',
  'canvas',
]);

const DOCKABLE_VISIBLE_KEY = {
  characters: 'charactersEditorVisible',
  animation: 'animationEditorVisible',
  video: 'videoEditorVisible',
};

function workspaceTutorialId(id) {
  if (id === 'level') return 'workspace.level';
  if (id === 'projectArt') return 'workspace.projectArt';
  if (id === 'ai') return 'workspace.ai';
  if (id === 'characters') return 'workspace.characters';
  if (id === 'animation') return 'workspace.animation';
  if (id === 'canvas') return 'workspace.canvas';
  if (id === 'video') return 'workspace.video';
  return 'workspace.placeholder';
}

/** Asset editors are Level / workspace tool-dock panels (not workspaces); tools sit after Level Editor.
 *  Materials / Textures / Image Works / Visual FX / Sky Works / Lensflare open as floating tool windows (drag onto a strip to dock).
 *  Placeholder workspaces (Visual Scripting, Dialogue, UI Editor) stay at the end of the bar. */
const EDITOR_TABS_AFTER = 'level';

const TOOL_VISIBLE_KEY = {
  materialEditor: 'materialEditorVisible',
  prefabEditor: 'prefabEditorVisible',
  textureEditor: 'textureEditorVisible',
  particleEditor: 'particleEditorVisible',
  skyboxEditor: 'skyboxEditorVisible',
  lensflareEditor: 'lensflareEditorVisible',
  imageEditor: 'imageEditorVisible',
};

export function WorkspaceNav() {
  const {
    layout, patch, setWorkspace, workspaces, dockApiRef, toolDockApiRef,
  } = useLayout();
  const openMaterialEditor = useOpenMaterialEditor();
  const openPrefabEditor = useOpenPrefabEditor();
  const openParticleEditor = useOpenParticleEditor();
  const openSkyboxEditor = useOpenSkyboxEditor();
  const openLensflareEditor = useOpenLensflareEditor();
  const openTextureEditor = useOpenTextureEditor();
  const openImageEditor = useOpenImageEditor();
  const openCharactersEditor = useOpenDockableEditor('characters');
  const openAnimationEditor = useOpenDockableEditor('animation');
  const openVideoEditor = useOpenDockableEditor('video');
  const dockableOpeners = {
    characters: openCharactersEditor,
    animation: openAnimationEditor,
    video: openVideoEditor,
  };
  const MaterialsIcon = WORKSPACE_ICONS.materials;
  const PrefabsIcon = WORKSPACE_ICONS.prefabs;
  // Layout flags are the source of truth for top-bar tool highlights (tool dock + Level dock).
  const tools = {
    materialEditor: Boolean(layout.materialEditorVisible),
    prefabEditor: Boolean(layout.prefabEditorVisible),
    textureEditor: Boolean(layout.textureEditorVisible),
    particleEditor: Boolean(layout.particleEditorVisible),
    skyboxEditor: Boolean(layout.skyboxEditorVisible),
    lensflareEditor: Boolean(layout.lensflareEditorVisible),
    imageEditor: Boolean(layout.imageEditorVisible),
  };

  const activeDockApi = () => {
    if (isToolDockWorkspace(layout.workspace)) {
      // Fall back to the live dock when Strict Mode / HMR cleared the ref.
      return toolDockApiRef?.current || getLiveToolDockApi() || null;
    }
    if (layout.workspace === 'level') return dockApiRef?.current || null;
    return null;
  };

  const leaveToolEditors = async (api) => {
    if (!api) return false;
    if (!(await closeAllWorkspaceToolPanels(api))) return false;
    if (layout.workspace === 'level') activateViewportPanel(api);
    else activateWorkspaceMainPanel(api);
    // group.api.close() can leave getPanel stale for a tick — clear highlights now.
    patch({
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
    return true;
  };

  // Level Editor always lands on the Viewport tab, even when a Material / Texture Editor
  // tab beside it is showing. From another workspace the dock does it once it is ready.
  const showLevelViewport = () => {
    const api = dockApiRef?.current;
    if (api && layout.workspace === 'level') {
      void leaveToolEditors(api);
      return;
    }
    requestPanelOpen({ panel: 'viewport' });
    void setWorkspace('level');
  };

  // Re-clicking Characters (etc.) while Particles/Materials is open must leave the tool
  // editor — otherwise Characters stays highlighted and the float/tab keeps you stuck.
  const showToolDockMain = (id) => {
    const api = toolDockApiRef?.current || getLiveToolDockApi();
    if (api && layout.workspace === id) {
      void leaveToolEditors(api);
      return;
    }
    void setWorkspace(id);
  };

  const toggleDockableEditor = (id) => {
    const panelKey = dockablePanelForWorkspace(id);
    const visibleKey = DOCKABLE_VISIBLE_KEY[id];
    const api = activeDockApi();
    const isOpen = Boolean(visibleKey && layout[visibleKey]);
    if (api && isOpen && panelKey) {
      const panel = api.getPanel?.(panelKey);
      const floating = panel?.group?.api?.location?.type === 'floating';
      if (floating && panel && !isFloatingPanelFrontmost(panel)) {
        dockableOpeners[id]?.();
        return;
      }
      void Promise.resolve(closePanelByKey(api, panelKey)).then((ok) => {
        if (ok === false) return;
        if (layout.workspace === 'level') activateViewportPanel(api);
        else activateWorkspaceMainPanel(api);
        if (visibleKey) patch({ [visibleKey]: false });
      });
      return;
    }
    dockableOpeners[id]?.();
    if (visibleKey) patch({ [visibleKey]: true });
  };

  const onWorkspaceClick = (id) => {
    if (id === 'level') showLevelViewport();
    else if (isDockableWorkspace(id)) toggleDockableEditor(id);
    else if (isToolDockWorkspace(id)) showToolDockMain(id);
    else void setWorkspace(id);
  };

  const toggleToolEditor = (panelKey, openFn) => {
    const api = activeDockApi();
    const isOpen = Boolean(tools[panelKey]);
    if (api && isOpen) {
      // Buried under another tool float: raise it. Only close when already on top
      // (or docked). Otherwise Particles "doesn't come up" when Materials covers it.
      const panel = api.getPanel?.(DOCK_PANELS[panelKey]?.id);
      const floating = panel?.group?.api?.location?.type === 'floating';
      if (floating && panel && !isFloatingPanelFrontmost(panel)) {
        openFn();
        return;
      }
      void Promise.resolve(closePanelByKey(api, panelKey)).then((ok) => {
        if (ok === false) return;
        if (layout.workspace === 'level') activateViewportPanel(api);
        else activateWorkspaceMainPanel(api);
        const visibleKey = TOOL_VISIBLE_KEY[panelKey];
        if (visibleKey) patch({ [visibleKey]: false });
      });
      return;
    }
    openFn();
    // Optimistic highlight before dock events catch up.
    const visibleKey = TOOL_VISIBLE_KEY[panelKey];
    if (visibleKey) patch({ [visibleKey]: true });
  };

  const toolButton = (panelKey, label, openFn, {
    icon = null,
    tutorialId = null,
    titleOpen,
    titleClosed,
  }) => (
    <button
      type="button"
      className={`bb-workspace-tool${tools[panelKey] ? ' is-open' : ''}`}
      title={tools[panelKey] ? titleOpen : titleClosed}
      aria-pressed={tools[panelKey]}
      onClick={() => toggleToolEditor(panelKey, openFn)}
      {...(tutorialId ? tutorialProps(tutorialId) : {})}
    >
      {icon}
      <span>{label}</span>
    </button>
  );

  return (
    <nav className="bb-workspace-nav" aria-label="Workspaces">
      <img
        className="bb-workspace-nav__logo"
        src={TOOL_MARK_URL}
        alt={TOOL_DISPLAY_NAME}
        draggable={false}
      />
      {workspaces.map((ws) => {
        const Icon = WORKSPACE_ICONS[ws.id];
        // Workspace stays lit even when a tool window is open (tools use their own pressed style).
        const dockable = isDockableWorkspace(ws.id);
        const dockableOpen = dockable && Boolean(layout[DOCKABLE_VISIBLE_KEY[ws.id]]);
        const active = dockable ? dockableOpen : layout.workspace === ws.id;
        const live = LIVE_WORKSPACES.has(ws.id);
        return (
          <Fragment key={ws.id}>
            <button
              type="button"
              className={`bb-workspace-tab${active ? (dockable ? ' is-open' : ' is-active') : ''}`}
              onClick={() => onWorkspaceClick(ws.id)}
              title={live ? ws.label : `${ws.label} (extension point)`}
              {...tutorialProps(workspaceTutorialId(ws.id))}
            >
              {Icon ? (
                <TabIcon color={WORKSPACE_ICON_COLORS[ws.id]}>
                  <Icon />
                </TabIcon>
              ) : null}
              <span>{ws.label}</span>
            </button>
            {ws.id === EDITOR_TABS_AFTER ? (
              <>
                <span className="bb-workspace-nav__sep" aria-hidden="true" />
                <div className="bb-workspace-tools" role="group" aria-label="Asset tool windows">
                  <span className="bb-workspace-tools__label" aria-hidden="true">Tools</span>
                  {toolButton('materialEditor', 'Materials', () => openMaterialEditor(), {
                    icon: MaterialsIcon ? (
                      <TabIcon color={WORKSPACE_ICON_COLORS.materials}>
                        <MaterialsIcon />
                      </TabIcon>
                    ) : null,
                    titleOpen: 'Close the Material Editor',
                    titleClosed: 'Open the Material Editor window',
                  })}
                  {toolButton('prefabEditor', 'Prefabs', () => openPrefabEditor(), {
                    icon: PrefabsIcon ? (
                      <TabIcon color={WORKSPACE_ICON_COLORS.prefabs}>
                        <PrefabsIcon />
                      </TabIcon>
                    ) : null,
                    titleOpen: 'Close the Prefab Editor',
                    titleClosed: 'Open the Prefab Editor window',
                  })}
                  {toolButton('textureEditor', 'Textures', () => openTextureEditor(), {
                    icon: (
                      <TabIcon color={WORKSPACE_ICON_COLORS.textures}>
                        <IconTexture />
                      </TabIcon>
                    ),
                    titleOpen: 'Close the Texture Editor',
                    titleClosed: 'Open the Texture Editor window',
                  })}
                  {toolButton('imageEditor', 'Image Works', () => openImageEditor(), {
                    icon: (
                      <TabIcon color={WORKSPACE_ICON_COLORS.imageEdit}>
                        <IconImageEdit />
                      </TabIcon>
                    ),
                    titleOpen: 'Close Image Works',
                    titleClosed: 'Open the Image Works window',
                  })}
                  {toolButton('particleEditor', 'Visual FX', () => openParticleEditor(), {
                    icon: (
                      <TabIcon color={WORKSPACE_ICON_COLORS.particles}>
                        <IconParticles />
                      </TabIcon>
                    ),
                    titleOpen: 'Close Visual FX',
                    titleClosed: 'Open the Visual FX window',
                  })}
                  {toolButton('skyboxEditor', 'Sky Works', () => openSkyboxEditor(), {
                    icon: (
                      <TabIcon color={WORKSPACE_ICON_COLORS.skybox}>
                        <IconGlobe />
                      </TabIcon>
                    ),
                    tutorialId: 'workspace.skybox',
                    titleOpen: 'Close Sky Works',
                    titleClosed: 'Open the Sky Works window',
                  })}
                  {toolButton('lensflareEditor', 'Light Works', () => openLensflareEditor(), {
                    icon: (
                      <TabIcon color={WORKSPACE_ICON_COLORS.lensflare}>
                        <IconLight />
                      </TabIcon>
                    ),
                    tutorialId: 'workspace.lensflare',
                    titleOpen: 'Close Light Works',
                    titleClosed: 'Open the Light Works window',
                  })}
                </div>
              </>
            ) : null}
          </Fragment>
        );
      })}
    </nav>
  );
}
