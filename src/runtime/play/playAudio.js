/**
 * One-shot Play / player sounds. Owned by GameRuntime; no extra audio library.
 */
export function createPlayAudio({ getAudioUrl } = {}) {
  let disposed = false;
  /** @type {Set<HTMLAudioElement>} */
  const playing = new Set();

  function stopAll() {
    for (const audio of playing) {
      try { audio.pause(); } catch { /* ignore */ }
    }
    playing.clear();
  }

  return {
    play(soundId) {
      if (disposed || !soundId || typeof getAudioUrl !== 'function') return false;
      if (typeof Audio === 'undefined') return false;
      const url = getAudioUrl(soundId);
      if (!url) return false;
      try {
        const audio = new Audio(url);
        playing.add(audio);
        const forget = () => playing.delete(audio);
        audio.addEventListener('ended', forget);
        audio.addEventListener('error', forget);
        const started = audio.play();
        if (started && typeof started.catch === 'function') {
          started.catch(() => forget());
        }
        return true;
      } catch {
        return false;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stopAll();
    },
  };
}
