import { isExternalPlayActive } from '../play/externalPlayWindow.js';
import { fitPlayWindowInShell } from '../play/playWindowPresets.js';

/** Letterbox chrome only for in-editor windowed Play (not the popup). */
export function playViewportShellClass(shellWidth, shellHeight, editorSettings, mode) {
  if (mode !== 'play' || isExternalPlayActive()) return 'bb-viewport';
  const frame = fitPlayWindowInShell(shellWidth, shellHeight, editorSettings);
  return frame.full ? 'bb-viewport' : 'bb-viewport bb-viewport--play-window';
}
