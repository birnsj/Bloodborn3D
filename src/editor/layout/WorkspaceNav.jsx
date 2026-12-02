import { WORKSPACE_ICONS } from '../../ui/icons.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useLayout } from './LayoutContext.jsx';
import { useOpenMaterialEditor } from '../materials/useOpenMaterialEditor.js';

/** Workspaces with real editor UI today (others are shell placeholders). */
const LIVE_WORKSPACES = new Set(['level', 'materials', 'projectArt', 'ai', 'lensflare', 'characters', 'animation']);

function workspaceHelpId(id) {
  if (id === 'level') return 'workspace.level';
  if (id === 'materials') return 'workspace.materials';
  if (id === 'projectArt') return 'workspace.projectArt';
  if (id === 'ai') return 'workspace.ai';
  if (id === 'lensflare') return 'workspace.lensflare';
  if (id === 'characters') return 'workspace.characters';
  if (id === 'animation') return 'workspace.animation';
  return 'workspace.placeholder';
}

export function WorkspaceNav() {
  const { layout, setWorkspace, workspaces } = useLayout();
  const openMaterialEditor = useOpenMaterialEditor();
  // Materials is a docked editor panel now, not a workspace; this button opens it.
  const MaterialsIcon = WORKSPACE_ICONS.materials;

  return (
    <nav className="bb-workspace-nav" aria-label="Workspaces">
      {workspaces.map((ws) => {
        const Icon = WORKSPACE_ICONS[ws.id];
        const active = layout.workspace === ws.id;
        const live = LIVE_WORKSPACES.has(ws.id);
        return (
          <button
            key={ws.id}
            type="button"
            className={`bb-workspace-tab${active ? ' is-active' : ''}`}
            onClick={() => setWorkspace(ws.id)}
            title={live ? ws.label : `${ws.label} (extension point)`}
            {...helpProps(workspaceHelpId(ws.id))}
          >
            {Icon ? <Icon /> : null}
            <span>{ws.label}</span>
          </button>
        );
      })}
      <button
        type="button"
        className="bb-workspace-tab"
        title="Open the Material Editor window"
        onClick={() => openMaterialEditor()}
      >
        {MaterialsIcon ? <MaterialsIcon /> : null}
        <span>Materials</span>
      </button>
    </nav>
  );
}
