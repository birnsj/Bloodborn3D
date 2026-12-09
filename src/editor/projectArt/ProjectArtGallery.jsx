import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import {
  formatArtItemAriaLabel,
  formatArtItemHoverTitle,
} from './artItemHoverTitle.js';
import {
  artDragItemIds,
  hasProjectArtItemsDrag,
  isDriveArtItem,
  setProjectArtItemsDragData,
} from './projectArtDrag.js';
import { IconFolder } from '../../ui/icons.jsx';
import { editImage, imageSourceFromProjectArt } from '../imageEdit/imageEditLaunch.js';
import { projectArtFullImageUrl, projectArtPreviewUrl } from './projectArtStore.js';

export function ArtGallery({
  entries,
  selectedIds,
  busy,
  onSelectOnly,
  onToggleCtrl,
  onRangeShift,
  onSelectAll,
  onDeselectAll,
  onSetSelection,
  onOpenFolder,
  onFolderContextMenu,
  onItemContextMenu,
  onBackgroundContextMenu,
  onImportFiles,
  onArtDragEnd,
  /** Local Project Art folder tiles accept image drops; Drive folder tiles do not. */
  folderDropEnabled = true,
  folderDropTarget = null,
  onFolderItemsDragOver,
  onFolderItemsDragLeave,
  onFolderItemsDrop,
  notify,
}) {
  const galleryRef = useRef(null);
  const [marquee, setMarquee] = useState(null);
  const dragRef = useRef(null);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        onSelectAll();
      } else if (e.key === 'Escape') {
        onDeselectAll();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onSelectAll, onDeselectAll]);

  const onPointerDownBg = useCallback((e) => {
    if (e.button !== 0) return;
    // Don't start marquee on image tiles or folder buttons — capture would steal the click.
    if (e.target.closest('[data-id], .bb-project-art__folder-tile, button, a, input, textarea, select')) {
      return;
    }
    const root = galleryRef.current;
    if (!root) return;
    const rect = root.getBoundingClientRect();
    dragRef.current = {
      pointerId: e.pointerId,
      originX: e.clientX - rect.left + root.scrollLeft,
      originY: e.clientY - rect.top + root.scrollTop,
      additive: e.ctrlKey || e.metaKey || e.shiftKey,
      base: e.ctrlKey || e.metaKey || e.shiftKey ? [...selectedIds] : [],
    };
    setMarquee({
      x: dragRef.current.originX,
      y: dragRef.current.originY,
      w: 0,
      h: 0,
    });
    root.setPointerCapture?.(e.pointerId);
  }, [selectedIds]);

  const onPointerMove = useCallback((e) => {
    const drag = dragRef.current;
    const root = galleryRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !root) return;
    const rect = root.getBoundingClientRect();
    const x = e.clientX - rect.left + root.scrollLeft;
    const y = e.clientY - rect.top + root.scrollTop;
    const left = Math.min(drag.originX, x);
    const top = Math.min(drag.originY, y);
    const w = Math.abs(x - drag.originX);
    const h = Math.abs(y - drag.originY);
    setMarquee({ x: left, y: top, w, h });

    if (w < 3 && h < 3) return;
    const selRect = {
      left,
      top,
      right: left + w,
      bottom: top + h,
    };
    const hit = [];
    root.querySelectorAll('[data-id]').forEach((el) => {
      const r = el.getBoundingClientRect();
      const er = {
        left: r.left - rect.left + root.scrollLeft,
        top: r.top - rect.top + root.scrollTop,
        right: r.right - rect.left + root.scrollLeft,
        bottom: r.bottom - rect.top + root.scrollTop,
      };
      const intersects = !(
        er.right < selRect.left
        || er.left > selRect.right
        || er.bottom < selRect.top
        || er.top > selRect.bottom
      );
      if (intersects) hit.push(el.getAttribute('data-id'));
    });
    const next = drag.additive
      ? [...new Set([...drag.base, ...hit])]
      : hit;
    onSetSelection(next);
  }, [onSetSelection]);

  const onPointerUp = useCallback((e) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setMarquee(null);
    try {
      galleryRef.current?.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
  }, []);

  return (
    <div
      ref={galleryRef}
      className="bb-project-art__gallery"
      {...tutorialProps('projectArt.gallery')}
      onPointerDown={onPointerDownBg}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onContextMenu={(e) => {
        if (e.target.closest('[data-id]') || e.target.closest('.bb-project-art__folder-tile')) return;
        onBackgroundContextMenu?.(e);
      }}
      onDragOver={(e) => {
        // Folder tiles handle Project Art item drops themselves.
        if (hasProjectArtItemsDrag(e.dataTransfer)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={(e) => {
        e.preventDefault();
        // Internal gallery → folder / collection drags must not look like failed OS imports.
        if (hasProjectArtItemsDrag(e.dataTransfer)) return;
        const files = [...(e.dataTransfer.files || [])].filter((f) => f.type.startsWith('image/'));
        if (files.length) onImportFiles(files);
        else notify('Drop image files to import');
      }}
    >
      {entries.map((entry) => {
        if (entry.type === 'dir') {
          const path = entry.path || '';
          const acceptsItems = folderDropEnabled && typeof onFolderItemsDrop === 'function';
          return (
            <button
              key={`dir:${entry.path}`}
              type="button"
              className={`bb-project-art__folder-tile${
                acceptsItems && folderDropTarget === path ? ' is-drop-target' : ''
              }`}
              title={acceptsItems
                ? `${entry.path || entry.name} — drop images to move (or copy from Drive)`
                : (entry.path || entry.name)}
              onDoubleClick={() => onOpenFolder(entry.path)}
              onClick={() => onOpenFolder(entry.path)}
              onContextMenu={(e) => onFolderContextMenu?.(e, entry)}
              onDragOver={acceptsItems ? (e) => onFolderItemsDragOver?.(e, path) : undefined}
              onDragLeave={acceptsItems ? (e) => onFolderItemsDragLeave?.(e, path) : undefined}
              onDrop={acceptsItems ? (e) => onFolderItemsDrop?.(e, path) : undefined}
            >
              <span className="bb-project-art__folder-icon" aria-hidden>
                <IconFolder />
              </span>
              <span className="bb-project-art__tile-title">{entry.name}</span>
            </button>
          );
        }
        const item = entry.item;
        if (!item) return null;
        const url = projectArtPreviewUrl(item);
        const selected = selectedSet.has(item.id);
        const hoverTitle = formatArtItemHoverTitle(item);
        const driveItem = isDriveArtItem(item);
        // Local → collections / folders; Drive → folders only (copy into Project Art).
        const canDrag = Boolean(item.id);
        return (
          <div
            key={item.id}
            data-id={item.id}
            className={`bb-project-art__tile${selected ? ' is-selected' : ''}${
              canDrag ? ' is-draggable' : ''
            }`}
            title={hoverTitle}
            aria-label={formatArtItemAriaLabel(item) || undefined}
            draggable={canDrag}
            onDragStart={(e) => {
              if (!canDrag) {
                e.preventDefault();
                return;
              }
              const ids = artDragItemIds(selectedIds, item.id);
              const includesDrive = ids.some((id) => {
                if (id === item.id) return driveItem;
                const other = entries.find((en) => en.item?.id === id)?.item;
                return isDriveArtItem(other);
              });
              setProjectArtItemsDragData(e.dataTransfer, ids, { includesDrive });
            }}
            onDragEnd={() => onArtDragEnd?.()}
            onClick={(e) => {
              if (e.shiftKey) onRangeShift(item.id);
              else if (e.ctrlKey || e.metaKey) onToggleCtrl(item.id);
              else onSelectOnly(item.id);
            }}
            // Opens the Image Editor; the floating preview is right-click → Open Preview.
            onDoubleClick={() => {
              onSelectOnly(item.id);
              editImage(imageSourceFromProjectArt(item, projectArtFullImageUrl(item)));
            }}
            onContextMenu={(e) => onItemContextMenu?.(e, item)}
          >
            {url ? (
              <img
                src={url}
                alt={item.title}
                className="bb-project-art__tile-img"
                draggable={false}
                onContextMenu={(e) => onItemContextMenu?.(e, item)}
              />
            ) : (
              <div className="bb-project-art__tile-empty bb-muted">No image</div>
            )}
            {selected && <span className="bb-project-art__check" aria-hidden>✓</span>}
            <span className="bb-project-art__tile-title">{item.title}</span>
          </div>
        );
      })}
      {!entries.length && !busy && (
        <div className="bb-muted bb-project-art__empty">No items — Import or drop images here.</div>
      )}
      {marquee && marquee.w > 2 && marquee.h > 2 && (
        <div
          className="bb-project-art__marquee"
          style={{
            left: marquee.x,
            top: marquee.y,
            width: marquee.w,
            height: marquee.h,
          }}
        />
      )}
    </div>
  );
}
