import { useEditor } from '../EditorContext.jsx';
import { useLayout } from './LayoutContext.jsx';
import { WORKSPACES } from './layoutPrefs.js';
import { DiskSaveNotice } from '../persistence/DiskSaveNotice.jsx';
import { useAssetStatusBridge } from '../assets/assetStatusBridge.js';

export function StatusBar() {
  const {
    selectedActorIds,
    selectedActor,
    gridSize,
    tool,
    world,
    mode,
    status,
    setStatus,
  } = useEditor();
  useAssetStatusBridge(setStatus);
  const { layout } = useLayout();
  const isLevel = layout.workspace === 'level';
  const workspaceLabel = WORKSPACES.find((ws) => ws.id === layout.workspace)?.label || 'Workspace';

  const selectionLabel = selectedActorIds.length === 0
    ? 'Nothing selected'
    : selectedActorIds.length === 1
      ? `1 item selected (${selectedActor?.name || selectedActorIds[0]})`
      : `${selectedActorIds.length} items selected`;

  const brushLabel = tool === 'select' ? 'Select' : `Brush: ${tool}`;
  const mapModeLabel = world?.mapMode === 'subtractive' ? 'Subtractive' : 'Additive';

  return (
    <footer className="bb-statusbar">
      <div className="bb-statusbar__left">
        <span>{isLevel ? selectionLabel : workspaceLabel}</span>
        {status ? <span className="bb-statusbar__message" title={status}>{status}</span> : null}
      </div>
      <div className="bb-statusbar__right">
        <DiskSaveNotice />
        <span title="View → UI Scale">
          UI {layout.uiScale}%
        </span>
        {isLevel ? <span>Grid: {gridSize}</span> : null}
        {isLevel ? <span>{brushLabel}</span> : null}
        <span>Mode: {mode}</span>
        {isLevel ? <span title="File → New Level… sets level mode">Map: {mapModeLabel}</span> : null}
        {isLevel ? <span>World: {world?.name || '—'}</span> : null}
      </div>
    </footer>
  );
}
