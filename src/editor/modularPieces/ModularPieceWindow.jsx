import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { MODULAR_SHAPES, SHAPE_LABELS } from '../../geometry/modularPiece/shapes.js';
import { loadMeasurePreviewMaps, measureMenuOptions, subscribeMeasureMaps } from './measurePreviewMaps.js';
import { fetchActiveProject } from '../../io/projectsClient.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useFloatingWindowChrome } from '../../ui/useFloatingWindowChrome.js';
import { WindowChromeButtons } from '../../ui/WindowChromeButtons.jsx';
import { EditorActionBar } from '../layout/EditorActionBar.jsx';
import { holdKeysForEditorWindow } from '../ownedMap/ownedMapKeyboardScope.js';
import {
  IconCopy,
  IconDelete,
  IconExport,
  IconPlus,
  IconRedo,
  IconReload,
  IconSave,
  IconUndo,
} from '../../ui/icons.jsx';
import { CaptureBrushButton } from './CaptureBrushButton.jsx';
import { createDraftStore } from './draftStore.js';
import { loadExistingModularPieces } from './existingPieces.js';
import { ExportDialog } from './ExportDialog.jsx';
import { PieceList } from './PieceList.jsx';
import { PieceMenuSelect } from './PieceMenuSelect.jsx';
import { PiecePreviewViewer } from './PiecePreviewViewer.jsx';
import { createLazyThumbnailRenderer } from './thumbnailRenderer.js';
import { useWindowGeometry } from './useWindowGeometry.js';
import { setModularPieceEditorOpen } from './windowStore.js';
import { EditorIdentityBar } from '../layout/EditorIdentityBar.jsx';
import './modularPieces.css';

const close = () => setModularPieceEditorOpen(false);

const unreadPiecesMessage = (failed) => `Could not read ${failed.length} saved piece${failed.length === 1 ? '' : 's'}.`;

const isTextEntry = (element) => (
  element?.tagName === 'TEXTAREA'
  || (element?.tagName === 'INPUT' && !['checkbox', 'radio', 'button'].includes(element.type))
);

function BulkBar({ count, onApply }) {
  const apply = (label, toPatch) => (value) => {
    if (value !== '') onApply(toPatch(value), `Set ${label.toLowerCase()}`);
  };

  return (
    <div className="bb-modpiece__bulk" role="group" aria-label="Set on selected rows">
      <span className="bb-field__label">{count} selected</span>
      <label className="bb-toolbar-field">
        <span>Shape</span>
        <PieceMenuSelect
          value=""
          placeholder="Set…"
          ariaLabel="Shape for selected"
          helpId="modularPiece.bulkShape"
          options={MODULAR_SHAPES.filter((shape) => shape !== 'custom').map((shape) => ({ value: shape, label: SHAPE_LABELS[shape] }))}
          onChange={apply('Shape', (shape) => ({ shape }))}
        />
      </label>
      <label className="bb-toolbar-field">
        <span>Material</span>
        <PieceMenuSelect
          value=""
          placeholder="Set…"
          ariaLabel="Grid material for selected"
          helpId="modularPiece.bulkMaterial"
          options={measureMenuOptions()}
          onChange={apply('Material', (measure) => ({ grid: { measure } }))}
        />
      </label>
    </div>
  );
}

