import { AskChatgptDockPanel } from '../askChatgpt/AskChatgptDockPanel.jsx';
import { TextureEditorDockPanel } from '../assets/TextureEditorDockPanel.jsx';
import { MaterialEditorDockPanel } from '../materials/MaterialEditorDockPanel.jsx';
import { PrefabEditorDockPanel } from '../prefabs/PrefabEditorDockPanel.jsx';
import { ParticleEditorDockPanel } from '../particles/ParticleEditorDockPanel.jsx';
import { SkyboxEditorDockPanel } from '../skybox/SkyboxEditorDockPanel.jsx';
import { LensflareEditorDockPanel } from '../lensflare/LensflareEditorDockPanel.jsx';
import { ImageEditPanel } from '../imageEdit/ImageEditPanel.jsx';
import { CharactersEditorDockPanel } from '../characters/CharactersEditorDockPanel.jsx';
import { AnimationEditorDockPanel } from '../animation/AnimationEditorDockPanel.jsx';
import { VideoEditorDockPanel } from '../videoEditor/VideoEditorDockPanel.jsx';
import {
  ViewportDockPanel,
  OutlinerDockPanel,
  DetailsDockPanel,
  WorldSettingsDockPanel,
  ContentDockPanel,
  AssetViewerDockPanel,
  LayersDockPanel,
} from './dockPanels.jsx';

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
  prefabEditor: PrefabEditorDockPanel,
  particleEditor: ParticleEditorDockPanel,
  skyboxEditor: SkyboxEditorDockPanel,
  lensflareEditor: LensflareEditorDockPanel,
  imageEditor: ImageEditPanel,
  charactersEditor: CharactersEditorDockPanel,
  animationEditor: AnimationEditorDockPanel,
  videoEditor: VideoEditorDockPanel,
};
