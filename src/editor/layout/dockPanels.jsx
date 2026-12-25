import { SceneOutliner } from './SceneOutliner.jsx';
import { DetailsPanel } from './DetailsPanel.jsx';
import { WorldSettingsPanel } from './WorldSettingsPanel.jsx';
import { LevelContentBrowserSplit } from './LevelContentBrowserSplit.jsx';
import { AssetViewer } from './AssetViewer.jsx';
import { Viewport } from '../Viewport.jsx';
import { LayersPanel } from './LayersPanel.jsx';
import { useEditor } from '../EditorContext.jsx';
import { SKY_SCENE_VIEWPORT_SCOPE, ViewportScopeProvider } from '../viewport/viewportScope.js';

function DockPanelShell({ children, className = '' }) {
  return (
    <div className={`bb-dock-panel ${className}`.trim()}>
      {children}
    </div>
  );
}

export function ViewportDockPanel() {
  const { isSkyScene } = useEditor();
  const body = (
    <DockPanelShell className="bb-dock-panel--viewport">
      <div className="bb-viewport-dock-stack">
        <Viewport />
      </div>
    </DockPanelShell>
  );
  // While editing a sky scene in the shell, keep pane/camera prefs off the Level key.
  if (!isSkyScene) return body;
  return (
    <ViewportScopeProvider value={SKY_SCENE_VIEWPORT_SCOPE}>
      {body}
    </ViewportScopeProvider>
  );
}

export function OutlinerDockPanel() {
  return (
    <DockPanelShell className="bb-dock-panel--outliner">
      <div data-bb-tutorial="panel.outliner" className="bb-dock-panel__fill">
        <SceneOutliner docked />
      </div>
    </DockPanelShell>
  );
}

export function DetailsDockPanel() {
  return (
    <DockPanelShell className="bb-dock-panel--details">
      <div data-bb-tutorial="panel.details" className="bb-dock-panel__fill">
        <DetailsPanel docked />
      </div>
    </DockPanelShell>
  );
}

export function WorldSettingsDockPanel() {
  return (
    <DockPanelShell className="bb-dock-panel--world-settings">
      <div className="bb-dock-panel__fill">
        <WorldSettingsPanel docked />
      </div>
    </DockPanelShell>
  );
}

export function ContentDockPanel() {
  return (
    <DockPanelShell className="bb-dock-panel--content">
      <div data-bb-tutorial="panel.content" className="bb-dock-panel__fill">
        <LevelContentBrowserSplit />
      </div>
    </DockPanelShell>
  );
}

export function AssetViewerDockPanel() {
  return (
    <DockPanelShell>
      <div data-bb-tutorial="panel.assetViewer" className="bb-dock-panel__fill">
        <AssetViewer docked />
      </div>
    </DockPanelShell>
  );
}

export function LayersDockPanel() {
  return (
    <DockPanelShell className="bb-dock-panel--layers">
      <div data-bb-tutorial="panel.layers" className="bb-dock-panel__fill">
        <LayersPanel docked />
      </div>
    </DockPanelShell>
  );
}