function PieceEditorBody({ storageKey }) {
  const [store] = useState(() => createDraftStore({ storage: window.localStorage, key: storageKey }));
  const { rows, selected, canUndo, canRedo, persistError } = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );
  const rootRef = useRef(null);
  const [scrollToEndToken, setScrollToEndToken] = useState(0);
  const [status, setStatus] = useState('');
  const [renderer] = useState(() => createLazyThumbnailRenderer(
    () => setStatus('3D previews are unavailable: this browser could not start WebGL.'),
  ));
  const [exportRows, setExportRows] = useState(null);
  const [previewId, setPreviewId] = useState(null);
  const [mapsEpoch, setMapsEpoch] = useState(0);
  const previewRow = rows.find((row) => row.id === previewId) || null;

  const getHostEl = useCallback(() => rootRef.current?.closest('.bb-app'), []);
  const chrome = useFloatingWindowChrome({
    getHostEl,
    trayId: 'modular-pieces',
    trayTitle: 'Modular Piece Editor',
    onTrayClose: close,
  });
  const geometry = useWindowGeometry(chrome);
  const minimized = chrome.isMinimized;

  // A hidden window holds no GPU context.
  useEffect(() => {
    if (minimized) renderer.release();
    return () => renderer.release();
  }, [minimized, renderer]);

  useEffect(
    () => (minimized ? undefined : holdKeysForEditorWindow('modular-pieces', () => rootRef.current)),
    [minimized],
  );

  // Take the keys on open, and back when a preview or dialog closes, so they never fall to the level.
  const modalOpen = Boolean(previewRow || exportRows);
  useEffect(() => {
    if (!modalOpen) rootRef.current?.focus();
  }, [modalOpen]);

  useEffect(() => {
    const stop = subscribeMeasureMaps(() => setMapsEpoch((value) => value + 1));
    loadMeasurePreviewMaps();
    return stop;
  }, []);

  const applySavedPieces = useCallback(async ({ quiet = false } = {}) => {
    try {
      const { partials, failed } = await loadExistingModularPieces();
      store.syncSavedPieces(partials);
      if (failed.length) {
        setStatus(unreadPiecesMessage(failed));
      } else if (!quiet) {
        setStatus('');
      }
    } catch (error) {
      setStatus(error?.message || 'Could not read the saved modular pieces.');
    }
  }, [store]);

  useEffect(() => {
    let cancelled = false;
    loadExistingModularPieces()
      .then(({ partials, failed }) => {
        if (cancelled) return;
        store.syncSavedPieces(partials);
        if (failed.length) setStatus(unreadPiecesMessage(failed));
      })
      .catch((error) => {
        if (!cancelled) setStatus(error?.message || 'Could not read the saved modular pieces.');
      });
    return () => { cancelled = true; };
  }, [store]);

  const onKeyDown = (event) => {
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (mod && key === 's') return;
    // Level shortcuts must not act on the scene while this window has focus.
    event.stopPropagation();
    // React bubbles portal keys (dialog, preview, menus) here; they are not list shortcuts.
    if (modalOpen || !event.currentTarget.contains(event.target)) return;
    if (isTextEntry(event.target)) return;
    if (mod && key === 'z') {
      event.preventDefault();
      if (event.shiftKey) store.redo();
      else store.undo();
    } else if (mod && key === 'y') {
      event.preventDefault();
      store.redo();
    } else if (mod && key === 'd') {
      event.preventDefault();
      store.duplicateSelected();
    } else if (event.key === 'Delete') {
      event.preventDefault();
      store.deleteSelected();
    }
  };

  const addPiece = (partial) => {
    store.addRow(partial);
    setStatus('');
    setScrollToEndToken((token) => token + 1);
  };

  return (
    <div className="bb-modpiece-layer">
      <section
        ref={rootRef}
        className={`bb-modpiece ${chrome.frameClassName}`}
        style={chrome.applyFrameStyle(geometry.style)}
        tabIndex={-1}
        aria-label="Modular Piece Editor"
        onKeyDown={onKeyDown}
      >
        <header className="bb-modpiece__bar" onPointerDown={geometry.onDragStart}>
          <EditorIdentityBar editorId="modularPieces" />
          <span className="bb-modpiece__count">{rows.length} pieces</span>
          <WindowChromeButtons {...chrome.chromeProps} closeTitle="Close Modular Piece Editor" onClose={close} />
        </header>
        <div className="bb-modpiece__toolbar">
          <EditorActionBar
            label="Modular Piece actions"
            groups={[
              {
                label: 'Edit pieces',
                actions: [
                  {
                    label: 'Export All',
                    primary: true,
                    large: true,
                    disabled: !rows.length,
                    onClick: () => setExportRows(rows),
                    icon: <IconSave width={20} height={20} />,
                    help: helpProps('modularPiece.exportAll'),
                  },
                  {
                    label: 'Export Selected',
                    large: true,
                    disabled: !selected.size,
                    onClick: () => setExportRows(rows.filter((row) => selected.has(row.id))),
                    icon: <IconExport width={20} height={20} />,
                    help: helpProps('modularPiece.exportSelected'),
                  },
                  {
                    label: 'Undo',
                    large: true,
                    disabled: !canUndo,
                    onClick: () => store.undo(),
                    icon: <IconUndo width={20} height={20} />,
                    help: helpProps('modularPiece.undo'),
                  },
                  {
                    label: 'Redo',
                    large: true,
                    disabled: !canRedo,
                    onClick: () => store.redo(),
                    icon: <IconRedo width={20} height={20} />,
                    help: helpProps('modularPiece.undo'),
                  },
                ],
              },
              {
                label: 'Create piece',
                actions: [
                  {
                    label: 'Add Piece',
                    onClick: () => addPiece(),
                    icon: <IconPlus />,
                    help: helpProps('modularPiece.add'),
                  },
                  {
                    label: 'Duplicate Selected',
                    disabled: !selected.size,
                    onClick: () => store.duplicateSelected(),
                    icon: <IconCopy />,
                    help: helpProps('modularPiece.duplicate'),
                  },
                  {
                    label: 'Delete Selected',
                    disabled: !selected.size,
                    onClick: () => store.deleteSelected(),
                    icon: <IconDelete />,
                    help: helpProps('modularPiece.delete'),
                  },
                  {
                    label: 'Reload Pieces',
                    onClick: () => {
                      applySavedPieces();
                      setScrollToEndToken((token) => token + 1);
                    },
                    icon: <IconReload />,
                    help: helpProps('modularPiece.reloadPieces'),
                  },
                ],
                trailing: <CaptureBrushButton onCapture={addPiece} onRefused={setStatus} />,
              },
            ]}
          />
        </div>
        {selected.size ? (
          <BulkBar
            count={selected.size}
            onApply={(patch, label) => store.updateRows([...selected], patch, label)}
          />
        ) : null}
        <PieceList
          rows={rows}
          selected={selected}
          store={store}
          renderer={renderer}
          onOpenPreview={setPreviewId}
          scrollToEndToken={scrollToEndToken}
          mapsEpoch={mapsEpoch}
        />
        <footer className="bb-modpiece__status" role="status">{persistError || status}</footer>
        <div className="bb-float-resize" role="separator" onPointerDown={geometry.onResizeStart} />
        {previewRow ? (
          <PiecePreviewViewer
            row={previewRow}
            renderer={renderer}
            mapsEpoch={mapsEpoch}
            onClose={() => setPreviewId(null)}
          />
        ) : null}
        {exportRows ? (
          <ExportDialog
            rows={exportRows}
            onClose={() => setExportRows(null)}
            onExported={(records) => store.markExported(records)}
          />
        ) : null}
      </section>
    </div>
  );
}

export default function ModularPieceWindow() {
  const [projectId, setProjectId] = useState(null);

  // Each project keeps its own draft list.
  useEffect(() => {
    let cancelled = false;
    fetchActiveProject()
      .then((data) => data?.project?.id || data?.id || 'default')
      .catch(() => 'default')
      .then((id) => {
        if (!cancelled) setProjectId(id);
      });
    return () => { cancelled = true; };
  }, []);

  if (!projectId) return null;
  return <PieceEditorBody key={projectId} storageKey={`bb.modularPieces.draft.${projectId}`} />;
}
