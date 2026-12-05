import { useCallback, useEffect, useMemo, useState } from 'react';
import { AudioPlayerBar } from '../../ui/AudioPlayerBar.jsx';
import { formatAudioTime } from '../../ui/audioTime.js';
import { computeWaveformPeaks, decodeAudioUrl } from '../../ui/audioWav.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import '../../ui/audioPlayer.css';

/**
 * Result Preview player: transport + waveform + in/out region.
 */
export function ElevenLabsAudioPreview({
  src = null,
  inSec = null,
  outSec = null,
  onTimeChange = null,
  onDurationChange = null,
}) {
  const [peaks, setPeaks] = useState([]);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [seekTo, setSeekTo] = useState(null);
  const [waveError, setWaveError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setPeaks([]);
    setWaveError(null);
    setDuration(0);
    setCurrent(0);
    if (!src) return undefined;
    decodeAudioUrl(src)
      .then((buf) => {
        if (cancelled) return;
        setPeaks(computeWaveformPeaks(buf, 160));
        setDuration(buf.duration);
        onDurationChange?.(buf.duration);
      })
      .catch((err) => {
        if (cancelled) return;
        setWaveError(err.message || String(err));
      });
    return () => { cancelled = true; };
    // Intentionally only re-decode when src changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  const region = useMemo(() => {
    const hasIn = inSec != null && Number.isFinite(inSec);
    const hasOut = outSec != null && Number.isFinite(outSec);
    if (!hasIn && !hasOut) return null;
    const start = hasIn ? Math.max(0, inSec) : 0;
    const end = hasOut ? Math.max(start, outSec) : (duration || start);
    return { start, end, length: Math.max(0, end - start) };
  }, [inSec, outSec, duration]);

  const onWaveClick = useCallback((e) => {
    if (!duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const t = x * duration;
    setSeekTo(t);
    setCurrent(t);
    onTimeChange?.(t);
  }, [duration, onTimeChange]);

  const inPct = duration > 0 && inSec != null ? (inSec / duration) * 100 : null;
  const outPct = duration > 0 && outSec != null ? (outSec / duration) * 100 : null;
  const playPct = duration > 0 ? (current / duration) * 100 : 0;

  return (
    <div className="bb-elevenlabs-preview">
      <AudioPlayerBar
        key={src}
        src={src}
        label="ElevenLabs staging preview"
        showVolume
        showLoop
        volumeHelpId="ai.elevenlabs.volume"
        loopHelpId="ai.elevenlabs.loop"
        seekTo={seekTo}
        onTimeChange={(t) => {
          setCurrent(t);
          onTimeChange?.(t);
        }}
        onDurationChange={(d) => {
          setDuration(d);
          onDurationChange?.(d);
        }}
      />

      <div
        className="bb-elevenlabs-wave"
        role="img"
        aria-label="Waveform"
        onClick={onWaveClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') onWaveClick(e);
        }}
        tabIndex={0}
        {...helpProps('ai.elevenlabs.waveform')}
      >
        {peaks.length > 0 ? (
          <div className="bb-elevenlabs-wave__bars" aria-hidden>
            {peaks.map((p, i) => (
              <span
                // eslint-disable-next-line react/no-array-index-key
                key={i}
                className="bb-elevenlabs-wave__bar"
                style={{ height: `${Math.max(4, p * 100)}%` }}
              />
            ))}
          </div>
        ) : (
          <div className="bb-elevenlabs-wave__placeholder">
            {waveError || (src ? 'Loading waveform…' : 'No audio')}
          </div>
        )}
        {region && duration > 0 && (
          <div
            className="bb-elevenlabs-wave__region"
            style={{
              left: `${(region.start / duration) * 100}%`,
              width: `${(region.length / duration) * 100}%`,
            }}
            aria-hidden
          />
        )}
        {inPct != null && (
          <div className="bb-elevenlabs-wave__mark is-in" style={{ left: `${inPct}%` }} aria-hidden />
        )}
        {outPct != null && (
          <div className="bb-elevenlabs-wave__mark is-out" style={{ left: `${outPct}%` }} aria-hidden />
        )}
        <div className="bb-elevenlabs-wave__playhead" style={{ left: `${playPct}%` }} aria-hidden />
      </div>

      <p className="bb-muted bb-elevenlabs-wave__meta">
        {region
          ? `Region ${formatAudioTime(region.start)} → ${formatAudioTime(region.end)} (${region.length.toFixed(2)}s)`
          : 'Click waveform to seek. Set In / Out at the playhead to mark a trim region.'}
      </p>
    </div>
  );
}
