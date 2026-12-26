import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import {
  projectArtImportImage,
  projectArtUpdateItem,
} from '../projectArt/projectArtStore.js';
import { promptFieldsForSave, promptForGenerationHandoff } from './imageEditPrompt.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { Collapsible, CollapsibleGroup, CollapsibleGroupToolbar } from '../../ui/Collapsible.jsx';
import { CropOverlay } from './CropOverlay.jsx';
import { FULL_RECT } from './cropGeometry.js';
import { DEFAULT_GRID, gridCellScreenPx } from './gridSnap.js';
import { AdjustField, NumberField } from './ImageEditFields.jsx';
import { ImageEditPromptSection } from './ImageEditPromptSection.jsx';
import { ImageEditSendSection } from './ImageEditSendSection.jsx';
import { ImageEditUpscaleSection } from './ImageEditUpscaleSection.jsx';
import { GridSnapSection, ViewSection } from './ImageEditViewControls.jsx';
import { RegionSelectLayer } from './RegionSelectLayer.jsx';
import { SpriteSheetOverlay } from './SpriteSheetOverlay.jsx';
import { SpriteSheetSection } from './SpriteSheetSection.jsx';
import { EditorIdentityBar } from '../layout/EditorIdentityBar.jsx';
import { useDraftUndo } from '../useDraftUndo.js';
import { useAssetCloseGuard } from '../useAssetCloseGuard.js';
import {
  IconReload,
  IconRedo,
  IconSave,
  IconSaveAs,
  IconUndo,
} from '../../ui/icons.jsx';
import { pictureRatioLabel } from './imageUpscale.js';
import { useSpriteSheetEditor } from './useSpriteSheetEditor.js';
import { useImageEditView } from './useImageEditView.js';
import { useImageSend } from './useImageSend.js';
import { useImageUpscale } from './useImageUpscale.js';
import { previewEdgeFor, zoomPercent } from './viewTransform.js';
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

/**
 * The Image Editor dock panel. It edits whatever picture the Edit Image store holds; opening the
 * tab with nothing selected loads the Engine Content verify checker (`ensureImageEditSource`).
 * With none (registry missing the sample) it shows a hint.
 */
export function ImageEditPanel() {
  const { source, openedAt } = useImageEdit();
  if (!source) {
    return (
      <div className="bb-dock-panel bb-ie-panel">
        <EditorIdentityBar editorId="imageEditor" />
        <p className="bb-muted bb-ie-panel__empty">
          Nothing to edit yet. Right-click a texture and choose Edit Image, or click a texture in the Asset Viewer.
          Opening this tab normally loads the Engine Content verify checker.
        </p>
      </div>
    );
  }
  // A new open starts from a clean recipe, even on the same picture.
  return <ImageEditSession key={`${source.url}#${openedAt}`} source={source} />;
}

