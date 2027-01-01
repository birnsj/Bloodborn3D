/**
 * Help tables that live in their own modules, merged so `helpContent.js` takes one import (it is at its
 * line budget). Add new help modules here, not to `helpContent.js`.
 */
import { AI_PROVIDER_HELP } from './aiProviderHelp.js';
import { AI_USAGE_HELP } from './aiUsageHelp.js';
import { FILE_PROJECT_HELP } from './fileProjectHelp.js';
import { MATERIAL_INSTANCE_HELP } from './materialInstanceHelp.js';
import { MATERIALS_REFLECTIVE_HELP } from './materialsReflectiveHelp.js';
import { SURFACE_TOOL_HELP } from './surfaceToolHelp.js';
import { UV_EDIT_HELP } from './uvEditHelp.js';
import { GAME_VIEW_HELP } from './gameViewHelp.js';
import { VIEWPORT_SHOW_HELP } from './viewportShowHelp.js';
import { PANEL_SEARCH_HELP } from './panelSearchHelp.js';
import { LEVEL_PROJECT_ART_HELP } from './levelProjectArtHelp.js';
import { PROJECT_ART_REGION_HELP } from './projectArtRegionHelp.js';
import { MODULAR_PIECE_HELP } from './modularPieceHelp.js';
import { LINE_PRODUCER_HELP } from './lineProducerHelp.js';
import { PACKAGE_GAME_HELP } from './packageGameHelp.js';

export const MODULE_HELP = {
  ...AI_PROVIDER_HELP,
  ...AI_USAGE_HELP,
  ...FILE_PROJECT_HELP,
  ...MATERIAL_INSTANCE_HELP,
  ...MATERIALS_REFLECTIVE_HELP,
  ...SURFACE_TOOL_HELP,
  ...UV_EDIT_HELP,
  ...GAME_VIEW_HELP,
  ...VIEWPORT_SHOW_HELP,
  ...PANEL_SEARCH_HELP,
  ...LEVEL_PROJECT_ART_HELP,
  ...PROJECT_ART_REGION_HELP,
  ...MODULAR_PIECE_HELP,
  ...LINE_PRODUCER_HELP,
  ...PACKAGE_GAME_HELP,
};
