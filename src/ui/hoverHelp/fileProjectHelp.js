/**
 * File → Create/Open Project hover help (kept out of helpContent.js line budget).
 */

export const FILE_PROJECT_HELP = {
  'file.openLevel': {
    title: 'Open Level',
    body: 'Opens a list of levels in the active project. Select one and Open (or double-click). Same load path as Content Browser → Open Level, including the unsaved-changes prompt.',
    tips: 'Open Recent is a short jump list of levels you opened or created lately. Reload Level reloads the current file from disk.',
  },
  'file.openRecent': {
    title: 'Open Recent',
    body: 'Jump back to a level you opened or created recently in this project. Entries disappear if the level file is gone or belongs to another project root.',
    tips: 'Use Open Level… for the full project list. Content Browser also opens levels.',
  },
  'file.createProject': {
    title: 'Create Project',
    body: 'Makes a new game project folder with a full Engine Content kit and empty Project Content, then switches the editor onto that root. Choose the parent folder with Browse… (default is the tool’s projects/ directory); the project is created as a new subfolder named from the project name. After switch, the editor selects the default Play controller and seeds starter lighting/sky — it does not run File → New Level.',
    tips: 'BloodBound under public/assets is left alone. Use Open Project to return to it. Shipping player builds still use public/assets in v1.',
  },
  'file.openProject': {
    title: 'Open Project',
    body: 'Switch the editor to BloodBound (default public/assets) or another created project (including ones outside projects/). Reloads the Content Browser, levels list, and Project Art, then selects the default Play controller and starter lighting (not New Level).',
    tips: 'Unsaved level changes must be discarded or saved first. Create Project for a blank Project Content tree that proves the Engine/Project split.',
  },
};
