/**
 * Play / player sounds. Owned by GameRuntime; no extra audio library.
 * One-shots cover footsteps and hits. A looping clip is the level song.
 * A browser may refuse the song until a click or key. Keep that song and
 * start it on the first gesture.
 */
export function createPlayAudio({ getAudioUrl } = {}) {
  let disposed = false;
  /** @type {Set<HTMLAudioElement>} */
  const playing = new Set();
  /** @type {HTMLAudioElement|null} */
  let looping = null;
  let unlockArmed = false;

  function gestureTarget() {
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') return window;
    return null;
  }

  function disarmUnlock() {
    const target = gestureTarget();
    if (!unlockArmed || !target) {
      unlockArmed = false;
      return;
    }
    target.removeEventListener('pointerdown', onGesture, true);
    target.removeEventListener('keydown', onGesture, true);
    unlockArmed = false;
  }

  function resumeLoop() {
    if (disposed || !looping) return false;
    try {
      const started = looping.play();
      if (started && typeof started.then === 'function') {
        started.then(() => disarmUnlock()).catch(() => {
          /* A later gesture can try again while the song is still held. */
        });
      } else {
        disarmUnlock();
      }
      return true;
    } catch {
      return false;
    }
  }

  function onGesture() {
    resumeLoop();
  }

  function armUnlock() {
    const target = gestureTarget();
    if (unlockArmed || !target || disposed) return;
    unlockArmed = true;
    target.addEventListener('pointerdown', onGesture, true);
    target.addEventListener('keydown', onGesture, true);
  }

  function stopAll() {
    looping = null;
    disarmUnlock();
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
        started.catch(() => {
          if (loop && looping === audio) {
            armUnlock();
            return;
          }
          forget();
        });
      }
      if (loop) armUnlock();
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
    resume() {
      return resumeLoop();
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
