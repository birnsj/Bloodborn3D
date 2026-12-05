import { useEffect, useRef, useState } from 'react';
import { IconPlay, IconPause, IconSpeaker } from './icons.jsx';
import { formatAudioTime } from './audioTime.js';
import { helpProps } from './hoverHelp/helpProps.js';
import './audioPlayer.css';

/**
 * Editor-chrome audio transport (play / seek / mute / volume / loop).
 * Remount with a `key` when `src` changes so transport state resets.
 * @param {{
 *   src?: string | null,
 *   className?: string,
 *   label?: string,
 *   showVolume?: boolean,
 *   showLoop?: boolean,
 *   volumeHelpId?: string | null,
 *   loopHelpId?: string | null,
 *   onTimeChange?: (sec: number) => void,
 *   onDurationChange?: (sec: number) => void,
 *   seekTo?: number | null,
 * }} props
 */
export function AudioPlayerBar({
  src = null,
  className = '',
  label = 'Audio preview',
  showVolume = false,
  showLoop = false,
  volumeHelpId = null,
  loopHelpId = null,
  onTimeChange = null,
  onDurationChange = null,
  seekTo = null,
}) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [loop, setLoop] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = muted ? 0 : volume;
  }, [volume, muted]);

  useEffect(() => {
    if (seekTo == null || !Number.isFinite(seekTo)) return;
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = seekTo;
    setCurrent(seekTo);
  }, [seekTo]);

  if (!src) {
    return (
      <div className={`bb-audio-player is-empty ${className}`.trim()} role="group" aria-label={label}>
        <span className="bb-audio-player__empty">No audio</span>
      </div>
    );
  }

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  const onSeek = (e) => {
    const el = audioRef.current;
    if (!el) return;
    const next = Number(e.target.value);
    if (!Number.isFinite(next)) return;
    el.currentTime = next;
    setCurrent(next);
    onTimeChange?.(next);
  };

  const max = duration > 0 ? duration : 0;
  const progress = max > 0 ? Math.min(1, current / max) : 0;

  return (
    <div className={`bb-audio-player ${className}`.trim()} role="group" aria-label={label}>
      <audio
        ref={audioRef}
        src={src}
        muted={muted}
        loop={loop}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          const next = Number.isFinite(d) ? d : 0;
          setDuration(next);
          setReady(true);
          onDurationChange?.(next);
        }}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime || 0;
          setCurrent(t);
          onTimeChange?.(t);
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          if (!loop) {
            setPlaying(false);
            setCurrent(0);
            onTimeChange?.(0);
          }
        }}
      />
      <button
        type="button"
        className="bb-btn bb-btn--icon bb-audio-player__play"
        onClick={togglePlay}
        disabled={!ready && duration <= 0}
        aria-label={playing ? 'Pause' : 'Play'}
      >
        {playing ? <IconPause /> : <IconPlay />}
      </button>
      <span className="bb-audio-player__time" aria-live="off">
        {formatAudioTime(current)}
        <span className="bb-audio-player__time-sep"> / </span>
        {formatAudioTime(duration)}
      </span>
      <div className="bb-audio-player__seek-wrap">
        <div
          className="bb-audio-player__seek-fill"
          style={{ width: `${progress * 100}%` }}
          aria-hidden
        />
        <input
          type="range"
          className="bb-audio-player__seek"
          min={0}
          max={max || 0}
          step={0.01}
          value={Math.min(current, max || 0)}
          disabled={!ready && duration <= 0}
          onChange={onSeek}
          aria-label="Seek"
        />
      </div>
      {showVolume && (
        <label
          className="bb-audio-player__volume"
          {...(volumeHelpId ? helpProps(volumeHelpId) : {})}
        >
          <span className="bb-audio-player__volume-label">Vol</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="Volume"
          />
        </label>
      )}
      {showLoop && (
        <button
          type="button"
          className={`bb-btn bb-btn--ghost bb-audio-player__loop${loop ? ' is-on' : ''}`}
          onClick={() => setLoop((v) => !v)}
          aria-label={loop ? 'Disable loop' : 'Enable loop'}
          aria-pressed={loop}
          {...(loopHelpId ? helpProps(loopHelpId) : {})}
        >
          Loop
        </button>
      )}
      <button
        type="button"
        className={`bb-btn bb-btn--icon bb-btn--ghost bb-audio-player__mute${muted ? ' is-muted' : ''}`}
        onClick={() => setMuted((m) => !m)}
        aria-label={muted ? 'Unmute' : 'Mute'}
        aria-pressed={muted}
      >
        <IconSpeaker />
      </button>
    </div>
  );
}
