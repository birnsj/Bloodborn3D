import { useCallback, useEffect, useState } from 'react';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import {
  ADJUST_MAX,
  ADJUST_MIN,
  CROP_PRESETS,
  MAX_OUTPUT_EDGE,
  resizeKeepingAspect,
} from '../imageEdit/imageEditRecipe.js';
import { editImage, imageSourceFromOpenArt } from '../imageEdit/imageEditLaunch.js';
import { fetchUpscaleStatus } from '../../io/imageToolsClient.js';
import {
  openArtApplyImageEdit,
  openArtPrepareRerender,
  openArtRevertImageEdits,
  openArtUpscaleImageLocal,
} from './openArtImageEdit.js';
import { MATCH_PICTURE, RERENDER_TARGETS } from './openArtRerender.js';

const SHAPES = CROP_PRESETS.filter((p) => p.aspect);

function gcd(a, b) {
  return b ? gcd(b, a % b) : a;
}

/** "1024×512" -> "2:1"; odd sizes fall back to a two-decimal ratio ("1.47:1"). */
function pictureRatioLabel(width, height) {
  const d = gcd(width, height);
  const w = width / d;
  const h = height / d;
  return w <= 32 && h <= 32 ? `${w}:${h}` : `${(width / height).toFixed(2)}:1`;
}

/** Natural size of the staged picture, read from the preview URL (null until it loads). */
function useImageSize(url) {
  const [size, setSize] = useState({ url: null, width: 0, height: 0 });
  useEffect(() => {
    if (!url) return undefined;
    let live = true;
    const img = new Image();
    img.onload = () => {
      if (live) setSize({ url, width: img.naturalWidth, height: img.naturalHeight });
    };
    img.src = url;
    return () => { live = false; };
  }, [url]);
  return size.url === url && url ? size : null;
}

/**
 * Image edit tools for an OpenArt image result: rotate, flip, crop, resize, adjust, AI upscale.
 * Shown automatically in the same place as the video tools. The edits are free and local (drawn
 * in this browser, or upscaled by the local Real-ESRGAN); Re-render with OpenArt only fills in the
 * controls for a paid run. Edits replace the staged picture, Revert restores the original, and Import Texture /
 * Create Material / Save to Project Art / Send to Meshy use whatever is currently staged.
 * Mount with a key of the staging id and edit version so the fields reset after each edit.
 */
