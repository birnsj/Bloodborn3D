import { SceneOutliner } from './SceneOutliner.jsx';
import { DetailsPanel } from './DetailsPanel.jsx';
import { WorldSettingsPanel } from './WorldSettingsPanel.jsx';
import { ContentBrowser } from './ContentBrowser.jsx';
import { AssetViewer } from './AssetViewer.jsx';
import { Viewport } from '../Viewport.jsx';
import { LayersPanel } from './LayersPanel.jsx';
import { AskChatgptDockPanel } from '../askChatgpt/AskChatgptDockPanel.jsx';
import { TextureEditorDockPanel } from '../assets/TextureEditorDockPanel.jsx';
import { MaterialEditorDockPanel } from '../materials/MaterialEditorDockPanel.jsx';
import { ImageEditPanel } from '../imageEdit/ImageEditPanel.jsx';

function DockPanelShell({ children, className = '' }) {
  return (
    <div className={`bb-dock-panel ${className}`.trim()}>
      {children}
    </div>
  );
}

function ViewportDockPanel() {
  return (
    <DockPanelShell className="bb-dock-panel--viewport">
      <div className="bb-viewport-dock-stack">
        <Viewport />
      </div>
    </DockPanelShell>
  );
}

function OutlinerDockPanel() {
  return (
    <DockPanelShell className="bb-dock-panel--outliner">
      <div data-bb-tutorial="panel.outliner" className="bb-dock-panel__fill">
        <SceneOutliner docked />
      </div>
    </DockPanelShell>
  );
}

function DetailsDockPanel() {
  return (
    <DockPanelShell className="bb-dock-panel--details">
      <div data-bb-tutorial="panel.details" className="bb-dock-panel__fill">
        <DetailsPanel docked />
      </div>
    </DockPanelShell>
  );
}

function WorldSettingsDockPanel() {
  return (
    <DockPanelShell className="bb-dock-panel--world-settings">
      <div className="bb-dock-panel__fill">
        <WorldSettingsPanel docked />
      </div>
    </DockPanelShell>
  );
}

function ContentDockPanel() {
  return (
    <DockPanelShell className="bb-dock-panel--content">
      <div data-bb-tutorial="panel.content" className="bb-dock-panel__fill">
        <ContentBrowser docked />
      </div>
    </DockPanelShell>
  );
}

function AssetViewerDockPanel() {
  return (
    <DockPanelShell>
      <div data-bb-tutorial="panel.assetViewer" className="bb-dock-panel__fill">
        <AssetViewer docked />
      </div>
    </DockPanelShell>
  );
}

function LayersDockPanel() {
  return (
    <DockPanelShell className="bb-dock-panel--layers">
      <div data-bb-tutorial="panel.layers" className="bb-dock-panel__fill">
        <LayersPanel docked />
      </div>
    </DockPanelShell>
  );
}

/** Registered dockview component map (stable identity). */
export const dockviewComponents = {
  viewport: ViewportDockPanel,
  outliner: OutlinerDockPanel,
  details: DetailsDockPanel,
  worldSettings: WorldSettingsDockPanel,
  content: ContentDockPanel,
  assetViewer: AssetViewerDockPanel,
  layers: LayersDockPanel,
  askChatgpt: AskChatgptDockPanel,
  textureEditor: TextureEditorDockPanel,
  materialEditor: MaterialEditorDockPanel,
  imageEditor: ImageEditPanel,
};
