/** Hover-help for Characters workspace and bind-pose preview overlays. */

export const CHARACTERS_HELP = {
  'workspace.characters': {
    title: 'Characters',
    body: 'Character library (v0): name + mesh asset reference with bind-pose preview. Create from Content Browser meshes or Meshy Auto-rig → Import → Create Character. Preview supports Show Rig (skeleton) and Scale marks (eye / Meshy / import / wall heights). Metrics… opens the Encyclopedia building-set card. No animation playback or level Character actors yet.',
    tips: 'Rigged Meshy meshes show in bind pose here. Animation workspace will own clips later.',
  },
  'characters.showRig': {
    title: 'Show Rig',
    body: 'Draws a SkeletonHelper over the bind-pose mesh when the GLB has a SkinnedMesh. Off by default. Disabled when the selected mesh has no skeleton.',
    tips: 'Use after Meshy Auto-rig Import to confirm bones sit inside the mesh.',
  },
  'characters.scaleMarks': {
    title: 'Scale marks',
    body: 'Shows colored height lines at Metrics heights: eye 1.6 m, Meshy ~1.7 m, import ~1.75 m, and wall module 3.0 m. The mesh stands on the preview grid (y = 0); marks are meters above that plane and the ruler sits on a grid cell line. Legend lists the same marks under the toolbar.',
    tips: 'On by default in Characters. Compare the mesh height to the building-set scale.',
  },
  'characters.openMetrics': {
    title: 'Metrics…',
    body: 'Opens Help → Encyclopedia on the Building set term (wall, floor, door, character, texture tile). Same glossary as Help → Encyclopedia….',
  },
};
