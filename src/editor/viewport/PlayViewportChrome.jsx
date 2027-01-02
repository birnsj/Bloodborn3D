import { isExternalPlayActive } from '../play/externalPlayWindow.js';

/** Overlay badge/hint while Playing (in-editor or external window). */
export function PlayViewportChrome({ cursorAim = false }) {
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
      <span className="bb-viewport-play-chrome__hint">
        {cursorAim ? 'Click shoots · Esc or Stop ends Play' : 'Esc releases mouse · Stop ends Play'}
      </span>
    </div>
  );
}
