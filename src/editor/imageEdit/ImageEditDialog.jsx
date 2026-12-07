import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { projectArtImportImage } from '../projectArt/projectArtStore.js';
import { WindowCloseButton } from '../../ui/WindowCloseButton.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { CropOverlay } from './CropOverlay.jsx';
import { FULL_RECT } from './cropGeometry.js';
import { AdjustSlider, NumberField } from './ImageEditFields.jsx';
import {
  CROP_PRESETS,
  DEFAULT_RECIPE,
  cropPresetAspect,
  cropPixels,
  cropToAspect,
  croppedSize,
  editedDisplayName,
  editedFileName,
  fitInside,
  flipRecipe,
  isIdentityRecipe,
  normalizeRecipe,
  outputMimeFor,
  outputSize,
  outputTooLarge,
  resizeKeepingAspect,
  rotateRecipe,
} from './imageEditRecipe.js';
import {
  canvasToFile,
  loadImage,
  orientImage,
  renderFromOriented,
  shrinkCanvas,
} from './imageEditRender.js';
import { closeImageEdit, useImageEdit } from './imageEditStore.js';

const PREVIEW_EDGE = 1400;

/** Mounted once in the editor shell; renders nothing until Edit Image is opened. */
export function ImageEditDialog() {
  const { source, openedAt } = useImageEdit();
  if (!source) return null;
  // A new open starts from a clean recipe, even on the same picture.
  return <ImageEditSession key={`${source.url}#${openedAt}`} source={source} />;
}

