/**
 * File → Create/Open Project hover help (kept out of helpContent.js line budget).
 */

export const FILE_PROJECT_HELP = {
  'file.openLevel': {
    title: 'Open Level',
    body: 'Opens Windows Explorer so you can choose a .json level inside this project’s Levels folders (Project Content/Levels or Engine Content/Levels). Same load path as Content Browser → Open Level, including the unsaved-changes prompt.',
    tips: 'Open Recent is a short jump list of levels you opened or created lately. Reload Level reloads the current file from disk.',
  },
  'file.openRecent': {
    title: 'Open Recent',
    body: 'Jump back to a level you opened or created recently in this project. Entries disappear if the level file is gone or belongs to another project root.',
    tips: 'Use Open Level… for Windows Explorer. Content Browser also opens levels.',
  },
  'file.createProject': {
    title: 'Create Project',
    body: 'Makes a new game project folder with a full Engine Content kit and empty Project Content, then switches the editor onto that root. Windows Explorer opens so you can choose the parent folder (Browse…); the project is created as a new subfolder named from the project name. After switch, the editor selects the default Play controller and seeds starter lighting/sky — it does not run File → New Level.',
    tips: 'BloodBound under public/assets is left alone. Use Open Project and pick the BloodBound3D folder (or public/assets) to return to it. Shipping player builds still use public/assets in v1.',
  },
  'file.openProject': {
    title: 'Open Project',
    body: 'Opens Windows Explorer so you can choose a project folder (one with project.json next to assets/). For the default BloodBound project, choose the BloodBound3D tool folder, public, or public/assets. Reloads the Content Browser, levels list, and Project Art, then restores the last loaded level when possible.',
    tips: 'Unsaved level changes must be discarded or saved first. Create Project for a blank Project Content tree that proves the Engine/Project split.',
  },
};
