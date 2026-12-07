import { useCallback, useEffect, useState } from 'react';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import {
  ADJUST_MAX,
  ADJUST_MIN,
  CROP_PRESETS,
  resizeKeepingAspect,
} from '../imageEdit/imageEditRecipe.js';
import { editImage, imageSourceFromOpenArt } from '../imageEdit/imageEditLaunch.js';
import {
  openArtApplyImageEdit,
  openArtRevertImageEdits,
} from './openArtImageEdit.js';

const SHAPES = CROP_PRESETS.filter((p) => p.aspect);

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
 * Image edit tools for an OpenArt image result: rotate, flip, crop, resize, adjust.
 * Shown automatically in the same place as the video tools. The edits are free and local (drawn
 * in this browser). Upscaling (free AI and the paid OpenArt option) is in Edit…, the Edit Image
 * window. Edits replace the staged picture, Revert restores the original, and Import Texture /
 * Create Material / Save to Project Art / Send to Meshy use whatever is currently staged.
 * Mount with a key of the staging id and edit version so the fields reset after each edit.
 */
export function OpenArtImageTools({ staging, previewUrl, busy }) {
  const { notify, setStatus } = useAssetBrowser();
  const [pending, setPending] = useState(null);
  const [shape, setShape] = useState('1:1');
  const [lock, setLock] = useState(true);
  const [draft, setDraft] = useState({ width: null, height: null });
  const [adjust, setAdjust] = useState({ brightness: '0', contrast: '0', saturation: '0' });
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
      <ScrubNumberInput
        min={ADJUST_MIN}
        max={ADJUST_MAX}
        step={5}
        value={Number(adjust[key]) || 0}
        disabled={locked}
        aria-label={label}
        onChange={(n) => setAdjust((a) => ({ ...a, [key]: n }))}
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
          <ScrubNumberInput min={1} max={16384} step={1} value={Number(widthText) || 0}
            disabled={locked} aria-label="Width in pixels" onChange={(n) => onWidth(Math.round(n))} />
          <span className="bb-muted">×</span>
        </label>
        <label className="bb-openart-video-tools__num" {...helpProps('openart.image.height')}>
          <ScrubNumberInput min={1} max={16384} step={1} value={Number(heightText) || 0}
            disabled={locked} aria-label="Height in pixels" onChange={(n) => onHeight(Math.round(n))} />
          <span className="bb-muted">px</span>
        </label>
        <label className="bb-openart-video-tools__num" {...helpProps('openart.image.lockAspect')}>
          <input type="checkbox" checked={lock} disabled={locked} onChange={(e) => setLock(e.target.checked)} />
          <span className="bb-muted">Keep proportions</span>
        </label>
        <button type="button" className="bb-btn" disabled={locked || !sizeChanged}
          onClick={() => edit('Resizing image', 'resize', { width: Number(widthText), height: Number(heightText) }, 'Image resized')}
          {...helpProps('openart.image.applySize', sizeChanged ? null : 'Change the width or height first.')}>Apply Size</button>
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
