// Where an EditorProvider loads and saves its level from. The shell uses the Levels folder.
import { listLevels, loadLevelFile, saveLevelFile } from '../../io/levelFileApi.js';

export const LEVELS_FOLDER_SOURCE = Object.freeze({
  list: listLevels,
  load: loadLevelFile,
  save: saveLevelFile,
});