export function OpenArtImageTools({ staging, previewUrl, busy, aspectOptions = [] }) {
  const { notify, setStatus } = useAssetBrowser();
  const [pending, setPending] = useState(null);
  const [shape, setShape] = useState('1:1');
  const [lock, setLock] = useState(true);
  const [draft, setDraft] = useState({ width: null, height: null });
  const [adjust, setAdjust] = useState({ brightness: '0', contrast: '0', saturation: '0' });
  const [upscaler, setUpscaler] = useState(null);
  const [rerenderTarget, setRerenderTarget] = useState('4K');
  const [rerenderAspect, setRerenderAspect] = useState(MATCH_PICTURE);
  // A ratio the newly selected model does not list reads as "Match picture".
  const aspectValue = aspectOptions.includes(rerenderAspect) ? rerenderAspect : MATCH_PICTURE;

  const stagingId = staging?.stagingId || null;
  const dims = useImageSize(stagingId ? previewUrl : null);
  const locked = busy || Boolean(pending) || !stagingId || !dims;
  const edited = Boolean(staging?.originalFileName && staging.originalFileName !== staging.fileName);
  const editCount = Array.isArray(staging?.edits) ? staging.edits.length : 0;

  const widthText = draft.width ?? (dims ? String(dims.width) : '');
  const heightText = draft.height ?? (dims ? String(dims.height) : '');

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

  const edit = (label, op, params, done) => run(label, () => openArtApplyImageEdit(op, params), done);

  useEffect(() => {
    let live = true;
    fetchUpscaleStatus()
      .then((s) => { if (live) setUpscaler(s); })
      .catch((err) => { if (live) setUpscaler({ ok: false, error: err.message || String(err) }); });
    return () => { live = false; };
  }, []);

  const recheckUpscaler = () => {
    fetchUpscaleStatus({ refresh: true })
      .then(setUpscaler)
      .catch((err) => setUpscaler({ ok: false, error: err.message || String(err) }));
  };

  const upscaleReason = (scale) => {
    if (!upscaler?.ok) return upscaler ? 'The local upscaler is not installed.' : 'Checking for the local upscaler…';
    if (dims && Math.max(dims.width, dims.height) * scale > MAX_OUTPUT_EDGE) {
      return `The result would be larger than ${MAX_OUTPUT_EDGE}px on a side.`;
    }
    return null;
  };

  const onUpscale = (scale) => run(
    `Upscaling ${scale}× (local AI)`,
    () => openArtUpscaleImageLocal(scale),
    `Image upscaled ${scale}×`,
  );

  const onRerender = () => run('Setting up the OpenArt re-render', async () => {
    const { values, notes } = await openArtPrepareRerender(rerenderTarget, aspectValue);
    const shape = values.aspectRatio || values.aspect_ratio;
    const size = [values.resolution, shape].filter(Boolean).join(', ');
    const sizeText = size ? ` at ${size}` : '';
    notify([
      `Re-render set up${sizeText}: Image to image, with this result as the reference and a "reproduce exactly" prompt.`,
      ...notes,
      'Nothing is spent yet. Press Estimate, then Generate… to run it.',
    ].join(' '));
  }, 'Re-render ready to estimate');

  const onWidth = (value) => {
    if (lock && dims && Number(value) >= 1) {
      const next = resizeKeepingAspect(dims, { width: Number(value) });
      setDraft({ width: value, height: String(next.height) });
    } else setDraft((d) => ({ ...d, width: value }));
  };
  const onHeight = (value) => {
    if (lock && dims && Number(value) >= 1) {
      const next = resizeKeepingAspect(dims, { height: Number(value) });
      setDraft({ width: String(next.width), height: value });
    } else setDraft((d) => ({ ...d, height: value }));
  };

  const sizeChanged = dims && (Number(widthText) !== dims.width || Number(heightText) !== dims.height);
  const adjustChanged = Object.values(adjust).some((v) => Number(v) !== 0);

  const adjustField = (key, label, helpId) => (
    <label className="bb-openart-video-tools__num" {...helpProps(helpId)}>
      <span className="bb-muted">{label}</span>
      <input
        className="bb-input"
        type="number"
        min={ADJUST_MIN}
        max={ADJUST_MAX}
        step={5}
        value={adjust[key]}
        disabled={locked}
        onChange={(e) => setAdjust((a) => ({ ...a, [key]: e.target.value }))}
      />
    </label>
  );

  const editWindowSource = stagingId && previewUrl
    ? imageSourceFromOpenArt({ previewUrl, fileName: staging.fileName, stagingId })
    : null;

  return (
    <div className="bb-openart-video-tools bb-openart-image-tools" aria-label="Image edit tools">
      <div className="bb-openart-video-tools__row" role="group" aria-label="Orient">
        <span className="bb-field-caption bb-openart-video-tools__label">Orient</span>
        <button type="button" className="bb-btn" disabled={locked}
          onClick={() => edit('Rotating image', 'rotate-left', {}, 'Image rotated')}
          {...helpProps('openart.image.rotateLeft')}>Rotate Left</button>
        <button type="button" className="bb-btn" disabled={locked}
          onClick={() => edit('Rotating image', 'rotate-right', {}, 'Image rotated')}
          {...helpProps('openart.image.rotateRight')}>Rotate Right</button>
        <button type="button" className="bb-btn" disabled={locked}
          onClick={() => edit('Flipping image', 'flip-horizontal', {}, 'Image flipped')}
          {...helpProps('openart.image.flipHorizontal')}>Flip H</button>
        <button type="button" className="bb-btn" disabled={locked}
          onClick={() => edit('Flipping image', 'flip-vertical', {}, 'Image flipped')}
          {...helpProps('openart.image.flipVertical')}>Flip V</button>
      </div>

      <div className="bb-openart-video-tools__row" role="group" aria-label="Crop">
        <span className="bb-field-caption bb-openart-video-tools__label">Crop</span>
        <select
          className="bb-input"
          value={shape}
          disabled={locked}
          aria-label="Crop shape"
          onChange={(e) => setShape(e.target.value)}
          {...helpProps('openart.image.cropShape')}
        >
          {SHAPES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
        <button type="button" className="bb-btn" disabled={locked}
          onClick={() => edit('Cropping image', 'crop', { shape }, 'Image cropped')}
          {...helpProps('openart.image.applyCrop')}>Crop to Shape</button>
        <button type="button" className="bb-btn bb-btn--ghost" disabled={locked || !editWindowSource}
          onClick={() => editImage(editWindowSource)}
          {...helpProps('openart.image.editWindow')}>Edit…</button>
      </div>

      <div className="bb-openart-video-tools__row" role="group" aria-label="Size">
        <span className="bb-field-caption bb-openart-video-tools__label">Size</span>
        <label className="bb-openart-video-tools__num" {...helpProps('openart.image.width')}>
          <input className="bb-input" type="number" min={1} step={1} value={widthText}
            disabled={locked} aria-label="Width in pixels" onChange={(e) => onWidth(e.target.value)} />
          <span className="bb-muted">×</span>
        </label>
        <label className="bb-openart-video-tools__num" {...helpProps('openart.image.height')}>
          <input className="bb-input" type="number" min={1} step={1} value={heightText}
            disabled={locked} aria-label="Height in pixels" onChange={(e) => onHeight(e.target.value)} />
          <span className="bb-muted">px</span>
        </label>
        <label className="bb-openart-video-tools__num" {...helpProps('openart.image.lockAspect')}>
          <input type="checkbox" checked={lock} disabled={locked} onChange={(e) => setLock(e.target.checked)} />
          <span className="bb-muted">Keep proportions</span>
        </label>
        <button type="button" className="bb-btn" disabled={locked || !sizeChanged}
          onClick={() => edit('Resizing image', 'resize', { width: Number(widthText), height: Number(heightText) }, 'Image resized')}
          {...helpProps('openart.image.applySize', sizeChanged ? null : 'Type a new size first.')}>Apply Size</button>
      </div>

      <div className="bb-openart-video-tools__row" role="group" aria-label="Adjust">
        <span className="bb-field-caption bb-openart-video-tools__label">Adjust</span>
        {adjustField('brightness', 'Brightness', 'openart.image.brightness')}
        {adjustField('contrast', 'Contrast', 'openart.image.contrast')}
        {adjustField('saturation', 'Saturation', 'openart.image.saturation')}
        <button type="button" className="bb-btn" disabled={locked || !adjustChanged}
          onClick={() => edit('Adjusting image', 'adjust', {
            brightness: Number(adjust.brightness) || 0,
            contrast: Number(adjust.contrast) || 0,
            saturation: Number(adjust.saturation) || 0,
          }, 'Image adjusted')}
          {...helpProps('openart.image.applyAdjust', adjustChanged ? null : 'Set a value first.')}>Apply Adjust</button>
      </div>

      <div className="bb-openart-video-tools__row" role="group" aria-label="Upscale">
        <span className="bb-field-caption bb-openart-video-tools__label">Upscale</span>
        {[2, 4].map((scale) => {
          const reason = upscaleReason(scale);
          return (
            <button key={scale} type="button" className="bb-btn" disabled={locked || Boolean(reason)}
              title={reason || undefined}
              onClick={() => onUpscale(scale)}
              {...helpProps(scale === 2 ? 'openart.image.upscale2' : 'openart.image.upscale4', reason)}>
              {scale}× AI (free)
            </button>
          );
        })}
        <select
          className="bb-input"
          value={rerenderTarget}
          disabled={locked}
          aria-label="Re-render size"
          onChange={(e) => setRerenderTarget(e.target.value)}
          {...helpProps('openart.image.rerenderSize')}
        >
          {RERENDER_TARGETS.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select
          className="bb-input"
          value={aspectValue}
          disabled={locked}
          aria-label="Re-render aspect ratio"
          onChange={(e) => setRerenderAspect(e.target.value)}
          {...helpProps('openart.image.rerenderAspect')}
        >
          <option value={MATCH_PICTURE}>
            {dims ? `Match picture (${pictureRatioLabel(dims.width, dims.height)})` : 'Match picture'}
          </option>
          {aspectOptions.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <button type="button" className="bb-btn" disabled={locked}
          onClick={onRerender}
          {...helpProps('openart.image.rerender')}>Re-render with OpenArt…</button>
      </div>
      {upscaler && !upscaler.ok && (
        <p className="bb-ai-controls__error" role="alert">
          {upscaler.error || 'The local AI upscaler is not available.'}{' '}
          <button type="button" className="bb-btn bb-btn--ghost" onClick={recheckUpscaler}>
            Check again
          </button>
        </p>
      )}

      <div className="bb-openart-video-tools__row bb-openart-video-tools__foot">
        {dims && (
          <span className="bb-muted">
            {dims.width}×{dims.height}
            {editCount ? ` · ${editCount} edit${editCount === 1 ? '' : 's'}` : ''}
          </span>
        )}
        {pending && <span className="bb-muted">{pending}…</span>}
        <button type="button" className="bb-btn bb-btn--ghost" disabled={locked || !edited}
          onClick={() => run('Restoring original', () => openArtRevertImageEdits(), 'Original image restored')}
          {...helpProps('openart.image.revert', edited ? null : 'Nothing to restore yet.')}>Revert to Original</button>
      </div>
    </div>
  );
}
