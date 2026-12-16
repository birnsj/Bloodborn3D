/**
 * AI Assets hover help, merged so `helpContent.js` takes one import (it is at its line budget).
 * Add new provider help modules here, not to `helpContent.js`.
 */
import { ELEVENLABS_HELP } from './elevenLabsHelp.js';
import { MESHY_HELP } from './meshyHelp.js';
import { OPENART_HELP } from './openArtHelp.js';
import { OPENART_VIDEO_HELP } from './openArtVideoHelp.js';
import { VIDEO_EDITOR_HELP } from './videoEditorHelp.js';
import { IMAGE_EDIT_HELP } from './imageEditHelp.js';

export const AI_PROVIDER_HELP = {
  ...ELEVENLABS_HELP,
  ...MESHY_HELP,
  ...OPENART_HELP,
  ...OPENART_VIDEO_HELP,
  ...VIDEO_EDITOR_HELP,
  ...IMAGE_EDIT_HELP,
};
