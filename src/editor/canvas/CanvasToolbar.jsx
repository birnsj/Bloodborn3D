import { useMemo } from 'react';
import { CANVAS_BACKGROUNDS } from '../../core/canvasDoc.js';
import { listByKind } from '../../assets/AssetRegistry.js';
import {
  addChildSticky,
  changeCanvasBackground,
  placeAiNodeAtViewCenter,
  redoCanvas,
  setTool,
  toggleCollapse,
  undoCanvas,
} from './canvasActions.js';
import {
  newCanvas,
  openCanvas,
  removeCanvasAsset,
  saveCanvas,
  saveCanvasAs,
} from './canvasFiles.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { CANVAS_TOOLS, useCanvasEditor } from './canvasStore.js';
import { SAVE_AS_LABEL } from '../saveAs.js';

/** Top strip: name, New / Load / Save, tools, mindmap helpers. */
export function CanvasToolbar({ registry, refreshRegistry, prompt }) {
  const { canvas, ui, dirty, canUndo, canRedo, selection } = useCanvasEditor();
  const canvases = useMemo(
    () => listByKind(registry, 'canvas').sort((a, b) => String(a.name).localeCompare(String(b.name))),
    [registry],
  );
  const primaryId = selection[0] || null;

  const onSaveAs = async () => {
    const name = await prompt?.('Canvas name', {
      title: 'Save Canvas As',
      initialValue: canvas.name || 'Untitled Canvas',
    });
    if (name === null || name === undefined) return;
    await saveCanvasAs({ name: String(name), refreshRegistry });
  };

  const onDelete = async () => {
    if (!ui.canvasAssetId) return;
    if (!window.confirm(`Delete saved canvas “${canvas.name}”?`)) return;
    await removeCanvasAsset(ui.canvasAssetId, { refreshRegistry });
  };

  return (
    <div className="bb-canvas-bar">
      <span
        className="bb-canvas-bar__name"
        title={dirty ? 'Unsaved changes' : (ui.canvasAssetId ? 'Saved in Project Content/Canvases/' : 'Not saved yet')}
      >
        {canvas.name}{dirty ? ' •' : ''}
      </span>
      <button type="button" className="bb-canvas-btn" onClick={newCanvas}>
        New
      </button>
      <select
        className="bb-canvas-select"
        value=""
        aria-label="Load a saved canvas"
        onChange={(e) => e.target.value && openCanvas(e.target.value)}
      >
        <option value="">Load…</option>
        {canvases.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>
      <button
        type="button"
        className="bb-canvas-btn"
        onClick={() => saveCanvas({ refreshRegistry })}
      >
        Save
      </button>
      <button type="button" className="bb-canvas-btn" onClick={onSaveAs}>
        {SAVE_AS_LABEL}
      </button>
      <button
        type="button"
        className="bb-canvas-btn"
        disabled={!ui.canvasAssetId}
        onClick={onDelete}
      >
        Delete
      </button>

      <span className="bb-canvas-bar__sep" />

      {CANVAS_TOOLS.map((tool) => (
        <button
          key={tool.id}
          type="button"
          className={`bb-canvas-btn${ui.tool === tool.id ? ' is-active' : ''}`}
          title={`${tool.label} (${tool.key})`}
          onClick={() => setTool(tool.id)}
        >
          {tool.label}
        </button>
      ))}

      <button
        type="button"
        className="bb-canvas-btn"
        title="Place an AI node — set For / API / prompt on the card; Connect to link images"
        onClick={() => placeAiNodeAtViewCenter()}
        {...helpProps('canvas.toolbar.ai')}
      >
        AI
      </button>

      <span className="bb-canvas-bar__sep" />

      <button type="button" className="bb-canvas-btn" disabled={!canUndo} onClick={undoCanvas}>
        Undo
      </button>
      <button type="button" className="bb-canvas-btn" disabled={!canRedo} onClick={redoCanvas}>
        Redo
      </button>

      <span className="bb-canvas-bar__sep" />

      <button
        type="button"
        className="bb-canvas-btn"
        disabled={!primaryId}
        onClick={() => primaryId && addChildSticky(primaryId)}
      >
        Add child
      </button>
      <button
        type="button"
        className="bb-canvas-btn"
        disabled={!primaryId}
        onClick={() => primaryId && toggleCollapse(primaryId)}
      >
        Collapse
      </button>

      <span className="bb-canvas-bar__sep" />

      <label className="bb-canvas-bar__bg">
        <span className="bb-canvas-bar__bg-label">Board</span>
        <select
          className="bb-canvas-select"
          aria-label="Canvas background color"
          value={canvas.background || 'default'}
          onChange={(e) => changeCanvasBackground(e.target.value)}
        >
          {CANVAS_BACKGROUNDS.map((bg) => (
            <option key={bg.id} value={bg.id}>{bg.label}</option>
          ))}
        </select>
      </label>

      <span className="bb-canvas-bar__spacer" />
      {ui.message ? <span className="bb-canvas-bar__msg" role="status">{ui.message}</span> : null}
    </div>
  );
}
