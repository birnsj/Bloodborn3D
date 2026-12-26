import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { MODULAR_SHAPES, SHAPE_LABELS } from '../../geometry/modularPiece/shapes.js';
import { MEASURE_CHOICES } from '../../materials/modularGridSpec.js';
import { fetchActiveProject } from '../../io/projectsClient.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useFloatingWindowChrome } from '../../ui/useFloatingWindowChrome.js';
import { WindowChromeButtons } from '../../ui/WindowChromeButtons.jsx';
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
import './modularPieces.css';

const close = () => setModularPieceEditorOpen(false);

const isTextEntry = (element) => (
  element?.tagName === 'TEXTAREA'
  || (element?.tagName === 'INPUT' && !['checkbox', 'radio', 'button'].includes(element.type))
);

function BulkBar({ count, onApply, onPickColor }) {
  const apply = (label, toPatch) => (value) => {
    if (value !== '') onApply(toPatch(value), `Set ${label.toLowerCase()}`);
  };

  return (
    <div className="bb-modpiece__bulk" role="group" aria-label="Set on selected rows">
      <span>{count} selected:</span>
      <PieceMenuSelect
        value=""
        placeholder="Shape…"
        ariaLabel="Shape for selected"
        helpId="modularPiece.bulkShape"
        options={MODULAR_SHAPES.filter((shape) => shape !== 'custom').map((shape) => ({ value: shape, label: SHAPE_LABELS[shape] }))}
        onChange={apply('Shape', (shape) => ({ shape }))}
      />
      <button
        type="button"
        className="bb-btn"
        {...helpProps('modularPiece.bulkColor')}
        onClick={async () => {
          const color = await onPickColor('#8a9099');
          if (color) onApply({ color }, 'Set color');
        }}
      >
        Color…
      </button>
      <PieceMenuSelect
        value=""
        placeholder="Material…"
        ariaLabel="Grid material for selected"
        helpId="modularPiece.bulkMaterial"
        options={MEASURE_CHOICES.map((choice) => ({ value: choice.id, label: choice.label }))}
        onChange={apply('Material', (measure) => ({ grid: { measure } }))}
      />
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
  const { pickColor } = useEditorDialogs();
  const rootRef = useRef(null);
  const [scrollToEndToken, setScrollToEndToken] = useState(0);
  const [status, setStatus] = useState('');
  const [renderer] = useState(() => createLazyThumbnailRenderer(
    () => setStatus('3D previews are unavailable: this browser could not start WebGL.'),
  ));
  const [exportRows, setExportRows] = useState(null);
  const [previewId, setPreviewId] = useState(null);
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

  useEffect(() => {
    rootRef.current?.focus();
  }, []);

  const applySavedPieces = useCallback(async ({ quiet = false } = {}) => {
    try {
      const { partials, failed } = await loadExistingModularPieces();
      store.syncSavedPieces(partials);
      if (failed.length) {
        setStatus(`Could not read ${failed.length} saved piece${failed.length === 1 ? '' : 's'}.`);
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
      .then(({ partials }) => {
        if (!cancelled) store.syncSavedPieces(partials);
      })
      .catch((error) => {
        if (!cancelled) setStatus(error?.message || 'Could not read the saved modular pieces.');
      });
    return () => { cancelled = true; };
  }, [store]);

  const onPickColor = useCallback(
    (initialValue) => pickColor('Choose a color', { title: 'Color', initialValue }),
    [pickColor],
  );

  const onKeyDown = (event) => {
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (mod && key === 's') return;
    // Level shortcuts must not act on the scene while this window has focus.
    event.stopPropagation();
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

  const button = (label, onClick, help, disabled = false) => (
    <button type="button" className="bb-btn" disabled={disabled} onClick={onClick} {...help}>
      {label}
    </button>
  );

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
          <span className="bb-modpiece__title">Modular Piece Editor</span>
          <span className="bb-modpiece__count">{rows.length} pieces</span>
          <WindowChromeButtons {...chrome.chromeProps} closeTitle="Close Modular Piece Editor" onClose={close} />
        </header>
        <div className="bb-modpiece__toolbar">
          {button('Add Piece', () => addPiece(), helpProps('modularPiece.add'))}
          {button('Reload Pieces', () => {
            applySavedPieces();
            setScrollToEndToken((token) => token + 1);
          }, helpProps('modularPiece.reloadPieces'))}
          <CaptureBrushButton onCapture={addPiece} onRefused={setStatus} />
          {button('Duplicate Selected', () => store.duplicateSelected(), helpProps('modularPiece.duplicate'), !selected.size)}
          {button('Delete Selected', () => store.deleteSelected(), helpProps('modularPiece.delete'), !selected.size)}
          {button('Undo', () => store.undo(), helpProps('modularPiece.undo'), !canUndo)}
          {button('Redo', () => store.redo(), helpProps('modularPiece.undo'), !canRedo)}
          <span className="bb-modpiece__spacing" />
          {button(
            'Export Selected',
            () => setExportRows(rows.filter((row) => selected.has(row.id))),
            helpProps('modularPiece.exportSelected'),
            !selected.size,
          )}
          {button('Export All', () => setExportRows(rows), helpProps('modularPiece.exportAll'), !rows.length)}
        </div>
        {selected.size ? (
          <BulkBar
            count={selected.size}
            onPickColor={onPickColor}
            onApply={(patch, label) => store.updateRows([...selected], patch, label)}
          />
        ) : null}
        <PieceList
          rows={rows}
          selected={selected}
          store={store}
          renderer={renderer}
          onPickColor={onPickColor}
          onOpenPreview={setPreviewId}
          scrollToEndToken={scrollToEndToken}
        />
        <footer className="bb-modpiece__status" role="status">{persistError || status}</footer>
        <div className="bb-float-resize" role="separator" onPointerDown={geometry.onResizeStart} />
        {previewRow ? (
          <PiecePreviewViewer
            row={previewRow}
            renderer={renderer}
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
