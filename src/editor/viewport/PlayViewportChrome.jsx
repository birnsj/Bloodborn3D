import { isExternalPlayActive } from '../play/externalPlayWindow.js';
import { fitPlayWindowInShell } from '../play/playWindowPresets.js';

/** Overlay badge/hint while Playing (in-editor or external window). */
export function PlayViewportChrome() {
  if (isExternalPlayActive()) {
    return (
      <div className="bb-viewport-play-chrome" aria-hidden="true">
        <span className="bb-viewport-play-chrome__badge">Play · Window</span>
        <span className="bb-viewport-play-chrome__hint">
          Playing in a separate window · Stop or close that window
        </span>
      </div>
    );
  }

  return (
    <div className="bb-viewport-play-chrome" aria-hidden="true">
      <span className="bb-viewport-play-chrome__badge">Play</span>
      <span className="bb-viewport-play-chrome__hint">Esc releases mouse · Stop ends Play</span>
    </div>
  );
}

/** Letterbox chrome only for in-editor windowed Play (not the popup). */
export function playViewportShellClass(shellWidth, shellHeight, editorSettings, mode) {
  if (mode !== 'play' || isExternalPlayActive()) return 'bb-viewport';
  const frame = fitPlayWindowInShell(shellWidth, shellHeight, editorSettings);
  return frame.full ? 'bb-viewport' : 'bb-viewport bb-viewport--play-window';
}
