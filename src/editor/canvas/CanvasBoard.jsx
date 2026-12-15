import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CANVAS_ZOOM_MAX,
  CANVAS_ZOOM_MIN,
  canvasBackgroundColor,
  childrenOf,
  hiddenItemIds,
  isItemCollapsed,
} from '../../core/canvasDoc.js';
import { findAsset } from '../../assets/AssetRegistry.js';
import { publicAssetUrl } from '../../io/assetFileApi.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { PROJECT_ART_ITEMS_DRAG_MIME } from '../projectArt/projectArtDrag.js';
import {
  getProjectArtState,
  projectArtPreviewUrl,
} from '../projectArt/projectArtStore.js';
import {
  addArtImageCard,
  applyImageCardAspect,
  beginMove,
  deleteItemById,
  deleteSelected,
  endMoveItems,
  handleConnectClick,
  moveItemsLive,
  openCanvasImageInEditor,
  placeFrameAt,
  placeLabelAt,
  placeStickyAt,
  selectItems,
  setTool,
  setViewNow,
  updateItemFields,
} from './canvasActions.js';
import { useCanvasEditor } from './canvasStore.js';
import { CanvasPromptNode } from './CanvasPromptNode.jsx';
import { CanvasMeshPreviewCard } from './CanvasMeshPreviewCard.jsx';
import {
  getCanvasMeshPreviewState,
  subscribeCanvasMeshPreviews,
} from './canvasMeshPreviewStore.js';
import { StickyNoteView } from '../stickyNotes/StickyNoteView.jsx';

function screenToWorld(clientX, clientY, rect, view) {
  const zoom = view.zoom || 1;
  return {
    x: (clientX - rect.left - view.x) / zoom,
    y: (clientY - rect.top - view.y) / zoom,
  };
}

function itemCenter(item) {
  return { x: item.x + item.w / 2, y: item.y + item.h / 2 };
}

/**
 * Infinite pan/zoom board with image cards, stickies, labels, frames, and connectors.
 */
