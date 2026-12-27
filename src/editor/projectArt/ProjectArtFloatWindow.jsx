import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import { ProjectArtFloatActions } from './ProjectArtFloatActions.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { getAiAssetsUiState } from '../aiAssets/aiAssetsUiStore.js';
import { sendRegionToGeneration } from './generationHandoff.js';
import { getPromptTemplate } from './promptTemplates.js';
import { projectArtFullImageUrl } from './projectArtStore.js';
import {
  clampProjectArtFloatPosition,
  closeProjectArtFloat,
  fitProjectArtFloatSize,
  focusProjectArtFloat,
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
import { ProjectArtRegionOverlay } from './ProjectArtRegionOverlay.jsx';
import { useProjectArtFloatImageMenu } from './useProjectArtFloatImageMenu.js';
import { useRegionSelect } from './useRegionSelect.js';
import { readUiScale } from '../../ui/uiScale.js';
import { usePointerDrag } from '../../ui/pointerDrag.js';

/**
 * One Project Art floating preview window.
 */
export function ProjectArtFloatWindow({ win, focused = false, zIndex = 214 }) {
  const { notify, setStatus, registry, refreshRegistry } = useAssetBrowser();
  const { setWorkspace } = useLayout();
  const [natural, setNatural] = useState({ w: 0, h: 0 });
  const [sending, setSending] = useState(false);
  const [faceIntent, setFaceIntent] = useState(() => getFaceTextureIntent());
  const [dragPos, setDragPos] = useState(null);
  const pos = dragPos ?? { x: win.x, y: win.y ?? 72 };
  const {
    imgRef,
    region,
    dragRegion,
    regionMode,
    setRegionMode,
    editMode,
    setEditMode,
    imageLayout,
    bumpLayout,
    stageHandlers,
    onCornerMove,
    clearRegion: onClearRegion,
  } = useRegionSelect({
    item: win.item,
    armRegion: win.armRegion,
    observeKey: win.item ? `${win.item.id}:${win.w}x${win.h}` : null,
    stopPropagation: true,
  });

  const panelRef = useRef(null);
  const startDrag = usePointerDrag();
  const userSizedRef = useRef(false);
  const getHostEl = useCallback(
    () => panelRef.current?.closest?.('.bb-app') || document.querySelector('.bb-app'),
    [],
  );
  const chrome = useFloatingWindowChrome({
    getHostEl,
    trayId: `project-art-preview:${win.id}`,
    trayTitle: win.item?.title || 'Project Art',
    trayKind: 'projectArt',
    onTrayClose: () => closeProjectArtFloat(win.id),
  });
  const onImageContextMenu = useProjectArtFloatImageMenu({
    item: win.item,
    regionMode,
    editMode,
    drawing: Boolean(dragRegion),
  });

  useEffect(() => subscribeFaceTextureIntent(setFaceIntent), []);

  const restoreWindow = chrome.restore;
  useEffect(() => {
    if (win.restoreNonce) restoreWindow?.();
  }, [win.restoreNonce, restoreWindow]);

  useEffect(() => {
    userSizedRef.current = false;
    setNatural({ w: 0, h: 0 });
  }, [win.item?.id, win.armRegion]);

  useEffect(() => {
    if (!focused) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
      e.preventDefault();
      e.stopPropagation();
      if (editMode) {
        setEditMode(false);
        return;
      }
      if (regionMode) {
        setRegionMode(false);
        return;
      }
      closeProjectArtFloat(win.id);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [focused, regionMode, editMode, win.id, setEditMode, setRegionMode]);

  useLayoutEffect(() => {
    if (chrome.isMaximized || chrome.isMinimized) return undefined;
    if (!natural.w || !natural.h) return undefined;
    const panel = panelRef.current;
    if (!panel) return undefined;
    const fit = () => {
      if (userSizedRef.current) return;
      const header = panel.querySelector('header');
      const actions = panel.querySelector('.bb-project-art-preview__actions');
      const banner = panel.querySelector('.bb-project-art-preview__face-banner');
      const chromeH = (header?.offsetHeight || 0)
        + (actions?.offsetHeight || 0)
        + (banner?.offsetHeight || 0);
      const next = fitProjectArtFloatSize({
        naturalW: natural.w,
        naturalH: natural.h,
        chromeH,
        viewportW: window.innerWidth,
        viewportH: window.innerHeight,
      });
      const placed = clampProjectArtFloatPosition({
        x: win.x,
        y: win.y,
        w: next.w,
        viewportW: window.innerWidth,
        viewportH: window.innerHeight,
      });
      updateProjectArtFloatGeometry({ ...next, ...placed }, win.id);
    };
    fit();
    const frame = requestAnimationFrame(fit);
    return () => cancelAnimationFrame(frame);
  }, [
    win.id,
    win.item?.id,
    win.x,
    win.y,
    natural.w,
    natural.h,
    faceIntent,
    chrome.isMaximized,
    chrome.isMinimized,
  ]);

  const onSendRegion = useCallback(async () => {
    const item = win.item;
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
  }, [region, sending, notify, setStatus, win.item]);

  const onGenerateFaceTexture = useCallback(async () => {
    const item = win.item;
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
  }, [region, sending, faceIntent, notify, setStatus, win.item]);

  const onDragHandleDown = (e) => {
    if (e.button !== 0) return;
    if (!chrome.allowMove) return;
    e.preventDefault();
    focusProjectArtFloat(win.id);
    const scale = readUiScale(e.currentTarget);
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = pos.x == null
      ? Math.max(8, window.innerWidth - win.w * scale - 24)
      : pos.x;
    const origY = pos.y ?? 72;
    let latest = null;
    startDrag({
      onMove: (ev) => {
        latest = clampProjectArtFloatPosition({
          x: origX + (ev.clientX - startX) / scale,
          y: origY + (ev.clientY - startY) / scale,
          w: win.w,
          viewportW: window.innerWidth,
          viewportH: window.innerHeight,
        });
        setDragPos(latest);
      },
      onEnd: () => {
        if (latest) updateProjectArtFloatGeometry({ x: latest.x, y: latest.y }, win.id);
        setDragPos(null);
      },
    });
  };

  const onResizeCornerDown = (e) => {
    if (e.button !== 0) return;
    if (!chrome.allowResize) return;
    e.preventDefault();
    e.stopPropagation();
    focusProjectArtFloat(win.id);
    const scale = readUiScale(e.currentTarget);
    userSizedRef.current = true;
    const startX = e.clientX;
    const startY = e.clientY;
    startDrag({
      onMove: (ev) => updateProjectArtFloatGeometry({
        w: win.w + (ev.clientX - startX) / scale,
        h: win.h + (ev.clientY - startY) / scale,
      }, win.id),
    });
  };

  if (typeof document === 'undefined' || !win?.item) return null;

  const item = win.item;
  const url = (item?.imageUrl && String(item.imageUrl).trim())
    || projectArtFullImageUrl(item);
  const title = item.title || 'Project Art';
  const pathLabel = item.relativePath
    || (item.source === 'gdrive' ? 'Google Drive' : '');
  const aspect = natural.w > 0 && natural.h > 0 ? natural.w / natural.h : 1;
  const titleId = `bb-project-art-preview-title-${win.id}`;

  const style = chrome.applyFrameStyle({
    ...(pos.x == null
      ? { top: `${pos.y}px`, right: '24px' }
      : { top: `${pos.y}px`, left: `${pos.x}px` }),
    width: `${win.w}px`,
    height: `${win.h}px`,
    zIndex,
  });

  return createPortal(
    <div className="bb-project-art-float-layer" aria-label="Project Art preview" style={{ zIndex }}>
      <aside
        ref={panelRef}
        className={`bb-dialog bb-dialog--asset-preview bb-dialog--asset-preview-texture bb-project-art-preview${chrome.frameClassName ? ` ${chrome.frameClassName}` : ''}${focused ? ' is-focused' : ''}`}
        style={style}
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        onPointerDown={(e) => {
          e.stopPropagation();
          focusProjectArtFloat(win.id);
        }}
      >
        <header
          className="bb-dialog__header bb-dialog__header--window bb-project-art-preview__bar"
          onPointerDown={onDragHandleDown}
        >
          <div className="bb-asset-preview__header-text">
            <h2 id={titleId} className="bb-dialog__title">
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
            onClose={() => closeProjectArtFloat(win.id)}
            {...helpProps('projectArt.floatViewer.close')}
          />
        </header>

        <div className="bb-dialog__body bb-asset-preview-dialog bb-project-art-preview__body">
          {faceIntent ? (
            <div
              className="bb-project-art-preview__face-banner"
              role="status"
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
                {...helpProps('projectArt.floatViewer.faceTexture')}
              >
                Cancel
              </button>
            </div>
          ) : null}
          <div
            className={`bb-asset-preview__stage bb-asset-preview__stage--texture bb-project-art-preview__stage${
              regionMode ? ' bb-project-art-detail__region-mode' : ''
            }${editMode ? ' is-editing' : ''}`}
            style={{ '--tex-aspect': String(aspect) }}
            {...stageHandlers}
            onContextMenu={onImageContextMenu}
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
                  <ProjectArtRegionOverlay
                    region={dragRegion || region}
                    imageLayout={imageLayout}
                    drawing={Boolean(dragRegion)}
                    editMode={editMode && !dragRegion}
                    onCornerPointerMove={onCornerMove}
                  />
                  <div className="bb-project-art-detail__hero-tools">
                    <button
                      type="button"
                      className={`bb-btn bb-btn--ghost${regionMode ? ' is-active' : ''}`}
                      aria-pressed={regionMode}
                      title="Drag on the image to select a region"
                      disabled={sending}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => {
                        setEditMode(false);
                        setRegionMode((on) => !on);
                      }}
                      {...helpProps('projectArt.region.select')}
                    >
                      {regionMode ? 'Drawing… (drag on image)' : 'Select Region'}
                    </button>
                    {region && (
                      <button
                        type="button"
                        className={`bb-btn bb-btn--ghost${editMode ? ' is-active' : ''}`}
                        aria-pressed={editMode}
                        disabled={sending}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => {
                          setRegionMode(false);
                          setEditMode((on) => !on);
                        }}
                        {...helpProps('projectArt.region.edit')}
                      >
                        {editMode ? 'Editing corners…' : 'Edit Region'}
                      </button>
                    )}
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
                        {sending ? 'Sending…' : 'Send Region to OpenArt'}
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <div className="bb-muted bb-project-art-preview__empty">No image</div>
              )}
            </div>
          </div>

          <ProjectArtFloatActions
            item={item}
            region={region}
            disabled={sending}
            registry={registry}
            refreshRegistry={refreshRegistry}
            setWorkspace={setWorkspace}
            notify={notify}
            setStatus={setStatus}
          />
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