function ImageEditSession({ source }) {
  const { importTexture, updateTextureMeta, notify, registry } = useAssetBrowser();
  const [loaded, setLoaded] = useState({ url: null, img: null, error: null });
  // After an AI upscale the bigger picture (`{ img, url, scale }`) is the one being edited; Reset goes back.
  const [upscaled, setUpscaled] = useState(null);
  const [recipe, setRecipe] = useState(DEFAULT_RECIPE);
  const recipeRef = useRef(recipe);
  const history = useDraftUndo();
  useEffect(() => {
    recipeRef.current = recipe;
  }, [recipe]);
  const panelRef = useRef(null);
  const [cropMode, setCropMode] = useState(false);
  // Select Region: drag on the picture to draw the crop box (always on the whole picture).
  const [regionMode, setRegionMode] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [snapOn, setSnapOn] = useState(false);
  const [gridPx, setGridPx] = useState(DEFAULT_GRID);
  const gridId = `bb-ie-grid-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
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

  const loadedImg = loaded.url === source.url ? loaded.img : null;
  const img = upscaled?.img || loadedImg;
  const loadError = loaded.url === source.url ? loaded.error : null;

  // The upscaled picture lives in a blob URL; free it when it is replaced or the window closes.
  useEffect(() => {
    const url = upscaled?.url;
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [upscaled]);

  // This is a window among other panels, so Escape no longer closes it; it only leaves Select
  // Region, and only while that tool is on (so it never swallows Escape for the rest of the editor).
  useEffect(() => {
    if (!regionMode) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      // Escape inside a number field only cancels that edit (the field handles it).
      if (e.target?.tagName === 'INPUT' && e.target.type === 'number') return;
      e.preventDefault();
      e.stopPropagation();
      setRegionMode(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [regionMode]);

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
  const writeRecipe = useCallback((next) => {
    recipeRef.current = next;
    setRecipe(next);
  }, []);

  const update = useCallback((patch) => {
    setMessage(null);
    history.push(recipeRef.current);
    writeRecipe(normalizeRecipe({ ...recipeRef.current, ...patch }));
  }, [history, writeRecipe]);

  const recipeGesture = {
    onBegin: () => history.beginGesture(recipeRef.current),
    onCommit: () => history.commitGesture(recipeRef.current),
  };

  const undoRecipe = useCallback(() => {
    const prev = history.undo(recipeRef.current);
    if (prev) writeRecipe(normalizeRecipe(prev));
  }, [history, writeRecipe]);

  const redoRecipe = useCallback(() => {
    const next = history.redo(recipeRef.current);
    if (next) writeRecipe(normalizeRecipe(next));
  }, [history, writeRecipe]);

  const base = oriented ? croppedSize(oriented.width, oriented.height, { crop: recipe.crop }) : null;
  const out = oriented ? outputSize(oriented.width, oriented.height, { crop: recipe.crop, resize: recipe.resize }) : null;
  const tooLarge = out ? outputTooLarge(out) : false;
  // An upscaled picture counts as a change even though the recipe is back to its defaults.
  const unchanged = isIdentityRecipe(recipe) && !upscaled;
  const sheetEd = useSpriteSheetEditor({ source, img: loadedImg, registry, updateTextureMeta, notify });
  useAssetCloseGuard('imageEditor', {
    label: 'Image',
    dirty: !unchanged || Boolean(sheetEd.dirty),
    canSave: false,
  });
  const cropRect = recipe.crop || FULL_RECT;
  const imgAspect = oriented ? oriented.width / oriented.height : 1;

  // What the preview shows: the whole picture while cropping (so the box has something to sit on),
  // otherwise the cropped result. Resize is not drawn, it only changes the saved size.
  const shownCrop = cropMode ? null : recipe.crop;
  const shape = oriented
    ? cropPixels(oriented.width, oriented.height, shownCrop)
    : { w: 0, h: 0 };
  const display = fitInside(stage.w, stage.h, shape.w, shape.h);
  const ready = Boolean(img && oriented);
  const upscale = useImageUpscale({
    oriented,
    recipe,
    out,
    ready,
    source,
    // The bigger picture becomes the picture being edited, so the recipe starts again on it.
    onUpscaled: (next) => {
      setUpscaled(next);
      writeRecipe(DEFAULT_RECIPE);
      history.clear();
      setCropMode(false);
      setRegionMode(false);
      setAspectId('free');
    },
    // The paid upscale only sets up OpenArt; this window has done its job.
    onSentToOpenArt: (text) => {
      closeImageEdit();
      notify?.(text);
    },
    setMessage,
  });
  const [workingPrompt, setWorkingPrompt] = useState(() => promptForGenerationHandoff(source, ''));
  const getPictureFile = useCallback(async () => {
    if (!oriented) return null;
    return canvasToFile(
      renderFromOriented(oriented, recipe),
      'image/png',
      editedFileName(source.fileName || source.name, 'image/png'),
    );
  }, [oriented, recipe, source.fileName, source.name]);
  // Send to OpenArt / Meshy only stage the picture elsewhere; this window has done its job.
  const send = useImageSend({
    oriented,
    recipe,
    source,
    promptText: workingPrompt,
    onSent: (text) => {
      closeImageEdit();
      notify?.(text);
    },
    setMessage,
  });
  const [reverseBusy, setReverseBusy] = useState(false);
  const busy = saving || Boolean(upscale.pending) || Boolean(send.pending) || reverseBusy;
  const imageView = useImageEditView(stageRef, { frame: display, stage, ready });
  const { zoom } = imageView.view;

  // The preview is drawn from a shrunk copy; zooming in swaps in a larger one so it stays sharp.
  const previewEdge = oriented && shape.w > 0
    ? previewEdgeFor(
      Math.max(oriented.width, oriented.height)
        * ((display.width * zoom * (window.devicePixelRatio || 1)) / shape.w),
    )
    : 1400;
  const previewOriented = useMemo(
    () => (oriented ? shrinkCanvas(oriented, previewEdge) : null),
    [oriented, previewEdge],
  );

  // Grid and snapping work in picture pixels of the whole oriented picture (the crop box's own space).
  const snap = snapOn && oriented ? { grid: gridPx, W: oriented.width, H: oriented.height } : null;
  // Coordinate readouts on the crop and drag boxes are in these picture pixels.
  const pictureSize = useMemo(
    () => ({ width: oriented?.width ?? 1, height: oriented?.height ?? 1 }),
    [oriented],
  );
  const cellPx = gridCellScreenPx(gridPx, shape.w, display.width * zoom);
  const gridHidden = cellPx < 4;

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
    setRegionMode(false);
    history.push(recipeRef.current);
    writeRecipe(rotateRecipe(recipeRef.current, turns));
  };
  const onFlip = (axis) => {
    setMessage(null);
    setCropMode(false);
    setRegionMode(false);
    history.push(recipeRef.current);
    writeRecipe(flipRecipe(recipeRef.current, axis));
  };

  // Select Region works on the whole picture, so it turns the crop box view on.
  const toggleRegion = () => {
    const next = !regionMode;
    setRegionMode(next);
    if (next) setCropMode(true);
  };
  const onRegionSelected = (rect) => {
    update({ crop: rect, resize: null });
    setRegionMode(false);
    setCropMode(true);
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
    setUpscaled(null);
    writeRecipe(DEFAULT_RECIPE);
    history.clear();
    setCropMode(false);
    setRegionMode(false);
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
    // An unedited picture can still be saved as a new copy; only Apply to Result needs a change.
    if (!oriented || busy || (unchanged && destination === 'result') || tooLarge) return;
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
      const prompts = promptFieldsForSave(source);
      if (destination === 'texture') {
        const asset = await importTexture(file, {
          name: title,
          tags: ['edited'],
          // Default Engine sample clears folder so Save lands in Project Content, not Engine Content.
          folder: source.origin === 'texture' && !source.isDefaultSample
            ? source.folder || undefined
            : undefined,
          // The dialog reports the save itself; the new texture is not selected so the Content
          // Browser keeps whatever the user was looking at.
          notify: false,
          select: false,
        });
        if (asset?.id && (prompts.originalGenerationPrompt || prompts.generationPrompt)) {
          await updateTextureMeta(asset.id, prompts).catch(() => {});
        }
        setMessage({ ok: true, text: `Saved as new texture “${title}”.` });
      } else {
        const result = await projectArtImportImage({
          folder: source.origin === 'projectArt' ? source.folder || '' : '',
          file,
          title,
          tags: ['edited'],
        });
        if (result?.itemId && (prompts.originalGenerationPrompt || prompts.generationPrompt)) {
          await projectArtUpdateItem(result.itemId, {
            ...prompts,
            provenance: {
              source: 'image-edit',
              editedFromItemId: source.itemId || null,
              editedFromAssetId: source.assetId || null,
              finalPrompt: prompts.originalGenerationPrompt || prompts.generationPrompt,
              savedAt: new Date().toISOString(),
            },
          }).catch(() => {});
        }
        setMessage({ ok: true, text: `Saved “${title}” to Project Art.` });
      }
      notify?.(`Saved edited image “${title}”`, { dialog: false });
    } catch (err) {
      setMessage({ ok: false, text: err?.message || 'Could not save the edited image.' });
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (!(e.target instanceof Node) || !panelRef.current?.contains(e.target)) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target.isContentEditable) return;
      const key = e.key.toLowerCase();
      if (key === 'z') {
        if (e.shiftKey) {
          if (!history.canRedo) return;
          e.preventDefault();
          redoRecipe();
        } else {
          if (!history.canUndo) return;
          e.preventDefault();
          undoRecipe();
        }
      } else if (key === 'y') {
        if (!history.canRedo) return;
        e.preventDefault();
        redoRecipe();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [history.canRedo, history.canUndo, redoRecipe, undoRecipe]);

  return (
    <div ref={panelRef} className="bb-dock-panel bb-ie-panel">
      <div className="bb-ie-panel__head">
        <span className="bb-ie-panel__name">{source.name}</span>
        <span className="bb-muted">{oriented ? `${img.naturalWidth}×${img.naturalHeight}` : ''}</span>
      </div>
      <div className="bb-ie">
        <div className="bb-ie__stage" ref={stageRef} onPointerDown={imageView.onStagePointerDown}>
          {loadError ? <p className="bb-ie__error">{loadError}</p> : null}
          {!ready && !loadError ? <p className="bb-muted">Loading…</p> : null}
          {ready ? (
            <div
              className="bb-ie__frame"
              style={{
                width: display.width,
                height: display.height,
                transform: `translate(${imageView.view.x}px, ${imageView.view.y}px) scale(${zoom})`,
                // Lets the crop box keep its border and handles the same size on screen at any zoom.
                '--bb-ie-zoom': zoom,
              }}
            >
              <canvas ref={canvasRef} className="bb-ie__canvas" aria-label="Edited image preview" />
              {showGrid && !gridHidden ? (
                <svg
                  className="bb-ie__grid"
                  viewBox={`0 0 ${shape.w} ${shape.h}`}
                  preserveAspectRatio="none"
                  aria-hidden
                >
                  <defs>
                    <pattern id={gridId} width={gridPx} height={gridPx} patternUnits="userSpaceOnUse">
                      <path d={`M ${gridPx} 0 L 0 0 L 0 ${gridPx}`} className="bb-ie__grid-line" />
                    </pattern>
                  </defs>
                  <rect width="100%" height="100%" fill={`url(#${gridId})`} />
                </svg>
              ) : null}
              {sheetEd.available && sheetEd.showGrid && unchanged && !cropMode ? (
                <SpriteSheetOverlay
                  width={shape.w}
                  height={shape.h}
                  draft={sheetEd.draft}
                  cells={sheetEd.cells}
                  cellScreenPx={(display.width * zoom) / sheetEd.draft.columns}
                />
              ) : null}
              {regionMode ? (
                <RegionSelectLayer
                  aspect={cropPresetAspect(aspectId)}
                  imgAspect={imgAspect}
                  snap={snap}
                  size={pictureSize}
                  onSelect={onRegionSelected}
                />
              ) : null}
              {cropMode && !regionMode ? (
                <CropOverlay
                  rect={cropRect}
                  aspect={cropPresetAspect(aspectId)}
                  imgAspect={imgAspect}
                  snap={snap}
                  size={pictureSize}
                  onGestureStart={recipeGesture.onBegin}
                  onGestureEnd={recipeGesture.onCommit}
                  onChange={(rect) => update({ crop: rect, resize: null })}
                />
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="bb-ie__controls">
          <EditorIdentityBar editorId="imageEditor" />
          <CollapsibleGroup showControls={false} storagePrefixes={['imageEditor.']}>
            <div className="bb-ie__toolbar">
              <div className="bb-editor-actions" role="toolbar" aria-label="Image Works actions">
                <div className="bb-editor-actions__group" role="group" aria-label="Image draft">
                  <button
                    type="button"
                    className="bb-btn bb-btn--icon bb-btn--material-lg"
                    title={saving ? 'Saving…' : 'Save as New Texture'}
                    aria-label="Save as New Texture"
                    disabled={!ready || busy || tooLarge}
                    onClick={() => save('texture')}
                    {...helpProps('imageEdit.saveTexture')}
                  >
                    <IconSave width={20} height={20} />
                  </button>
                  <button
                    type="button"
                    className="bb-btn bb-btn--icon bb-btn--primary bb-btn--material-lg"
                    title="Save to Project Art"
                    aria-label="Save to Project Art"
                    disabled={!ready || busy || tooLarge}
                    onClick={() => save('projectArt')}
                    {...helpProps('imageEdit.saveProjectArt')}
                  >
                    <IconSaveAs width={20} height={20} />
                  </button>
                  {typeof source.apply === 'function' ? (
                    <button
                      type="button"
                      className="bb-btn bb-btn--icon bb-btn--material-lg"
                      title={saving ? 'Applying…' : 'Apply to Result'}
                      aria-label="Apply to Result"
                      disabled={!ready || unchanged || busy || tooLarge}
                      onClick={() => save('result')}
                      {...helpProps('imageEdit.applyResult')}
                    >
                      <IconSave width={20} height={20} />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="bb-btn bb-btn--icon bb-btn--material-lg"
                    title="Undo"
                    aria-label="Undo"
                    disabled={!history.canUndo || busy}
                    onClick={undoRecipe}
                  >
                    <IconUndo width={20} height={20} />
                  </button>
                  <button
                    type="button"
                    className="bb-btn bb-btn--icon bb-btn--material-lg"
                    title="Redo"
                    aria-label="Redo"
                    disabled={!history.canRedo || busy}
                    onClick={redoRecipe}
                  >
                    <IconRedo width={20} height={20} />
                  </button>
                  <button
                    type="button"
                    className="bb-btn bb-btn--icon"
                    title="Reset"
                    aria-label="Reset"
                    disabled={unchanged || busy}
                    onClick={reset}
                    {...helpProps('imageEdit.reset')}
                  >
                    <IconReload />
                  </button>
                </div>
              </div>
              <CollapsibleGroupToolbar
                mode="collapse"
                className="bb-collapse-group__actions bb-ie__collapse-actions"
                collapseHelpProps={helpProps('details.collapseAll')}
              />
            </div>
            <ViewSection
              ready={ready}
              zoom={zoom}
              percent={zoomPercent(shape.w, display.width, zoom)}
              onZoom={imageView.setZoom}
              onFit={imageView.fit}
              onActual={() => imageView.actualSize(shape.w)}
            />

            <Collapsible title="Orientation" storageKey="imageEditor.orientation">
              <div className="bb-ie__group">
                <div className="bb-ie__row">
                  <button type="button" className="bb-ie__btn" disabled={!ready} onClick={() => onRotate(-1)} {...helpProps('imageEdit.rotateLeft')}>Rotate left</button>
                  <button type="button" className="bb-ie__btn" disabled={!ready} onClick={() => onRotate(1)} {...helpProps('imageEdit.rotateRight')}>Rotate right</button>
                </div>
                <div className="bb-ie__row">
                  <button type="button" className="bb-ie__btn" disabled={!ready} onClick={() => onFlip('h')} {...helpProps('imageEdit.flipHorizontal')}>Flip horizontal</button>
                  <button type="button" className="bb-ie__btn" disabled={!ready} onClick={() => onFlip('v')} {...helpProps('imageEdit.flipVertical')}>Flip vertical</button>
                </div>
              </div>
            </Collapsible>

            <Collapsible title="Crop" storageKey="imageEditor.crop">
              <div className="bb-ie__group">
                <div className="bb-ie__row">
                  <button
                    type="button"
                    className={`bb-ie__btn${cropMode ? ' is-active' : ''}`}
                    aria-pressed={cropMode}
                    disabled={!ready}
                    onClick={() => { setRegionMode(false); setCropMode((v) => !v); }}
                    {...helpProps('imageEdit.crop')}
                  >
                    {cropMode ? 'Done cropping' : 'Crop'}
                  </button>
                  <button
                    type="button"
                    className="bb-ie__btn"
                    disabled={!ready || !recipe.crop}
                    onClick={() => { setCropMode(false); setRegionMode(false); update({ crop: null, resize: null }); }}
                    {...helpProps('imageEdit.clearCrop')}
                  >
                    Clear crop
                  </button>
                </div>
                <div className="bb-ie__row">
                  <button
                    type="button"
                    className={`bb-ie__btn${regionMode ? ' is-active' : ''}`}
                    aria-pressed={regionMode}
                    disabled={!ready}
                    onClick={toggleRegion}
                    {...helpProps('imageEdit.selectRegion')}
                  >
                    {regionMode ? 'Drawing… (drag on image)' : 'Select Region'}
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
              </div>
            </Collapsible>

            <GridSnapSection
              ready={ready}
              showGrid={showGrid}
              onShowGrid={setShowGrid}
              gridPx={gridPx}
              onGridPx={setGridPx}
              snapOn={snapOn}
              onSnap={setSnapOn}
              gridHidden={gridHidden}
            />

            <SpriteSheetSection sheetEd={sheetEd} img={loadedImg} ready={ready} locked={!unchanged} />
            <Collapsible title="Size" storageKey="imageEditor.size">
              <div className="bb-ie__group">
                <NumberField label="Width" suffix="px" value={out?.width ?? 0} disabled={!ready} onChange={commitWidth} onGestureStart={recipeGesture.onBegin} onCommit={recipeGesture.onCommit} help="imageEdit.width" />
                <NumberField label="Height" suffix="px" value={out?.height ?? 0} disabled={!ready} onChange={commitHeight} onGestureStart={recipeGesture.onBegin} onCommit={recipeGesture.onCommit} help="imageEdit.height" />
                <label className="bb-ie__check" {...helpProps('imageEdit.lockAspect')}>
                  <input type="checkbox" checked={lockSize} onChange={(e) => setLockSize(e.target.checked)} />
                  <span>Keep proportions</span>
                </label>
                {recipe.resize ? (
                  <button type="button" className="bb-ie__btn" onClick={() => update({ resize: null })} {...helpProps('imageEdit.resetSize')}>Original size</button>
                ) : null}
                {tooLarge ? <p className="bb-ie__error">Too large: keep each side at 16384px or less.</p> : null}
              </div>
            </Collapsible>

            <Collapsible title="Adjust" storageKey="imageEditor.adjust">
              <div className="bb-ie__group">
                <AdjustField label="Brightness" value={recipe.brightness} onChange={(v) => update({ brightness: v })} onBegin={recipeGesture.onBegin} onCommit={recipeGesture.onCommit} help="imageEdit.brightness" />
                <AdjustField label="Contrast" value={recipe.contrast} onChange={(v) => update({ contrast: v })} onBegin={recipeGesture.onBegin} onCommit={recipeGesture.onCommit} help="imageEdit.contrast" />
                <AdjustField label="Saturation" value={recipe.saturation} onChange={(v) => update({ saturation: v })} onBegin={recipeGesture.onBegin} onCommit={recipeGesture.onCommit} help="imageEdit.saturation" />
              </div>
            </Collapsible>

            <ImageEditUpscaleSection
              ready={ready}
              busy={busy}
              ratioLabel={out ? pictureRatioLabel(out.width, out.height) : ''}
              upscale={upscale}
            />

            <ImageEditPromptSection
              source={source}
              ready={ready}
              busy={busy}
              onBusy={setReverseBusy}
              onMessage={setMessage}
              getPictureFile={getPictureFile}
              onWorkingPrompt={setWorkingPrompt}
            />

            <ImageEditSendSection ready={ready} busy={busy} send={send} />
          </CollapsibleGroup>
        </div>
      </div>

      <div className="bb-ie__footer">
        <span className={`bb-ie__message${message ? (message.ok ? ' is-ok' : ' is-error') : ''}`} role="status">
          {message ? message.text : (unchanged ? 'No changes yet.' : (out ? `Result ${out.width}×${out.height}px` : ''))}
        </span>
      </div>
    </div>
  );
}
