import { Fragment } from 'react';
import { WORKSPACE_ICON_COLORS } from '../../assets/assetKindColors.js';
import { IconGlobe, IconImageEdit, IconLight, IconList, IconParticles, IconTexture } from '../../ui/icons.jsx';
import { WORKSPACE_ICONS } from '../../ui/workspaceIcons.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useLayout } from './LayoutContext.jsx';
import {
  activateViewportPanel,
  activateWorkspaceMainPanel,
  closeAllWorkspaceToolPanels,
  closePanelByKey,
} from './dockLayout.js';
import { requestPanelOpen } from './panelOpenRequest.js';
import { isToolDockWorkspace } from './workspaceToolDock.js';
import { useOpenMaterialEditor } from '../materials/useOpenMaterialEditor.js';
import { useOpenParticleEditor } from '../particles/useOpenParticleEditor.js';
import { useOpenSkyboxEditor } from '../skybox/useOpenSkyboxEditor.js';
import { useOpenLensflareEditor } from '../lensflare/useOpenLensflareEditor.js';
import { useOpenTextureEditor } from '../assets/useOpenTextureEditor.js';
import { useOpenImageEditor } from '../imageEdit/useOpenImageEditor.js';
import { getLiveToolDockApi } from './liveToolDockApi.js';

function TabIcon({ color, children }) {
  if (!color) return children;
  return (
    <span className="bb-workspace-tab__icon" style={{ color }} aria-hidden>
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

function workspaceHelpId(id) {
  if (id === 'level') return 'workspace.level';
  if (id === 'projectArt') return 'workspace.projectArt';
  if (id === 'ai') return 'workspace.ai';
  if (id === 'characters') return 'workspace.characters';
  if (id === 'animation') return 'workspace.animation';
  if (id === 'canvas') return 'workspace.canvas';
  // Video Editor tab stays quiet (panel chrome); Encyclopedia covers the workspace.
  if (id === 'video') return null;
  return 'workspace.placeholder';
}

/** Asset editors are Level / workspace tool-dock panels (not workspaces); buttons sit after World Map.
 *  Materials / Textures / Image Editor / Particles / Skybox / Lensflare open as floating tool windows (drag onto a strip to dock).
 *  Texture / Material / Image / Particle / Skybox / Lensflare Editor can be forced tabbed via Edit → Settings → Open floating windows already tabbed (Layers always floats). */
const EDITOR_TABS_AFTER = 'world';

export function WorkspaceNav() {
  const {
    layout, patch, setWorkspace, workspaces, dockApiRef, toolDockApiRef, togglePanel,
  } = useLayout();
  const openMaterialEditor = useOpenMaterialEditor();
  const openParticleEditor = useOpenParticleEditor();
  const openSkyboxEditor = useOpenSkyboxEditor();
  const openLensflareEditor = useOpenLensflareEditor();
  const openTextureEditor = useOpenTextureEditor();
  const openImageEditor = useOpenImageEditor();
  const MaterialsIcon = WORKSPACE_ICONS.materials;
  // Layout flags are the source of truth for top-bar highlights (tool dock + Level dock).
  const tools = {
    materialEditor: Boolean(layout.materialEditorVisible),
    textureEditor: Boolean(layout.textureEditorVisible),
    particleEditor: Boolean(layout.particleEditorVisible),
    skyboxEditor: Boolean(layout.skyboxEditorVisible),
    lensflareEditor: Boolean(layout.lensflareEditorVisible),
    imageEditor: Boolean(layout.imageEditorVisible),
  };
  const toolOpen = tools.materialEditor
    || tools.textureEditor
    || tools.particleEditor
    || tools.skyboxEditor
    || tools.lensflareEditor
    || tools.imageEditor;

  const activeDockApi = () => {
    if (isToolDockWorkspace(layout.workspace)) {
      // Fall back to the live dock when Strict Mode / HMR cleared the ref.
      return toolDockApiRef?.current || getLiveToolDockApi() || null;
    }
    if (layout.workspace === 'level') return dockApiRef?.current || null;
    return null;
  };

  const leaveToolEditors = (api) => {
    if (!api) return;
    closeAllWorkspaceToolPanels(api);
    if (layout.workspace === 'level') activateViewportPanel(api);
    else activateWorkspaceMainPanel(api);
    // group.api.close() can leave getPanel stale for a tick — clear highlights now.
    patch({
      materialEditorVisible: false,
      textureEditorVisible: false,
      particleEditorVisible: false,
      skyboxEditorVisible: false,
      lensflareEditorVisible: false,
      imageEditorVisible: false,
    });
  };

  // Level Editor always lands on the Viewport tab, even when a Material / Texture Editor
  // tab beside it is showing. From another workspace the dock does it once it is ready.
  const showLevelViewport = () => {
    const api = dockApiRef?.current;
    if (api && layout.workspace === 'level') {
      leaveToolEditors(api);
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
      leaveToolEditors(api);
      return;
    }
    void setWorkspace(id);
  };

  const onWorkspaceClick = (id) => {
    if (id === 'level') showLevelViewport();
    else if (isToolDockWorkspace(id)) showToolDockMain(id);
    else void setWorkspace(id);
  };

  const TOOL_VISIBLE_KEY = {
    materialEditor: 'materialEditorVisible',
    textureEditor: 'textureEditorVisible',
    particleEditor: 'particleEditorVisible',
    skyboxEditor: 'skyboxEditorVisible',
    lensflareEditor: 'lensflareEditorVisible',
    imageEditor: 'imageEditorVisible',
  };

  const toggleToolEditor = (panelKey, openFn) => {
    const api = activeDockApi();
    const isOpen = Boolean(tools[panelKey]);
    if (api && isOpen) {
      closePanelByKey(api, panelKey);
      if (layout.workspace === 'level') activateViewportPanel(api);
      else activateWorkspaceMainPanel(api);
      const visibleKey = TOOL_VISIBLE_KEY[panelKey];
      if (visibleKey) patch({ [visibleKey]: false });
      return;
    }
    openFn();
    // Optimistic highlight before dock events catch up.
    const visibleKey = TOOL_VISIBLE_KEY[panelKey];
    if (visibleKey) patch({ [visibleKey]: true });
  };

  return (
    <nav className="bb-workspace-nav" aria-label="Workspaces">
      {workspaces.map((ws) => {
        const Icon = WORKSPACE_ICONS[ws.id];
        // While a tool editor is open, highlight that tool tab — not the workspace.
        const active = layout.workspace === ws.id && !toolOpen;
        const live = LIVE_WORKSPACES.has(ws.id);
        return (
          <Fragment key={ws.id}>
            <button
              type="button"
              className={`bb-workspace-tab${active ? ' is-active' : ''}`}
              onClick={() => onWorkspaceClick(ws.id)}
              title={live ? ws.label : `${ws.label} (extension point)`}
              {...(workspaceHelpId(ws.id) ? helpProps(workspaceHelpId(ws.id)) : {})}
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
                <button
                  type="button"
                  className={`bb-workspace-tab${tools.materialEditor ? ' is-active' : ''}`}
                  title={tools.materialEditor
                    ? 'Close the Material Editor'
                    : 'Open the Material Editor window'}
                  aria-pressed={tools.materialEditor}
                  onClick={() => toggleToolEditor('materialEditor', () => openMaterialEditor())}
                >
                  {MaterialsIcon ? (
                    <TabIcon color={WORKSPACE_ICON_COLORS.materials}>
                      <MaterialsIcon />
                    </TabIcon>
                  ) : null}
                  <span>Materials</span>
                </button>
                <button
                  type="button"
                  className={`bb-workspace-tab${tools.textureEditor ? ' is-active' : ''}`}
                  title={tools.textureEditor
                    ? 'Close the Texture Editor'
                    : 'Open the Texture Editor window'}
                  aria-pressed={tools.textureEditor}
                  onClick={() => toggleToolEditor('textureEditor', () => openTextureEditor())}
                >
                  <TabIcon color={WORKSPACE_ICON_COLORS.textures}>
                    <IconTexture />
                  </TabIcon>
                  <span>Textures</span>
                </button>
                <button
                  type="button"
                  className={`bb-workspace-tab${tools.imageEditor ? ' is-active' : ''}`}
                  title={tools.imageEditor
                    ? 'Close the Image Editor'
                    : 'Open the Image Editor window'}
                  aria-pressed={tools.imageEditor}
                  onClick={() => toggleToolEditor('imageEditor', () => openImageEditor())}
                >
                  <TabIcon color={WORKSPACE_ICON_COLORS.imageEdit}>
                    <IconImageEdit />
                  </TabIcon>
                  <span>Image Editor</span>
                </button>
                <button
                  type="button"
                  className={`bb-workspace-tab${tools.particleEditor ? ' is-active' : ''}`}
                  title={tools.particleEditor
                    ? 'Close the Particle Editor'
                    : 'Open the Particle Editor window'}
                  aria-pressed={tools.particleEditor}
                  onClick={() => toggleToolEditor('particleEditor', () => openParticleEditor())}
                >
                  <TabIcon color={WORKSPACE_ICON_COLORS.particles}>
                    <IconParticles />
                  </TabIcon>
                  <span>Particles</span>
                </button>
                <button
                  type="button"
                  className={`bb-workspace-tab${tools.skyboxEditor ? ' is-active' : ''}`}
                  title={tools.skyboxEditor
                    ? 'Close the Skybox Editor'
                    : 'Open the Skybox Editor window'}
                  aria-pressed={tools.skyboxEditor}
                  onClick={() => toggleToolEditor('skyboxEditor', () => openSkyboxEditor())}
                  {...helpProps('workspace.skybox')}
                >
                  <TabIcon color={WORKSPACE_ICON_COLORS.skybox}>
                    <IconGlobe />
                  </TabIcon>
                  <span>Skybox</span>
                </button>
                <button
                  type="button"
                  className={`bb-workspace-tab${tools.lensflareEditor ? ' is-active' : ''}`}
                  title={tools.lensflareEditor
                    ? 'Close the Lensflare Editor'
                    : 'Open the Lensflare Editor window'}
                  aria-pressed={tools.lensflareEditor}
                  onClick={() => toggleToolEditor('lensflareEditor', () => openLensflareEditor())}
                  {...helpProps('workspace.lensflare')}
                >
                  <TabIcon color={WORKSPACE_ICON_COLORS.lensflare}>
                    <IconLight />
                  </TabIcon>
                  <span>Lensflare</span>
                </button>
              </>
            ) : null}
          </Fragment>
        );
      })}
      {/* Panel toggle, not a workspace: same state as Window → Show/Hide Layers.
          Only highlight while Level Editor is active — layersVisible can stay true in
          prefs after leaving level, which must not light up this tab on other modules. */}
      <button
        type="button"
        className={`bb-workspace-tab${layout.workspace === 'level' && layout.layersVisible ? ' is-active' : ''}`}
        title="Show or hide the Layers window"
        aria-pressed={layout.workspace === 'level' && Boolean(layout.layersVisible)}
        onClick={() => togglePanel('layersVisible')}
        {...helpProps('panel.layers')}
      >
        <IconList />
        <span>Layers</span>
      </button>
    </nav>
  );
}
