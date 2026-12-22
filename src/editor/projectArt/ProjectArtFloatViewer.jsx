import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useEditor } from '../EditorContext.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import {
  clearSelectedRegion,
  getAiAssetsUiState,
  setSelectedRegion,
} from '../aiAssets/aiAssetsUiStore.js';
import { sendRegionToGeneration } from './generationHandoff.js';
import { getPromptTemplate } from './promptTemplates.js';
import { projectArtFullImageUrl } from './projectArtStore.js';
import {
  closeProjectArtFloat,
  getProjectArtFloatState,
  subscribeProjectArtFloat,
  updateProjectArtFloatGeometry,
} from './projectArtFloatStore.js';
import {
  clearFaceTextureIntent,
  generateFaceTextureFromRegion,
  getFaceTextureIntent,
  subscribeFaceTextureIntent,
} from './faceTextureIntent.js';
import { WindowChromeButtons } from '../../ui/WindowChromeButtons.jsx';
import { useFloatingWindowChrome } from '../../ui/useFloatingWindowChrome.js';

const ZOOM_MIN = 0.25;
const ZOOM_MAX = 4;
const ZOOM_STEP = 0.1;

function clampZoom(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return 1;
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(v * 100) / 100));
}

function clamp01(n) {
  return Math.min(1, Math.max(0, Number(n) || 0));
}

function readUiScale(el) {
  const app = el?.closest?.('.bb-app');
  const scaleRaw = app
    ? Number(getComputedStyle(app).getPropertyValue('--bb-ui-scale'))
    : 1;
  return Number.isFinite(scaleRaw) && scaleRaw > 0 ? scaleRaw : 1;
}

/**
 * Project Art image preview — asset-preview chrome, resizable, with zoom +
 * Select Region / Send Region (same handoff as the library detail pane).
 */
