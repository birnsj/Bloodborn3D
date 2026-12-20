/** Hover-help for the Level toolbar Save / Save As and the Texture Editor Save As. */

export const SAVE_AS_HELP = {
  'toolbar.save': {
    title: 'Save Level',
    body: 'Writes the current level JSON to disk under public/assets/Levels using the filename in the level field.',
    tips: 'Stop Play before saving. Play mode blocks save so runtime changes cannot overwrite authored data. When a Material / Particle / Skybox / Lensflare / Texture editor was last focused, Ctrl+S saves that dirty draft instead. Use Save All (Ctrl+Shift+S) for level + all dirty drafts.',
    shortcut: 'Ctrl+S',
  },
  'toolbar.saveAs': {
    title: 'Save Level As',
    body: 'Saves the current level under a new file name in public/assets/Levels and keeps editing the new file. Same as File → Save Level As….',
    tips: 'Stop Play before saving.',
  },
  'details.material.saveAs': {
    title: 'Save Material As',
    body: 'Saves this material, unsaved edits included, as a new material under a name you choose. On a selected actor the new material is assigned to it (Undo puts the original back). The original material keeps its last save.',
  },
  'texture.saveAs': {
    title: 'Save Texture As',
    body: 'Copies the image into a new texture asset under a name you choose, with the draft sampling and transform, and opens the copy. The original texture keeps its saved settings.',
  },
};
