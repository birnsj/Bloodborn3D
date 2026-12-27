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
import { WorkspaceMainDockPanel } from './WorkspaceMainDockPanel.jsx';

/** Dockview component map for non-Level workspaces (main + tool floats). */
export const workspaceToolDockComponents = {
  workspaceMain: WorkspaceMainDockPanel,
  imageEditor: ImageEditPanel,
  materialEditor: MaterialEditorDockPanel,
  prefabEditor: PrefabEditorDockPanel,
  textureEditor: TextureEditorDockPanel,
  particleEditor: ParticleEditorDockPanel,
  skyboxEditor: SkyboxEditorDockPanel,
  lensflareEditor: LensflareEditorDockPanel,
  charactersEditor: CharactersEditorDockPanel,
  animationEditor: AnimationEditorDockPanel,
  videoEditor: VideoEditorDockPanel,
  // Registered so a stray Ask ChatGPT open request never crashes the host.
  askChatgpt: AskChatgptDockPanel,
};
