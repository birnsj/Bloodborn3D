import { WORKSPACE_ICON_COLORS } from '../../assets/assetKindColors.js';
import {
  IconBox,
  IconBrush,
  IconFolder,
  IconGlobe,
  IconGrid,
  IconImageEdit,
  IconLight,
  IconList,
  IconMaximize,
  IconParticles,
  IconRedo,
  IconSpawn,
  IconSurface,
  IconTexture,
  IconTimeline,
} from '../../ui/icons.jsx';

/**
 * Icon, title, and tint for each editor panel. Titles match the top-bar labels.
 * Dock tabs may show the open asset name; this identity stays on the panel.
 */
export const EDITOR_IDENTITY = Object.freeze({
  level: { title: 'Level Editor', Icon: IconBrush, color: WORKSPACE_ICON_COLORS.level },
  materialEditor: { title: 'Materials', Icon: IconBox, color: WORKSPACE_ICON_COLORS.materials },
  prefabEditor: { title: 'Prefabs', Icon: IconBox, color: WORKSPACE_ICON_COLORS.prefabs },
  textureEditor: { title: 'Textures', Icon: IconTexture, color: WORKSPACE_ICON_COLORS.textures },
  imageEditor: { title: 'Image Works', Icon: IconImageEdit, color: WORKSPACE_ICON_COLORS.imageEdit },
  particleEditor: { title: 'Visual FX', Icon: IconParticles, color: WORKSPACE_ICON_COLORS.particles },
  skyboxEditor: { title: 'Sky Works', Icon: IconGlobe, color: WORKSPACE_ICON_COLORS.skybox },
  lensflareEditor: { title: 'Light Works', Icon: IconLight, color: WORKSPACE_ICON_COLORS.lensflare },
  charactersEditor: { title: 'Avatars', Icon: IconSpawn, color: WORKSPACE_ICON_COLORS.characters },
  animationEditor: { title: 'Motion Shop', Icon: IconRedo, color: WORKSPACE_ICON_COLORS.animation },
  videoEditor: { title: 'Movie Works', Icon: IconTimeline, color: WORKSPACE_ICON_COLORS.video },
  projectArt: { title: 'Project Art', Icon: IconSurface, color: WORKSPACE_ICON_COLORS.projectArt },
  ai: { title: 'AI Assets', Icon: IconFolder, color: WORKSPACE_ICON_COLORS.ai },
  canvas: { title: 'Whiteboard', Icon: IconGrid, color: WORKSPACE_ICON_COLORS.canvas },
  modularPieces: { title: 'Modular Piece Editor', Icon: IconGrid, color: WORKSPACE_ICON_COLORS.level },
  lineProducer: { title: 'Line Producer', Icon: IconList, color: WORKSPACE_ICON_COLORS.level },
  scripting: { title: 'Visual Scripting', Icon: IconList, color: WORKSPACE_ICON_COLORS.level },
  dialogue: { title: 'Dialogue', Icon: IconLight, color: WORKSPACE_ICON_COLORS.lensflare },
  ui: { title: 'UI Editor', Icon: IconMaximize, color: WORKSPACE_ICON_COLORS.level },
});

export function editorIdentity(editorId) {
  return EDITOR_IDENTITY[editorId] || null;
}
