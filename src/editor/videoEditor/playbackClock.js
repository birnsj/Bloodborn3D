import { getVideoEditorState, setPlayhead } from './videoEditorStore.js';
import { pause } from './videoEditorActions.js';

/**
 * Advances the playhead from the wall clock while playing. The monitor then syncs its media
 * elements to the playhead, so the clock (not any one video element) is the time source.
 */
export function startPlaybackClock() {
  let raf = 0;
  let last = null;
  let carry = 0;

  const tick = (now) => {
    raf = requestAnimationFrame(tick);
    const { ui, seq, duration } = getVideoEditorState();
    if (!ui.playing || !ui.shuttle) {
      last = null;
      carry = 0;
      return;
    }
    if (last == null) last = now;
    carry += ((now - last) / 1000) * seq.fps * ui.shuttle;
    last = now;
    const whole = Math.trunc(carry);
    if (!whole) return;
    carry -= whole;
    const next = ui.playhead + whole;
    if (next >= duration && ui.shuttle > 0) {
      setPlayhead(duration);
      pause();
    } else if (next <= 0 && ui.shuttle < 0) {
      setPlayhead(0);
      pause();
    } else {
      setPlayhead(next);
    }
  };

  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}
