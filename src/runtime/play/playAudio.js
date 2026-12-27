/**
 * Play / player sounds. Owned by GameRuntime; no extra audio library.
 * One-shots cover footsteps and hits. A looping clip is the level song.
 */
export function createPlayAudio({ getAudioUrl } = {}) {
  let disposed = false;
  /** @type {Set<HTMLAudioElement>} */
  const playing = new Set();
  /** @type {HTMLAudioElement|null} */
  let looping = null;

  function stopAll() {
    looping = null;
    for (const audio of playing) {
      try { audio.pause(); } catch { /* ignore */ }
    }
    playing.clear();
  }

  function startClip(soundId, { loop = false } = {}) {
    if (disposed || !soundId || typeof getAudioUrl !== 'function') return null;
    if (typeof Audio === 'undefined') return null;
    const url = getAudioUrl(soundId);
    if (!url) return null;
    try {
      const audio = new Audio(url);
      audio.loop = Boolean(loop);
      playing.add(audio);
      const forget = () => {
        playing.delete(audio);
        if (looping === audio) looping = null;
      };
      audio.addEventListener('ended', forget);
      audio.addEventListener('error', forget);
      const started = audio.play();
      if (started && typeof started.catch === 'function') {
        started.catch(() => forget());
      }
      return audio;
    } catch {
      return null;
    }
  }

  return {
    play(soundId) {
      return Boolean(startClip(soundId));
    },
    playLoop(soundId) {
      if (looping) {
        try { looping.pause(); } catch { /* ignore */ }
        playing.delete(looping);
        looping = null;
      }
      const audio = startClip(soundId, { loop: true });
      if (!audio) return false;
      looping = audio;
      return true;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stopAll();
    },
  };
}

/** Start the level song when Play or the player begins. No music stays silent. */
export function playWorldSong(audio, play) {
  const songId = play?.songAssetId;
  if (!songId) return false;
  if (play?.songLoop === false) return Boolean(audio?.play?.(songId));
  return Boolean(audio?.playLoop?.(songId));
}
