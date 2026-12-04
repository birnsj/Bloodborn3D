// Where an EditorProvider loads and saves its level from. The outer editor uses the Levels
// folder; a nested sky-scene editor (Part E) uses the skyboxes folder and starts with no
// level list of its own.
import { listLevels, loadLevelFile, saveLevelFile } from '../../io/levelFileApi.js';
import { loadSkySceneFile, saveSkySceneFile } from '../../io/skySceneFileApi.js';

export const LEVELS_FOLDER_SOURCE = Object.freeze({
  list: listLevels,
  load: loadLevelFile,
  save: saveLevelFile,
});

export const SKY_SCENE_SOURCE = Object.freeze({
  list: async () => [],
  load: loadSkySceneFile,
  save: saveSkySceneFile,
});