export function ProjectArtFloatViewer() {
  const { mode } = useEditor();
  const { notify, setStatus } = useAssetBrowser();
  const [state, setState] = useState(() => getProjectArtFloatState());
  const [zoom, setZoom] = useState(1);
  const [natural, setNatural] = useState({ w: 0, h: 0 });
  const [regionMode, setRegionMode] = useState(false);
  const [region, setRegion] = useState(null);
  const [dragRegion, setDragRegion] = useState(null);
  const [imageLayout, setImageLayout] = useState(null);
  const [sending, setSending] = useState(false);
  const [faceIntent, setFaceIntent] = useState(() => getFaceTextureIntent());
  const [pos, setPos] = useState(() => {
    const s = getProjectArtFloatState();
    return { x: s.x, y: s.y ?? 72 };
  });

  const imgRef = useRef(null);
  const panelRef = useRef(null);
  const dragStartRef = useRef(null);
  const panelDragRef = useRef(null);
  const resizeRef = useRef(null);
  const getHostEl = useCallback(
    () => panelRef.current?.closest?.('.bb-app') || document.querySelector('.bb-app'),
    [],
  );
  const chrome = useFloatingWindowChrome({
    getHostEl,
    trayId: 'project-art-preview',
    trayTitle: state.item?.title || 'Project Art',
    trayKind: 'projectArt',
    onTrayClose: () => closeProjectArtFloat(),
  });

  useEffect(() => {
    const onChanged = (next) => {
      setState(next);
      setPos({ x: next.x, y: next.y ?? 72 });
    };
    return subscribeProjectArtFloat(onChanged);
  }, []);

  useEffect(() => subscribeFaceTextureIntent(setFaceIntent), []);

  useEffect(() => {
    setZoom(1);
    setNatural({ w: 0, h: 0 });
    setRegionMode(Boolean(state.armRegion));
    setDragRegion(null);
    dragStartRef.current = null;
    const stored = getAiAssetsUiState().selectedRegion;
    if (stored && state.item?.id && stored.itemId === state.item.id) {
      setRegion(stored);
    } else {
      setRegion(null);
    }
  }, [state.item?.id, state.armRegion]);

  useEffect(() => {
    if (!state.visible) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
      e.preventDefault();
      e.stopPropagation();
      if (regionMode) {
        setRegionMode(false);
        return;
      }
      closeProjectArtFloat();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [state.visible, regionMode]);

  const bumpLayout = useCallback(() => {
    const img = imgRef.current;
    if (!img?.naturalWidth || !img.clientWidth || !img.clientHeight) {
      setImageLayout(null);
      return;
    }
    const scale = Math.min(
      img.clientWidth / img.naturalWidth,
      img.clientHeight / img.naturalHeight,
    );
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    setImageLayout({
      w,
      h,
      offX: img.offsetLeft + (img.clientWidth - w) / 2,
      offY: img.offsetTop + (img.clientHeight - h) / 2,
    });
  }, []);

  useEffect(() => {
    const img = imgRef.current;
    if (!state.visible || !img || typeof ResizeObserver === 'undefined') return undefined;
    bumpLayout();
    const observer = new ResizeObserver(bumpLayout);
    observer.observe(img);
    return () => observer.disconnect();
  }, [state.visible, state.item?.id, state.w, state.h, zoom, bumpLayout]);

  const onWheel = useCallback((e) => {
    if (regionMode) return;
    e.preventDefault();
    const delta = e.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP;
    setZoom((z) => clampZoom(z + delta));
  }, [regionMode]);

  const pointToNormalized = useCallback((event) => {
    const img = imgRef.current;
    if (!img || !img.naturalWidth || !img.naturalHeight) return null;
    const rect = img.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const scale = Math.min(rect.width / img.naturalWidth, rect.height / img.naturalHeight);
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    const left = rect.left + (rect.width - w) / 2;
    const top = rect.top + (rect.height - h) / 2;
    return {
      x: clamp01((event.clientX - left) / w),
      y: clamp01((event.clientY - top) / h),
    };
  }, []);

  const rectFromPoints = (a, b) => ({
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  });

  const onStagePointerDown = useCallback((event) => {
    if (!regionMode || event.button !== 0) return;
    const point = pointToNormalized(event);
    if (!point) return;
    event.preventDefault();
    event.stopPropagation();
    dragStartRef.current = point;
    setDragRegion({ ...point, width: 0, height: 0 });
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }, [regionMode, pointToNormalized]);

  const onStagePointerMove = useCallback((event) => {
    const start = dragStartRef.current;
    if (!start) return;
    const point = pointToNormalized(event);
    if (point) setDragRegion(rectFromPoints(start, point));
  }, [pointToNormalized]);

  const onStagePointerUp = useCallback((event) => {
    const start = dragStartRef.current;
    if (!start) return;
    dragStartRef.current = null;
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    } catch {
      /* ignore */
    }
    const point = pointToNormalized(event);
    setDragRegion(null);
    const item = getProjectArtFloatState().item;
    if (!point || !item) return;
    const rect = rectFromPoints(start, point);
    if (rect.width < 0.01 || rect.height < 0.01) return;
    const img = imgRef.current;
    const committed = {
      itemId: item.id,
      relativePath: item.relativePath,
      title: item.title,
      ...rect,
      naturalWidth: img?.naturalWidth || 0,
      naturalHeight: img?.naturalHeight || 0,
    };
    setRegion(committed);
    setSelectedRegion(committed);
    setRegionMode(false);
  }, [pointToNormalized]);

  const onClearRegion = useCallback(() => {
    setRegion(null);
    setDragRegion(null);
    dragStartRef.current = null;
    clearSelectedRegion();
  }, []);

  const onSendRegion = useCallback(async () => {
    const item = getProjectArtFloatState().item;
    if (!item || !region || sending) return;
    setSending(true);
    try {
      const selectedTemplateId = getAiAssetsUiState().selectedPromptTemplateId;
      const templateId = [selectedTemplateId, 'wall_texture']
        .find((id) => id && getPromptTemplate(id));
      const res = await sendRegionToGeneration({
        item,
        region,
        templateId,
        folderPath: '',
      });
      const message = res?.message || 'Region sent to Asset Generation';
      setStatus?.(message);
      notify?.(message);
    } catch (err) {
      notify?.(err?.message || String(err));
    } finally {
      setSending(false);
    }
  }, [region, sending, notify, setStatus]);

  const onGenerateFaceTexture = useCallback(async () => {
    const item = getProjectArtFloatState().item;
    if (!item || !region || sending || !faceIntent) return;
    setSending(true);
    try {
      const res = await generateFaceTextureFromRegion({ item, region });
      const message = res?.message || 'Face texture region staged';
      setStatus?.(message);
      notify?.(message);
    } catch (err) {
      notify?.(err?.message || String(err));
    } finally {
      setSending(false);
    }
  }, [region, sending, faceIntent, notify, setStatus]);

  const onDragHandleDown = (e) => {
    if (e.button !== 0) return;
    if (!chrome.allowMove) return;
    e.preventDefault();
    const scale = readUiScale(e.currentTarget);
    panelDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x == null
        ? Math.max(8, window.innerWidth - state.w * scale - 24)
        : pos.x,
      origY: pos.y ?? 72,
      scale,
    };
    const onMove = (ev) => {
      const d = panelDragRef.current;
      if (!d) return;
      const dx = (ev.clientX - d.startX) / d.scale;
      const dy = (ev.clientY - d.startY) / d.scale;
      setPos({
        x: Math.round(d.origX + dx),
        y: Math.max(0, Math.round(d.origY + dy)),
      });
    };
    const onUp = () => {
      panelDragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setPos((current) => {
        updateProjectArtFloatGeometry({ x: current.x, y: current.y });
        return current;
      });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const onResizeCornerDown = (e) => {
    if (e.button !== 0) return;
    if (!chrome.allowResize) return;
    e.preventDefault();
    e.stopPropagation();
    const scale = readUiScale(e.currentTarget);
    resizeRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origW: state.w,
      origH: state.h,
      scale,
    };
    const onMove = (ev) => {
      const r = resizeRef.current;
      if (!r) return;
      const dw = (ev.clientX - r.startX) / r.scale;
      const dh = (ev.clientY - r.startY) / r.scale;
      updateProjectArtFloatGeometry({
        w: r.origW + dw,
        h: r.origH + dh,
      });
    };
    const onUp = () => {
      resizeRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  if (typeof document === 'undefined') return null;
  if (mode === 'play' || !state.visible || !state.item) return null;

  const item = state.item;
  const url = (item?.imageUrl && String(item.imageUrl).trim())
    || projectArtFullImageUrl(item);
  const title = item.title || 'Project Art';
  const pathLabel = item.relativePath
    || (item.source === 'gdrive' ? 'Google Drive' : '');
  const aspect = natural.w > 0 && natural.h > 0 ? natural.w / natural.h : 1;

  const overlayStyle = (r) => {
    if (!r || !imageLayout) return null;
    return {
      left: imageLayout.offX + r.x * imageLayout.w,
      top: imageLayout.offY + r.y * imageLayout.h,
      width: r.width * imageLayout.w,
      height: r.height * imageLayout.h,
    };
  };

  const style = chrome.applyFrameStyle({
    ...(pos.x == null
      ? { top: `${pos.y}px`, right: '24px' }
      : { top: `${pos.y}px`, left: `${pos.x}px` }),
    width: `${state.w}px`,
    height: `${state.h}px`,
  });

  return createPortal(
    <div className="bb-project-art-float-layer" aria-label="Project Art preview">
      <aside
        ref={panelRef}
        className={`bb-dialog bb-dialog--asset-preview bb-dialog--asset-preview-texture bb-project-art-preview${chrome.frameClassName ? ` ${chrome.frameClassName}` : ''}`}
        style={style}
        role="dialog"
        aria-modal="false"
        aria-labelledby="bb-project-art-preview-title"
        onPointerDown={(e) => e.stopPropagation()}
        {...helpProps('projectArt.floatViewer')}
      >
        <header
          className="bb-dialog__header bb-dialog__header--window bb-project-art-preview__bar"
          onPointerDown={onDragHandleDown}
        >
          <div className="bb-asset-preview__header-text">
            <h2 id="bb-project-art-preview-title" className="bb-dialog__title">
              {title}
            </h2>
            <p className="bb-muted bb-asset-preview__header-sub">
              Project Art
              {pathLabel ? ` · ${pathLabel}` : ''}
            </p>
          </div>
          <WindowChromeButtons
            closeTitle="Close Project Art preview"
            {...chrome.chromeProps}
            onClose={() => closeProjectArtFloat()}
            {...helpProps('projectArt.floatViewer.close')}
          />
        </header>

        <div className="bb-dialog__body bb-asset-preview-dialog bb-project-art-preview__body">
          {faceIntent ? (
            <div
              className="bb-project-art-preview__face-banner"
              role="status"
              {...helpProps('projectArt.floatViewer.faceTexture')}
            >
              <span>
                Generating for face
                {' '}
                <code>{faceIntent.surfaceId}</code>
              </span>
              <button
                type="button"
                className="bb-btn bb-btn--ghost"
                disabled={sending}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  clearFaceTextureIntent();
                  setStatus?.('Face texture cancelled');
                }}
              >
                Cancel
              </button>
            </div>
          ) : null}
          <div
            className={`bb-asset-preview__stage bb-asset-preview__stage--texture bb-project-art-preview__stage${
              regionMode ? ' bb-project-art-detail__region-mode' : ''
            }`}
            style={{ '--tex-aspect': String(aspect) }}
            onWheel={onWheel}
            onPointerDown={onStagePointerDown}
            onPointerMove={onStagePointerMove}
            onPointerUp={onStagePointerUp}
            onPointerCancel={onStagePointerUp}
            {...helpProps('projectArt.floatViewer.stage')}
          >
            <div className="bb-asset-preview__surface bb-asset-preview__surface--image bb-project-art-preview__surface">
              {url ? (
                <>
                  <div className="bb-project-art-preview__zoom-host">
                    <img
                      ref={imgRef}
                      src={url}
                      alt={title}
                      className="bb-project-art-preview__img"
                      style={{ transform: `scale(${zoom})` }}
                      draggable={false}
                      onLoad={(e) => {
                        const img = e.currentTarget;
                        setNatural({
                          w: img.naturalWidth || 0,
                          h: img.naturalHeight || 0,
                        });
                        bumpLayout();
                      }}
                    />
                  </div>
                  {[['drag', dragRegion], ['region', dragRegion ? null : region]].map(([key, r]) => {
                    const box = r ? overlayStyle(r) : null;
                    if (!box) return null;
                    return (
                      <div
                        key={key}
                        className="bb-project-art-detail__region"
                        style={box}
                        aria-label="Selected region"
                      >
                        <span className="bb-project-art-detail__region-handle is-nw" />
                        <span className="bb-project-art-detail__region-handle is-ne" />
                        <span className="bb-project-art-detail__region-handle is-sw" />
                        <span className="bb-project-art-detail__region-handle is-se" />
                      </div>
                    );
                  })}
                  <div className="bb-project-art-detail__hero-tools">
                    <button
                      type="button"
                      className={`bb-btn bb-btn--ghost${regionMode ? ' is-active' : ''}`}
                      aria-pressed={regionMode}
                      title="Drag on the image to select a region"
                      disabled={sending}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => setRegionMode((on) => !on)}
                      {...helpProps('projectArt.region.select')}
                    >
                      {regionMode ? 'Drawing… (drag on image)' : 'Select Region'}
                    </button>
                    {region && (
                      <button
                        type="button"
                        className="bb-btn bb-btn--ghost"
                        disabled={sending}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={onClearRegion}
                        {...helpProps('projectArt.region.clear')}
                      >
                        Clear Region
                      </button>
                    )}
                    {faceIntent ? (
                      <button
                        type="button"
                        className="bb-btn bb-btn--primary"
                        disabled={!region || sending}
                        title={region
                          ? 'Crop region and open OpenArt Asset Generation (Wall Texture)'
                          : 'Select a region first'}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => { void onGenerateFaceTexture(); }}
                        {...helpProps(
                          'projectArt.action.generateFaceTexture',
                          !region ? 'Select a region on the preview first.' : null,
                        )}
                      >
                        {sending ? 'Sending…' : 'Generate Texture'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="bb-btn bb-btn--primary"
                        disabled={!region || sending}
                        title={region
                          ? 'Crop this region and open Asset Generation (Wall Texture)'
                          : 'Select a region first'}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => { void onSendRegion(); }}
                        {...helpProps(
                          'projectArt.action.sendRegion',
                          !region ? 'Select a region on the preview first.' : null,
                        )}
                      >
                        {sending ? 'Sending…' : 'Send Region to Generation'}
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <div className="bb-muted bb-project-art-preview__empty">No image</div>
              )}
            </div>
          </div>

          <div className="bb-asset-preview__meta bb-asset-preview__meta--compact">
            <p className="bb-asset-preview__identity">
              <code>{item.id}</code>
              {pathLabel ? <span className="bb-muted">{pathLabel}</span> : null}
              {natural.w > 0 && natural.h > 0 ? (
                <span className="bb-muted">
                  {natural.w}
                  ×
                  {natural.h}
                </span>
              ) : null}
            </p>

            <div className="bb-project-art-preview__zoom" {...helpProps('projectArt.floatViewer.zoom')}>
              <span className="bb-field-caption">Zoom</span>
              <input
                type="range"
                min={ZOOM_MIN}
                max={ZOOM_MAX}
                step={ZOOM_STEP}
                value={zoom}
                aria-label="Preview zoom"
                onChange={(e) => setZoom(clampZoom(e.target.value))}
              />
              <span className="bb-muted">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                className="bb-btn bb-btn--ghost"
                onClick={() => setZoom(1)}
                title="Reset zoom to 100%"
              >
                100%
              </button>
            </div>

            <p className="bb-muted bb-asset-preview__hint bb-asset-preview__hint--compact">
              {faceIntent
                ? 'Select Region → Generate Texture opens OpenArt Asset Generation with a Wall Texture prompt. Accept to Face applies the material.'
                : 'Select Region → Send Region to Generation opens Asset Generation with a Wall Texture prompt (no spend until Estimate).'}
            </p>
          </div>
        </div>

        {chrome.allowResize ? (
          <div
            className="bb-project-art-preview__resize bb-float-resize"
            role="separator"
            aria-orientation="both"
            aria-label="Resize Project Art preview"
            title="Drag to resize"
            onPointerDown={onResizeCornerDown}
            {...helpProps('projectArt.floatViewer.resize')}
          />
        ) : null}
      </aside>
    </div>,
    document.body,
  );
}