function ImageEditSession({ source }) {
  const { importTexture, notify } = useAssetBrowser();
  const [loaded, setLoaded] = useState({ url: null, img: null, error: null });
  const [recipe, setRecipe] = useState(DEFAULT_RECIPE);
  const [cropMode, setCropMode] = useState(false);
  const [aspectId, setAspectId] = useState('free');
  const [lockSize, setLockSize] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [stage, setStage] = useState({ w: 0, h: 0 });
  const stageRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    let live = true;
    loadImage(source.url).then(
      (img) => { if (live) setLoaded({ url: source.url, img, error: null }); },
      (err) => { if (live) setLoaded({ url: source.url, img: null, error: err.message }); },
    );
    return () => { live = false; };
  }, [source.url]);

  const img = loaded.url === source.url ? loaded.img : null;
  const loadError = loaded.url === source.url ? loaded.error : null;

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      // Escape inside a number field only cancels that edit (the field handles it).
      if (e.target?.tagName === 'INPUT' && e.target.type === 'number') return;
      e.preventDefault();
      e.stopPropagation();
      closeImageEdit();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([entry]) => {
      setStage({ w: Math.floor(entry.contentRect.width), h: Math.floor(entry.contentRect.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [img]);

  const { rotate, flipH, flipV } = recipe;
  // Orientation is the expensive part, so it is redone only when the orientation changes.
  const oriented = useMemo(
    () => (img ? orientImage(img, { rotate, flipH, flipV }) : null),
    [img, rotate, flipH, flipV],
  );
  const previewOriented = useMemo(() => (oriented ? shrinkCanvas(oriented, PREVIEW_EDGE) : null), [oriented]);

  const update = useCallback((patch) => {
    setMessage(null);
    setRecipe((r) => normalizeRecipe({ ...r, ...patch }));
  }, []);

  const base = oriented ? croppedSize(oriented.width, oriented.height, { crop: recipe.crop }) : null;
  const out = oriented ? outputSize(oriented.width, oriented.height, { crop: recipe.crop, resize: recipe.resize }) : null;
  const tooLarge = out ? outputTooLarge(out) : false;
  const identity = isIdentityRecipe(recipe);
  const cropRect = recipe.crop || FULL_RECT;
  const imgAspect = oriented ? oriented.width / oriented.height : 1;

  // What the preview shows: the whole picture while cropping (so the box has something to sit on),
  // otherwise the cropped result. Resize is not drawn, it only changes the saved size.
  const shownCrop = cropMode ? null : recipe.crop;
  const shape = previewOriented
    ? cropPixels(previewOriented.width, previewOriented.height, shownCrop)
    : { w: 0, h: 0 };
  const display = fitInside(stage.w, stage.h, shape.w, shape.h);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !previewOriented) return;
    const result = renderFromOriented(previewOriented, { ...recipe, crop: shownCrop, resize: null });
    canvas.width = result.width;
    canvas.height = result.height;
    canvas.getContext('2d').drawImage(result, 0, 0);
  }, [previewOriented, recipe, shownCrop]);

  const onRotate = (turns) => {
    setMessage(null);
    setCropMode(false);
    setRecipe((r) => rotateRecipe(r, turns));
  };
  const onFlip = (axis) => {
    setMessage(null);
    setCropMode(false);
    setRecipe((r) => flipRecipe(r, axis));
  };

  const pickAspect = (id) => {
    setAspectId(id);
    const aspect = cropPresetAspect(id);
    if (aspect && oriented) {
      setCropMode(true);
      update({ crop: cropToAspect(oriented.width, oriented.height, aspect), resize: null });
    }
  };

  const reset = () => {
    setMessage(null);
    setRecipe(DEFAULT_RECIPE);
    setCropMode(false);
    setAspectId('free');
  };

  const commitWidth = (width) => {
    if (!base) return;
    update({ resize: lockSize ? resizeKeepingAspect(base, { width }) : { width, height: out.height } });
  };
  const commitHeight = (height) => {
    if (!base) return;
    update({ resize: lockSize ? resizeKeepingAspect(base, { height }) : { width: out.width, height } });
  };

  const save = async (destination) => {
    if (!oriented || saving || identity || tooLarge) return;
    setSaving(true);
    setMessage(null);
    try {
      const mime = outputMimeFor(source.mime);
      const file = await canvasToFile(
        renderFromOriented(oriented, recipe),
        mime,
        editedFileName(source.fileName || source.name, mime),
      );
      const title = editedDisplayName(source.name);
      if (destination === 'result') {
        // Replaces the staged OpenArt picture; the paid original stays on disk for Revert.
        await source.apply(file);
        notify?.('Edit applied to the result', { dialog: false });
        closeImageEdit();
        return;
      }
      if (destination === 'texture') {
        await importTexture(file, {
          name: title,
          tags: ['edited'],
          folder: source.origin === 'texture' ? source.folder || undefined : undefined,
          // The dialog reports the save itself; the new texture is not selected so the Content
          // Browser keeps whatever the user was looking at.
          notify: false,
          select: false,
        });
        setMessage({ ok: true, text: `Saved as new texture “${title}”.` });
      } else {
        await projectArtImportImage({
          folder: source.origin === 'projectArt' ? source.folder || '' : '',
          file,
          title,
          tags: ['edited'],
        });
        setMessage({ ok: true, text: `Saved “${title}” to Project Art.` });
      }
      notify?.(`Saved edited image “${title}”`, { dialog: false });
    } catch (err) {
      setMessage({ ok: false, text: err?.message || 'Could not save the edited image.' });
    } finally {
      setSaving(false);
    }
  };

  const ready = Boolean(img && oriented);
  return createPortal(
    <div className="bb-dialog-root" role="presentation">
      <div className="bb-dialog-backdrop" aria-hidden />
      <div
        className="bb-dialog bb-dialog--image-edit"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bb-image-edit-title"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="bb-dialog__header bb-dialog__header--window">
          <div className="bb-asset-preview__header-text">
            <h2 id="bb-image-edit-title" className="bb-dialog__title">Edit Image</h2>
            <p className="bb-muted bb-asset-preview__header-sub">
              {source.name}
              {oriented ? ` · ${img.naturalWidth}×${img.naturalHeight}` : ''}
            </p>
          </div>
          <WindowCloseButton onClick={closeImageEdit} title="Close (Esc)" />
        </div>

        <div className="bb-dialog__body bb-ie">
          <div className="bb-ie__stage" ref={stageRef}>
            {loadError ? <p className="bb-ie__error">{loadError}</p> : null}
            {!ready && !loadError ? <p className="bb-muted">Loading…</p> : null}
            {ready ? (
              <div className="bb-ie__frame" style={{ width: display.width, height: display.height }}>
                <canvas ref={canvasRef} className="bb-ie__canvas" aria-label="Edited image preview" />
                {cropMode ? (
                  <CropOverlay
                    rect={cropRect}
                    aspect={cropPresetAspect(aspectId)}
                    imgAspect={imgAspect}
                    onChange={(rect) => update({ crop: rect, resize: null })}
                  />
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="bb-ie__controls">
            <section className="bb-ie__group">
              <h3>Orientation</h3>
              <div className="bb-ie__row">
                <button type="button" className="bb-ie__btn" disabled={!ready} onClick={() => onRotate(-1)} {...helpProps('imageEdit.rotateLeft')}>Rotate left</button>
                <button type="button" className="bb-ie__btn" disabled={!ready} onClick={() => onRotate(1)} {...helpProps('imageEdit.rotateRight')}>Rotate right</button>
              </div>
              <div className="bb-ie__row">
                <button type="button" className="bb-ie__btn" disabled={!ready} onClick={() => onFlip('h')} {...helpProps('imageEdit.flipHorizontal')}>Flip horizontal</button>
                <button type="button" className="bb-ie__btn" disabled={!ready} onClick={() => onFlip('v')} {...helpProps('imageEdit.flipVertical')}>Flip vertical</button>
              </div>
            </section>

            <section className="bb-ie__group">
              <h3>Crop</h3>
              <div className="bb-ie__row">
                <button
                  type="button"
                  className={`bb-ie__btn${cropMode ? ' is-active' : ''}`}
                  aria-pressed={cropMode}
                  disabled={!ready}
                  onClick={() => setCropMode((v) => !v)}
                  {...helpProps('imageEdit.crop')}
                >
                  {cropMode ? 'Done cropping' : 'Crop'}
                </button>
                <button
                  type="button"
                  className="bb-ie__btn"
                  disabled={!ready || !recipe.crop}
                  onClick={() => { setCropMode(false); update({ crop: null, resize: null }); }}
                  {...helpProps('imageEdit.clearCrop')}
                >
                  Clear crop
                </button>
              </div>
              <label className="bb-ie-field">
                <span>Shape</span>
                <select
                  value={aspectId}
                  disabled={!ready}
                  onChange={(e) => pickAspect(e.target.value)}
                  {...helpProps('imageEdit.cropShape')}
                >
                  {CROP_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                </select>
              </label>
            </section>

            <section className="bb-ie__group">
              <h3>Size</h3>
              <NumberField label="Width" suffix="px" value={out?.width ?? 0} disabled={!ready} onCommit={commitWidth} help="imageEdit.width" />
              <NumberField label="Height" suffix="px" value={out?.height ?? 0} disabled={!ready} onCommit={commitHeight} help="imageEdit.height" />
              <label className="bb-ie__check" {...helpProps('imageEdit.lockAspect')}>
                <input type="checkbox" checked={lockSize} onChange={(e) => setLockSize(e.target.checked)} />
                <span>Keep proportions</span>
              </label>
              {recipe.resize ? (
                <button type="button" className="bb-ie__btn" onClick={() => update({ resize: null })} {...helpProps('imageEdit.resetSize')}>Original size</button>
              ) : null}
              {tooLarge ? <p className="bb-ie__error">Too large: keep each side at 16384px or less.</p> : null}
            </section>

            <section className="bb-ie__group">
              <h3>Adjust</h3>
              <AdjustSlider label="Brightness" value={recipe.brightness} onChange={(v) => update({ brightness: v })} help="imageEdit.brightness" />
              <AdjustSlider label="Contrast" value={recipe.contrast} onChange={(v) => update({ contrast: v })} help="imageEdit.contrast" />
              <AdjustSlider label="Saturation" value={recipe.saturation} onChange={(v) => update({ saturation: v })} help="imageEdit.saturation" />
            </section>
          </div>
        </div>

        <div className="bb-ie__footer">
          <span className={`bb-ie__message${message ? (message.ok ? ' is-ok' : ' is-error') : ''}`} role="status">
            {message ? message.text : (identity ? 'No changes yet.' : (out ? `Result ${out.width}×${out.height}px` : ''))}
          </span>
          <button type="button" className="bb-ie__btn" disabled={identity || saving} onClick={reset} {...helpProps('imageEdit.reset')}>Reset</button>
          {typeof source.apply === 'function' ? (
            <button
              type="button"
              className="bb-ie__btn bb-ie__btn--primary"
              disabled={!ready || identity || saving || tooLarge}
              onClick={() => save('result')}
              {...helpProps('imageEdit.applyResult')}
            >
              {saving ? 'Applying…' : 'Apply to Result'}
            </button>
          ) : null}
          <button
            type="button"
            className="bb-ie__btn"
            disabled={!ready || identity || saving || tooLarge}
            onClick={() => save('texture')}
            {...helpProps('imageEdit.saveTexture')}
          >
            {saving ? 'Saving…' : 'Save as New Texture'}
          </button>
          <button
            type="button"
            className="bb-ie__btn bb-ie__btn--primary"
            disabled={!ready || identity || saving || tooLarge}
            onClick={() => save('projectArt')}
            {...helpProps('imageEdit.saveProjectArt')}
          >
            Save to Project Art
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
