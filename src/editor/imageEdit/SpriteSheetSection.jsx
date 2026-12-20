import { useEffect, useRef, useState } from 'react';
import { spriteSheetCellRect, spriteSheetLabel } from '../../assets/spriteSheet.js';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { NumberField } from './ImageEditFields.jsx';
import { SHEET_SPEEDS, detectionMessage, previewFps } from './spriteSheetDraft.js';

const PREVIEW_EDGE = 112;

/** Loops the sheet's frames in a small canvas, cut from the picture as saved. */
function SheetPreview({ img, draft }) {
  const canvasRef = useRef(null);
  const [frame, setFrame] = useState(0);
  const { columns, rows, frameCount } = draft;
  const fps = previewFps(draft);
  const shown = frame % Math.max(1, frameCount);

  useEffect(() => {
    if (frameCount < 2) return undefined;
    const id = setInterval(() => setFrame((f) => (f + 1) % frameCount), 1000 / fps);
    return () => clearInterval(id);
  }, [frameCount, fps]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !img) return;
    const cell = spriteSheetCellRect({ columns, rows }, shown);
    const sw = img.naturalWidth * cell.w;
    const sh = img.naturalHeight * cell.h;
    const scale = PREVIEW_EDGE / Math.max(sw, sh);
    canvas.width = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, img.naturalWidth * cell.x, img.naturalHeight * cell.y, sw, sh, 0, 0, canvas.width, canvas.height);
  }, [img, columns, rows, shown]);

  return (
    <div className="bb-ie-sheet__preview">
      <canvas ref={canvasRef} className="bb-ie-sheet__preview-canvas" aria-label="Sprite sheet frame preview" />
      <span className="bb-muted">Frame {shown + 1} / {frameCount}</span>
    </div>
  );
}

/**
 * Sprite Sheet: the texture's frame grid (columns, rows, frame count, preferred speed), a Detect
 * button, a looping preview and Save, which writes texture meta `spriteSheet`.
 */
export function SpriteSheetSection({ sheetEd, img, ready, locked }) {
  if (!sheetEd.available) return null;
  const { draft, detection, message, saving, dirty, saved } = sheetEd;
  const cells = draft.columns * draft.rows;
  const off = !ready || locked || saving;
  const alternatives = detection?.candidates?.length > 1 ? detection.candidates : [];

  return (
    <Collapsible title="Sprite Sheet" storageKey="imageEditor.spriteSheet">
      <div className="bb-ie__group">
        {locked ? (
          <p className="bb-muted bb-ie__hint">
            Reset your edits to set up the sprite sheet: the grid belongs to the texture as saved.
          </p>
        ) : null}
        <label className="bb-ie__check" {...helpProps('imageEdit.sheetShowGrid')}>
          <input
            type="checkbox"
            checked={sheetEd.showGrid}
            disabled={off || cells < 2}
            onChange={(e) => sheetEd.setShowGrid(e.target.checked)}
          />
          <span>Show frame grid</span>
        </label>
        <NumberField label="Columns" value={draft.columns} min={1} max={64} disabled={off} onChange={(columns) => sheetEd.update({ columns })} help="imageEdit.sheetColumns" />
        <NumberField label="Rows" value={draft.rows} min={1} max={64} disabled={off} onChange={(rows) => sheetEd.update({ rows })} help="imageEdit.sheetRows" />
        <NumberField label="Frames" value={draft.frameCount} min={1} max={cells} disabled={off || cells < 2} onChange={(frameCount) => sheetEd.update({ frameCount })} help="imageEdit.sheetFrames" />
        <label className="bb-ie-field">
          <span>Speed</span>
          <select
            value={draft.speed}
            disabled={off || cells < 2}
            onChange={(e) => sheetEd.update({ speed: e.target.value })}
            {...helpProps('imageEdit.sheetSpeed')}
          >
            {SHEET_SPEEDS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        {draft.speed === 'fps' ? (
          <NumberField label="Fps" value={draft.fps} min={1} max={120} disabled={off} onChange={(fps) => sheetEd.update({ fps })} help="imageEdit.sheetFps" />
        ) : null}
        <div className="bb-ie__row">
          <button type="button" className="bb-ie__btn" disabled={off} onClick={sheetEd.detect} {...helpProps('imageEdit.sheetDetect')}>
            Detect grid
          </button>
        </div>
        {detection ? <p className="bb-muted bb-ie__hint">{detectionMessage(detection)}</p> : null}
        {alternatives.length ? (
          <div className="bb-ie__row bb-ie-sheet__candidates">
            {alternatives.map((c) => (
              <button
                key={`${c.columns}x${c.rows}`}
                type="button"
                className={`bb-ie__btn${c.columns === draft.columns && c.rows === draft.rows ? ' is-active' : ''}`}
                disabled={off}
                onClick={() => sheetEd.pickCandidate(c)}
                {...helpProps('imageEdit.sheetCandidate')}
              >
                {c.columns}×{c.rows} ({c.confidence})
              </button>
            ))}
          </div>
        ) : null}
        {cells > 1 && ready ? <SheetPreview img={img} draft={draft} /> : null}
        <div className="bb-ie__row">
          <button type="button" className="bb-ie__btn bb-ie__btn--primary" disabled={off || !dirty} onClick={sheetEd.save} {...helpProps('imageEdit.sheetSave')}>
            {saving ? 'Saving…' : cells > 1 ? 'Save sheet' : 'Remove sheet'}
          </button>
          <button type="button" className="bb-ie__btn" disabled={off || !dirty} onClick={sheetEd.revert} {...helpProps('imageEdit.sheetRevert')}>
            Revert
          </button>
        </div>
        {message ? (
          <p className={`bb-ie__hint${message.ok ? ' bb-muted' : ' bb-ie__error'}`}>{message.text}</p>
        ) : (
          <p className="bb-muted bb-ie__hint">
            {saved ? `Saved on the texture: ${spriteSheetLabel(saved)}.` : 'Not marked as a sprite sheet.'}
          </p>
        )}
      </div>
    </Collapsible>
  );
}
