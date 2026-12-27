import {
  IconBox,
  IconBrush,
  IconFolder,
  IconGlobe,
  IconGrid,
  IconLight,
  IconList,
  IconMaximize,
  IconRedo,
  IconSpawn,
  IconSurface,
  IconTimeline,
} from './icons.jsx';

/** Workspace id -> icon component for the workspace navigation. Kept out of icons.jsx so that file only exports components. */
export const WORKSPACE_ICONS = {
  level: IconBrush,
  characters: IconSpawn,
  animation: IconRedo,
  materials: IconBox,
  prefabs: IconBox,
  scripting: IconList,
  dialogue: IconLight,
  ui: IconMaximize,
  projectArt: IconSurface,
  canvas: IconGrid,
  ai: IconFolder,
  lensflare: IconLight,
  skybox: IconGlobe,
  video: IconTimeline,
};
