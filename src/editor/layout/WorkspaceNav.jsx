import { Fragment } from 'react';
import { WORKSPACE_ICON_COLORS } from '../../assets/assetKindColors.js';
import { IconImageEdit, IconList, IconParticles, IconTexture } from '../../ui/icons.jsx';
import { WORKSPACE_ICONS } from '../../ui/workspaceIcons.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useLayout } from './LayoutContext.jsx';
import { activateViewportPanel, activateWorkspaceMainPanel } from './dockLayout.js';
import { requestPanelOpen } from './panelOpenRequest.js';
import { isToolDockWorkspace } from './workspaceToolDock.js';
import { useOpenMaterialEditor } from '../materials/useOpenMaterialEditor.js';
import { useOpenParticleEditor } from '../particles/useOpenParticleEditor.js';
import { useOpenTextureEditor } from '../assets/useOpenTextureEditor.js';
import { useOpenImageEditor } from '../imageEdit/useOpenImageEditor.js';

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
  'lensflare',
  'skybox',
  'characters',
  'animation',
  'video',
  'canvas',
]);

function workspaceHelpId(id) {
  if (id === 'level') return 'workspace.level';
  if (id === 'projectArt') return 'workspace.projectArt';
  if (id === 'ai') return 'workspace.ai';
  if (id === 'lensflare') return 'workspace.lensflare';
  if (id === 'skybox') return 'workspace.skybox';
  if (id === 'characters') return 'workspace.characters';
  if (id === 'animation') return 'workspace.animation';
  if (id === 'canvas') return 'workspace.canvas';
  // Video Editor tab stays quiet (panel chrome); Encyclopedia covers the workspace.
  if (id === 'video') return null;
  return 'workspace.placeholder';
}

/** Asset editors are Level / workspace tool-dock panels (not workspaces); buttons sit after World Map.
 *  Materials / Textures / Image Editor / Particles open as floating tool windows (drag onto a strip to dock).
 *  Texture / Material / Image / Particle Editor can be forced tabbed via Edit → Settings → Open floating windows already tabbed (Layers always floats). */
const EDITOR_TABS_AFTER = 'world';

export function WorkspaceNav() {
  const {
    layout, setWorkspace, workspaces, dockApiRef, toolDockApiRef, togglePanel,
  } = useLayout();
  const openMaterialEditor = useOpenMaterialEditor();
  const openParticleEditor = useOpenParticleEditor();
  const openTextureEditor = useOpenTextureEditor();
  const openImageEditor = useOpenImageEditor();
  const MaterialsIcon = WORKSPACE_ICONS.materials;

  // Level Editor always lands on the Viewport tab, even when a Material / Texture Editor
  // tab beside it is showing. From another workspace the dock does it once it is ready.
  const showLevelViewport = () => {
    const api = dockApiRef?.current;
    if (api && layout.workspace === 'level') {
      activateViewportPanel(api);
      return;
    }
    requestPanelOpen({ panel: 'viewport' });
    void setWorkspace('level');
  };

  // Same idea for AI Assets / Project Art / …: if Image Editor (or another tool) is the
  // active dock tab, clicking the workspace again brings Generation Settings / the main
  // surface forward instead of looking blank.
  const showToolDockMain = (id) => {
    const api = toolDockApiRef?.current;
    if (api && layout.workspace === id) {
      activateWorkspaceMainPanel(api);
      return;
    }
    void setWorkspace(id);
  };

  const onWorkspaceClick = (id) => {
    if (id === 'level') showLevelViewport();
    else if (isToolDockWorkspace(id)) showToolDockMain(id);
    else void setWorkspace(id);
  };

  return (
    <nav className="bb-workspace-nav" aria-label="Workspaces">
      {workspaces.map((ws) => {
        const Icon = WORKSPACE_ICONS[ws.id];
        const active = layout.workspace === ws.id;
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
                  className="bb-workspace-tab"
                  title="Open the Material Editor window"
                  onClick={() => openMaterialEditor()}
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
                  className="bb-workspace-tab"
                  title="Open the Texture Editor window"
                  onClick={() => openTextureEditor()}
                >
                  <TabIcon color={WORKSPACE_ICON_COLORS.textures}>
                    <IconTexture />
                  </TabIcon>
                  <span>Textures</span>
                </button>
                <button
                  type="button"
                  className="bb-workspace-tab"
                  title="Open the Image Editor window"
                  onClick={() => openImageEditor()}
                >
                  <TabIcon color={WORKSPACE_ICON_COLORS.imageEdit}>
                    <IconImageEdit />
                  </TabIcon>
                  <span>Image Editor</span>
                </button>
                <button
                  type="button"
                  className="bb-workspace-tab"
                  title="Open the Particle Editor window"
                  onClick={() => openParticleEditor()}
                >
                  <TabIcon color={WORKSPACE_ICON_COLORS.particles}>
                    <IconParticles />
                  </TabIcon>
                  <span>Particles</span>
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
