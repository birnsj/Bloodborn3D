import { useCallback, useEffect, useMemo, useState } from 'react';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import {
  VIDEO_FADE_MAX_MS,
  VIDEO_SPEED_MAX,
  VIDEO_SPEED_MIN,
  validateSpeed,
  validateTrim,
} from '../../providers/video/ffmpegArgs.js';
import { fetchVideoToolsStatus, probeStagingVideo } from '../../io/videoToolsClient.js';
import {
  openArtApplyVideoEdit,
  openArtFrameAsReference,
  openArtRevertVideoEdits,
} from './openArtVideoEdit.js';

/** m:ss.s for clip positions (the audio helper only shows whole seconds). */
function formatClock(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00.0';
  const whole = Math.floor(sec);
  const tenth = Math.floor((sec - whole) * 10);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}.${tenth}`;
}

/**
 * Local video edit tools for an OpenArt video result: trim + fades, speed, audio, join, frame grab.
 * Free and local (ffmpeg on this machine); edits replace the staged clip, Revert restores the
 * original, and Import to Videos imports whatever is currently staged.
 */
export function OpenArtVideoTools({ videoRef, staging, busy }) {
  const { notify, setStatus, registry } = useAssetBrowser();
  const [tools, setTools] = useState(null);
  const [info, setInfo] = useState(null);
  const [pending, setPending] = useState(null);
  const [inSec, setInSec] = useState(null);
  const [outSec, setOutSec] = useState(null);
  const [fadeInMs, setFadeInMs] = useState('0');
  const [fadeOutMs, setFadeOutMs] = useState('0');
  const [speed, setSpeed] = useState('1');
  const [audioAssetId, setAudioAssetId] = useState('');
  const [clipAssetId, setClipAssetId] = useState('');
  const [joinPosition, setJoinPosition] = useState('after');

  const stagingId = staging?.stagingId || null;
  const editVersion = staging?.editVersion || 0;
  const toolsOk = Boolean(tools?.ok);
  const locked = busy || Boolean(pending) || !toolsOk || !stagingId;
  const duration = info?.probe?.durationSec ?? null;

  useEffect(() => {
    let alive = true;
    fetchVideoToolsStatus()
      .then((s) => { if (alive) setTools(s); })
      .catch((err) => { if (alive) setTools({ ok: false, error: err.message || String(err) }); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!stagingId || !toolsOk) return undefined;
    let alive = true;
    probeStagingVideo(stagingId)
      .then((r) => { if (alive) setInfo(r); })
      .catch(() => { if (alive) setInfo(null); });
    return () => { alive = false; };
  }, [stagingId, editVersion, toolsOk]);

  const recheck = useCallback(() => {
    fetchVideoToolsStatus({ refresh: true })
      .then(setTools)
      .catch((err) => setTools({ ok: false, error: err.message || String(err) }));
  }, []);

  const registryAssets = registry?.assets;
  const audioAssets = useMemo(
    () => (Array.isArray(registryAssets) ? registryAssets : []).filter((a) => a?.kind === 'audio'),
    [registryAssets],
  );
  const videoAssets = useMemo(
    () => (Array.isArray(registryAssets) ? registryAssets : []).filter((a) => a?.kind === 'video'),
    [registryAssets],
  );

  // Client-side checks mirror the server so a bad region disables the button with a reason.
  const trimPlan = useMemo(() => {
    if (duration == null) return { ok: false, reason: 'Waiting for the clip length' };
    try {
      const t = validateTrim({
        startSec: inSec ?? 0,
        endSec: outSec ?? duration,
        durationSec: duration,
        fadeInMs: Number(fadeInMs) || 0,
        fadeOutMs: Number(fadeOutMs) || 0,
      });
      const whole = t.startSec === 0 && Math.abs(t.endSec - duration) < 0.05;
      if (whole && !t.fadeInMs && !t.fadeOutMs) {
        return { ok: false, reason: 'Set In / Out or a fade first' };
      }
      return { ok: true, reason: null };
    } catch (err) {
      return { ok: false, reason: err.message };
    }
  }, [duration, fadeInMs, fadeOutMs, inSec, outSec]);

  const speedPlan = useMemo(() => {
    try {
      const f = validateSpeed(speed);
      return f === 1 ? { ok: false, reason: 'Pick a speed other than 1×' } : { ok: true, reason: null };
    } catch (err) {
      return { ok: false, reason: err.message };
    }
  }, [speed]);

  const run = useCallback(async (label, task, done) => {
    setPending(label);
    setStatus(`${label}…`);
    try {
      const result = await task();
      setStatus(done || `${label} done`);
      return result;
    } catch (err) {
      notify(err.message || String(err));
      setStatus(`${label} failed`);
      return null;
    } finally {
      setPending(null);
    }
  }, [notify, setStatus]);

  const playhead = () => videoRef?.current?.currentTime ?? 0;

  const onApplyTrim = () => run('Trimming video', async () => {
    await openArtApplyVideoEdit('trim', {
      startSec: inSec ?? 0,
      endSec: outSec ?? duration,
      fadeInMs: Number(fadeInMs) || 0,
      fadeOutMs: Number(fadeOutMs) || 0,
    });
    setInSec(null);
    setOutSec(null);
  }, 'Video trimmed');

  const onApplySpeed = () => run('Changing speed', async () => {
    await openArtApplyVideoEdit('speed', { factor: Number(speed) });
    setSpeed('1');
  }, 'Video speed changed');

  const onMute = () => run('Removing audio', () => openArtApplyVideoEdit('mute'), 'Audio removed');

  const onReplaceAudio = () => run(
    'Replacing audio',
    () => openArtApplyVideoEdit('replace-audio', { assetId: audioAssetId }),
    'Audio replaced',
  );

  const onJoin = () => run(
    'Joining clips',
    async () => {
      await openArtApplyVideoEdit('concat', { assetId: clipAssetId, position: joinPosition });
      setInSec(null);
      setOutSec(null);
    },
    'Clips joined',
  );

  const onFrame = (last) => run('Grabbing frame', async () => {
    const frame = await openArtFrameAsReference({ atSec: playhead(), last });
    notify(`Frame saved as the image reference (${frame.fileName}). Generate in Image to video to animate it.`);
  }, 'Frame set as reference');

  const onRevert = () => run('Restoring original', async () => {
    await openArtRevertVideoEdits();
    setInSec(null);
    setOutSec(null);
  }, 'Original video restored');

  const probe = info?.probe;

  return (
    <div className="bb-openart-video-tools" aria-label="Video edit tools">
      {tools && !tools.ok && (
        <p className="bb-ai-controls__error" role="alert">
          {tools.error || 'ffmpeg is not available.'}{' '}
          <button type="button" className="bb-btn bb-btn--ghost" onClick={recheck}>
            Check again
          </button>
        </p>
      )}

      <div className="bb-openart-video-tools__row" role="group" aria-label="Trim">
        <span className="bb-field-caption bb-openart-video-tools__label">Trim</span>
        <button
          type="button"
          className="bb-btn"
          disabled={locked}
          onClick={() => setInSec(playhead())}
          {...helpProps('openart.video.setIn')}
        >
          Set In
        </button>
        <button
          type="button"
          className="bb-btn"
          disabled={locked}
          onClick={() => setOutSec(playhead())}
          {...helpProps('openart.video.setOut')}
        >
          Set Out
        </button>
        <button
          type="button"
          className="bb-btn bb-btn--ghost"
          disabled={locked || (inSec == null && outSec == null)}
          onClick={() => { setInSec(null); setOutSec(null); }}
          {...helpProps('openart.video.resetRegion')}
        >
          Reset
        </button>
        <span className="bb-muted bb-openart-video-tools__readout">
          In {inSec == null ? 'start' : formatClock(inSec)} · Out {outSec == null ? 'end' : formatClock(outSec)}
        </span>
        <label className="bb-openart-video-tools__num" {...helpProps('openart.video.fadeIn')}>
          <span className="bb-muted">Fade in ms</span>
          <ScrubNumberInput
            min={0}
            max={VIDEO_FADE_MAX_MS}
            step={50}
            value={Number(fadeInMs) || 0}
            disabled={locked}
            aria-label="Fade in (ms)"
            onChange={(n) => setFadeInMs(n)}
          />
        </label>
        <label className="bb-openart-video-tools__num" {...helpProps('openart.video.fadeOut')}>
          <span className="bb-muted">Fade out ms</span>
          <ScrubNumberInput
            min={0}
            max={VIDEO_FADE_MAX_MS}
            step={50}
            value={Number(fadeOutMs) || 0}
            disabled={locked}
            aria-label="Fade out (ms)"
            onChange={(n) => setFadeOutMs(n)}
          />
        </label>
        <button
          type="button"
          className="bb-btn"
          disabled={locked || !trimPlan.ok}
          title={trimPlan.ok ? undefined : trimPlan.reason}
          onClick={onApplyTrim}
          {...helpProps('openart.video.applyTrim', trimPlan.ok ? null : trimPlan.reason)}
        >
          Apply Trim
        </button>
      </div>

      <div className="bb-openart-video-tools__row" role="group" aria-label="Speed">
        <span className="bb-field-caption bb-openart-video-tools__label">Speed</span>
        <label className="bb-openart-video-tools__num" {...helpProps('openart.video.speed')}>
          <ScrubNumberInput
            min={VIDEO_SPEED_MIN}
            max={VIDEO_SPEED_MAX}
            step={0.25}
            value={Number(speed) || 0}
            disabled={locked}
            aria-label="Speed factor"
            onChange={(n) => setSpeed(n)}
          />
          <span className="bb-muted">×</span>
        </label>
        <button
          type="button"
          className="bb-btn"
          disabled={locked || !speedPlan.ok}
          title={speedPlan.ok ? undefined : speedPlan.reason}
          onClick={onApplySpeed}
          {...helpProps('openart.video.applySpeed', speedPlan.ok ? null : speedPlan.reason)}
        >
          Apply Speed
        </button>
      </div>

      <div className="bb-openart-video-tools__row" role="group" aria-label="Audio">
        <span className="bb-field-caption bb-openart-video-tools__label">Audio</span>
        <button
          type="button"
          className="bb-btn"
          disabled={locked || probe?.hasAudio === false}
          onClick={onMute}
          {...helpProps('openart.video.removeAudio', probe?.hasAudio === false ? 'This clip has no audio.' : null)}
        >
          Remove Audio
        </button>
        <select
          className="bb-input bb-openart-video-tools__pick"
          value={audioAssetId}
          disabled={locked || !audioAssets.length}
          aria-label="Replacement sound"
          onChange={(e) => setAudioAssetId(e.target.value)}
          {...helpProps('openart.video.audioAsset')}
        >
          <option value="">{audioAssets.length ? 'Pick a sound…' : 'No Sounds/ assets'}</option>
          {audioAssets.map((a) => (
            <option key={a.id} value={a.id}>{a.name || a.id}</option>
          ))}
        </select>
        <button
          type="button"
          className="bb-btn"
          disabled={locked || !audioAssetId}
          onClick={onReplaceAudio}
          {...helpProps('openart.video.replaceAudio', audioAssetId ? null : 'Pick a sound first.')}
        >
          Replace Audio
        </button>
      </div>

      <div className="bb-openart-video-tools__row" role="group" aria-label="Join">
        <span className="bb-field-caption bb-openart-video-tools__label">Join</span>
        <select
          className="bb-input bb-openart-video-tools__pick"
          value={clipAssetId}
          disabled={locked || !videoAssets.length}
          aria-label="Clip to join"
          onChange={(e) => setClipAssetId(e.target.value)}
          {...helpProps('openart.video.joinClip')}
        >
          <option value="">{videoAssets.length ? 'Pick a clip…' : 'No Videos/ assets'}</option>
          {videoAssets.map((a) => (
            <option key={a.id} value={a.id}>{a.name || a.id}</option>
          ))}
        </select>
        <select
          className="bb-input"
          value={joinPosition}
          disabled={locked}
          aria-label="Join position"
          onChange={(e) => setJoinPosition(e.target.value)}
          {...helpProps('openart.video.joinPosition')}
        >
          <option value="after">after this clip</option>
          <option value="before">before this clip</option>
        </select>
        <button
          type="button"
          className="bb-btn"
          disabled={locked || !clipAssetId}
          onClick={onJoin}
          {...helpProps('openart.video.join', clipAssetId ? null : 'Pick a clip first.')}
        >
          Join
        </button>
      </div>

      <div className="bb-openart-video-tools__row" role="group" aria-label="Frame">
        <span className="bb-field-caption bb-openart-video-tools__label">Frame</span>
        <button
          type="button"
          className="bb-btn"
          disabled={locked}
          onClick={() => onFrame(false)}
          {...helpProps('openart.video.frameAtPlayhead')}
        >
          Playhead → Reference
        </button>
        <button
          type="button"
          className="bb-btn"
          disabled={locked}
          onClick={() => onFrame(true)}
          {...helpProps('openart.video.lastFrame')}
        >
          Last Frame → Reference
        </button>
      </div>

      <div className="bb-openart-video-tools__row bb-openart-video-tools__foot">
        {probe && (
          <span className="bb-muted">
            {formatClock(probe.durationSec)} · {probe.width}×{probe.height}
            {probe.fps ? ` · ${probe.fps} fps` : ''} · {probe.hasAudio ? 'audio' : 'no audio'}
            {info?.editCount ? ` · ${info.editCount} edit${info.editCount === 1 ? '' : 's'}` : ''}
          </span>
        )}
        {pending && <span className="bb-muted">{pending}…</span>}
        <button
          type="button"
          className="bb-btn bb-btn--ghost"
          disabled={locked || !info?.edited}
          onClick={onRevert}
          {...helpProps('openart.video.revert', info?.edited ? null : 'Nothing to restore yet.')}
        >
          Revert to Original
        </button>
      </div>
    </div>
  );
}