export function CanvasBoard() {
  const { registry } = useAssetBrowser();
  const { canvas, ui, selection } = useCanvasEditor();
  const view = ui.view || { x: 0, y: 0, zoom: 1 };
  const rootRef = useRef(null);
  const dragRef = useRef(null);
  const [meshPreviews, setMeshPreviews] = useState(
    () => getCanvasMeshPreviewState().previews,
  );
  useEffect(() => subscribeCanvasMeshPreviews((s) => setMeshPreviews(s.previews)), []);
  const hidden = useMemo(() => hiddenItemIds(canvas), [canvas]);
  const itemsById = useMemo(() => {
    const map = new Map();
    for (const it of canvas.items) map.set(it.id, it);
    return map;
  }, [canvas.items]);

  const visibleItems = useMemo(
    () => canvas.items.filter((it) => !hidden.has(it.id)),
    [canvas.items, hidden],
  );

  const visibleConnectors = useMemo(
    () => canvas.connectors.filter((c) => !hidden.has(c.from) && !hidden.has(c.to)),
    [canvas.connectors, hidden],
  );

  const onWheel = (event) => {
    event.preventDefault();
    const rect = rootRef.current?.getBoundingClientRect();
    if (!rect) return;
    const current = view;
    const factor = event.deltaY < 0 ? 1.1 : 1 / 1.1;
    const nextZoom = Math.min(CANVAS_ZOOM_MAX, Math.max(CANVAS_ZOOM_MIN, current.zoom * factor));
    const wx = (event.clientX - rect.left - current.x) / current.zoom;
    const wy = (event.clientY - rect.top - current.y) / current.zoom;
    setViewNow({
      zoom: nextZoom,
      x: event.clientX - rect.left - wx * nextZoom,
      y: event.clientY - rect.top - wy * nextZoom,
    });
  };

  const onPointerDownBackground = (event) => {
    if (event.button === 1 || ui.tool === 'pan' || (event.button === 0 && event.spaceKey)) {
      return;
    }
    if (event.button !== 0) return;
    if (event.target !== event.currentTarget && !event.target.classList?.contains('bb-canvas-world')) {
      return;
    }
    const rect = rootRef.current.getBoundingClientRect();
    const world = screenToWorld(event.clientX, event.clientY, rect, view);
    if (ui.tool === 'sticky') {
      placeStickyAt(world.x, world.y);
      return;
    }
    if (ui.tool === 'label') {
      placeLabelAt(world.x, world.y);
      return;
    }
    if (ui.tool === 'frame') {
      placeFrameAt(world.x, world.y);
      return;
    }
    selectItems([]);
  };

  const startPan = (event) => {
    event.preventDefault();
    const startX = event.clientX;
    const startY = event.clientY;
    const origin = { ...view };
    const move = (ev) => {
      setViewNow({
        x: origin.x + (ev.clientX - startX),
        y: origin.y + (ev.clientY - startY),
      });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const onBoardPointerDown = (event) => {
    if (event.button === 1 || ui.tool === 'pan') {
      startPan(event);
      return;
    }
    onPointerDownBackground(event);
  };

  const onItemPointerDown = (event, item) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    if (ui.tool === 'pan') {
      startPan(event);
      return;
    }
    if (ui.tool === 'connect') {
      handleConnectClick(item.id);
      return;
    }
    // Double-click an image card opens Edit Image (do not start a drag).
    if (item.type === 'image' && event.detail >= 2) {
      selectItems([item.id]);
      openCanvasImageInEditor(item, { registry });
      return;
    }
    // Double-click a label focuses it for typing; single-click/drag moves it.
    if (item.type === 'label' && event.detail >= 2) {
      selectItems([item.id]);
      return;
    }
    const nextSelection = selection.includes(item.id) ? selection : [item.id];
    selectItems(nextSelection);
    const startX = event.clientX;
    const startY = event.clientY;
    const DRAG_THRESHOLD_PX = 5;
    let dragging = false;
    dragRef.current = { startX, startY, ids: nextSelection };
    const move = (ev) => {
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (!dragging) {
        if (dist < DRAG_THRESHOLD_PX) return;
        dragging = true;
        beginMove();
      }
      const dx = (ev.clientX - startX) / view.zoom;
      const dy = (ev.clientY - startY) / view.zoom;
      moveItemsLive(nextSelection, dx, dy);
    };
    const up = () => {
      if (dragging) endMoveItems();
      dragRef.current = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const onDrop = (event) => {
    event.preventDefault();
    const raw = event.dataTransfer.getData(PROJECT_ART_ITEMS_DRAG_MIME);
    let ids = [];
    try {
      const parsed = JSON.parse(raw || '{}');
      ids = Array.isArray(parsed.itemIds) ? parsed.itemIds : [];
    } catch {
      ids = [];
    }
    if (!ids.length) return;
    const rect = rootRef.current.getBoundingClientRect();
    const world = screenToWorld(event.clientX, event.clientY, rect, view);
    const artState = getProjectArtState();
    void (async () => {
      for (let index = 0; index < ids.length; index += 1) {
        const id = ids[index];
        const item = artState.library?.items?.find((x) => x.id === id)
          || artState.externalItemsById?.[id];
        if (!item) continue;
        await addArtImageCard({
          artItemId: item.id,
          artPath: item.relativePath || '',
          title: item.title || '',
          worldX: world.x + index * 24,
          worldY: world.y + index * 24,
        });
      }
      setTool('select');
    })();
  };

  const onKeyDown = (event) => {
    if (event.target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    const key = event.key.toLowerCase();
    if (key === 'delete' || key === 'backspace') {
      event.preventDefault();
      deleteSelected();
      return;
    }
    if (key === 'v') setTool('select');
    if (key === 's') setTool('sticky');
    if (key === 't') setTool('label');
    if (key === 'f') setTool('frame');
    if (key === 'c') setTool('connect');
    if (key === 'h') setTool('pan');
  };

  const bgColor = canvasBackgroundColor(canvas.background);
  const lightBoard = bgColor && /^#(e|f)/i.test(bgColor);
  const boardStyle = bgColor
    ? {
      ['--bb-canvas-bg']: bgColor,
      ['--bb-canvas-dot']: lightBoard
        ? 'color-mix(in srgb, #000 18%, transparent)'
        : 'color-mix(in srgb, #fff 14%, transparent)',
    }
    : undefined;

  return (
    <div
      className={`bb-canvas-board tool-${ui.tool}${bgColor ? ' has-custom-bg' : ''}`}
      style={boardStyle}
      ref={rootRef}
      tabIndex={0}
      onWheel={onWheel}
      onPointerDown={onBoardPointerDown}
      onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
      onDrop={onDrop}
      onKeyDown={onKeyDown}
    >
      <div
        className="bb-canvas-world"
        style={{
          transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`,
          transformOrigin: '0 0',
        }}
      >
        <svg className="bb-canvas-edges" width="10000" height="10000" aria-hidden>
          {visibleConnectors.map((edge) => {
            const from = itemsById.get(edge.from);
            const to = itemsById.get(edge.to);
            if (!from || !to) return null;
            const a = itemCenter(from);
            const b = itemCenter(to);
            return (
              <g key={edge.id}>
                <line
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  className="bb-canvas-edge"
                />
                {edge.label ? (
                  <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 6} className="bb-canvas-edge-label">
                    {edge.label}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>

        {visibleItems
          .slice()
          .sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0))
          .map((item) => (
            <BoardItem
              key={item.id}
              item={item}
              selected={selection.includes(item.id)}
              connectFrom={ui.connectFromId === item.id}
              collapsed={isItemCollapsed(canvas, item.id)}
              childCount={childrenOf(canvas, item.id).length}
              onPointerDown={onItemPointerDown}
              onDoubleClickImage={() => openCanvasImageInEditor(item, { registry })}
              boardZoom={view.zoom || 1}
              onChangeText={(text) => updateItemFields(item.id, { text })}
              onChangeTitle={(title) => updateItemFields(item.id, { title })}
              onChangeColor={(color) => updateItemFields(item.id, { color })}
              onChangeSize={(w, h) => updateItemFields(item.id, { w, h })}
              onDelete={() => deleteItemById(item.id)}
            />
          ))}

        {meshPreviews.map((preview) => (
          <CanvasMeshPreviewCard key={preview.id} preview={preview} />
        ))}
      </div>
    </div>
  );
}

function BoardItem({
  item,
  selected,
  connectFrom,
  collapsed,
  childCount,
  boardZoom = 1,
  onPointerDown,
  onDoubleClickImage,
  onChangeText,
  onChangeTitle,
  onChangeColor,
  onChangeSize,
  onDelete,
}) {
  /** null = show saved value; string = local edit in progress (avoids undo spam + setState-in-effect). */
  const [draftText, setDraftText] = useState(null);
  const [draftTitle, setDraftTitle] = useState(null);
  const labelRef = useRef(null);
  const resizeRef = useRef(null);
  const textValue = draftText !== null ? draftText : (item.text || '');
  const titleValue = draftTitle !== null ? draftTitle : (item.title || '');

  const className = [
    'bb-canvas-item',
    `bb-canvas-item--${item.type}`,
    selected ? 'is-selected' : '',
    connectFrom ? 'is-connect-from' : '',
  ].filter(Boolean).join(' ');

  const handlePointerDown = (e) => {
    if (item.type === 'label' && e.detail >= 2) {
      e.stopPropagation();
      setDraftText(item.text || '');
      requestAnimationFrame(() => {
        labelRef.current?.focus();
        labelRef.current?.select();
      });
    }
    onPointerDown(e, item);
  };

  const onStickyResizeDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const app = e.currentTarget.closest('.bb-app');
    const scaleRaw = app
      ? Number(getComputedStyle(app).getPropertyValue('--bb-ui-scale'))
      : 1;
    const uiScale = Number.isFinite(scaleRaw) && scaleRaw > 0 ? scaleRaw : 1;
    const zoom = Number(boardZoom) > 0 ? Number(boardZoom) : 1;
    resizeRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startW: item.w,
      startH: item.h,
      uiScale,
      boardZoom: zoom,
    };
    const onMove = (ev) => {
      const r = resizeRef.current;
      if (!r) return;
      const dx = (ev.clientX - r.startX) / (r.uiScale * r.boardZoom);
      const dy = (ev.clientY - r.startY) / (r.uiScale * r.boardZoom);
      onChangeSize?.(
        Math.max(80, Math.round(r.startW + dx)),
        Math.max(80, Math.round(r.startH + dy)),
      );
    };
    const onUp = () => {
      resizeRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div
      className={className}
      style={{
        left: item.x,
        top: item.y,
        width: item.w,
        height: item.h,
        zIndex: item.zIndex || 1,
      }}
      onPointerDown={(item.type === 'sticky' || item.type === 'prompt') ? undefined : handlePointerDown}
      onDoubleClick={(e) => {
        if (item.type !== 'image') return;
        e.stopPropagation();
        e.preventDefault();
        onDoubleClickImage?.();
      }}
    >
      {item.type === 'image' ? <ImageCardBody item={item} /> : null}
      {item.type === 'sticky' ? (
        <StickyNoteView
          className="bb-canvas-sticky"
          color={item.color}
          text={textValue}
          placeholder="Sticky note"
          onTextFocus={() => setDraftText(item.text || '')}
          onTextChange={(next) => setDraftText(next)}
          onTextBlur={() => {
            if (draftText !== null && draftText !== (item.text || '')) onChangeText(draftText);
            setDraftText(null);
          }}
          onColorChange={(color) => onChangeColor?.(color)}
          onDelete={() => onDelete?.()}
          onDragBarPointerDown={handlePointerDown}
          onResizePointerDown={onStickyResizeDown}
        />
      ) : null}
      {item.type === 'prompt' ? (
        <CanvasPromptNode
          item={item}
          onDragBarPointerDown={handlePointerDown}
          onResizePointerDown={onStickyResizeDown}
          onDelete={() => onDelete?.()}
        />
      ) : null}
      {item.type === 'label' ? (
        <input
          ref={labelRef}
          className="bb-canvas-item__label"
          value={textValue}
          readOnly={draftText === null}
          onPointerDown={(e) => {
            // While editing, keep pointer for text selection; otherwise let the card drag.
            if (draftText !== null) e.stopPropagation();
          }}
          onFocus={() => setDraftText(item.text || '')}
          onChange={(e) => setDraftText(e.target.value)}
          onBlur={() => {
            if (draftText !== null && draftText !== (item.text || '')) onChangeText(draftText);
            setDraftText(null);
          }}
        />
      ) : null}
      {item.type === 'frame' ? (
        <input
          className="bb-canvas-item__frame-title"
          value={titleValue}
          onPointerDown={(e) => e.stopPropagation()}
          onFocus={() => setDraftTitle(item.title || '')}
          onChange={(e) => setDraftTitle(e.target.value)}
          onBlur={() => {
            if (draftTitle !== null && draftTitle !== (item.title || '')) onChangeTitle(draftTitle);
            setDraftTitle(null);
          }}
        />
      ) : null}
      {collapsed && childCount > 0 ? (
        <span className="bb-canvas-item__badge">+{childCount}</span>
      ) : null}
    </div>
  );
}

function ImageCardBody({ item }) {
  const { registry } = useAssetBrowser();
  const artState = getProjectArtState();
  const art = item.artItemId
    ? (artState.library?.items?.find((x) => x.id === item.artItemId)
      || artState.externalItemsById?.[item.artItemId])
    : null;
  let url = art ? projectArtPreviewUrl(art) : null;
  if (!url && item.textureAssetId) {
    const asset = findAsset(registry, item.textureAssetId);
    url = asset?.path ? publicAssetUrl(asset.path) : null;
  }
  if (!url && item.sourceUrl) url = item.sourceUrl;
  return (
    <div className="bb-canvas-item__image">
      {url ? (
        <img
          src={url}
          alt=""
          draggable={false}
          onLoad={(e) => {
            const img = e.currentTarget;
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
              applyImageCardAspect(item.id, img.naturalWidth, img.naturalHeight);
            }
          }}
        />
      ) : (
        <span className="bb-canvas-item__missing">Missing art</span>
      )}
      {item.title ? <span className="bb-canvas-item__caption">{item.title}</span> : null}
    </div>
  );
}
