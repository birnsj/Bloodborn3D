import { useEffect, useRef, useState } from 'react';
import { spriteSheetCellRect } from '../../assets/spriteSheet.js';

const PREVIEW_EDGE = 192;
const DEFAULT_FPS = 12;

/**
 * Loops one flipbook frame at a time, cut from the sheet picture.
 * Shown under the OpenArt Flipbook template after a generated sheet is imported.
 */
export function ParticleFlipbookAnimPreview({
  previewUrl,
  columns,
  rows,
  frameCount,
  fps,
}) {
  const canvasRef = useRef(null);
  const [img, setImg] = useState(null);
  const [frame, setFrame] = useState(0);
  const cols = Math.max(1, Math.round(Number(columns) || 1));
  const rowCount = Math.max(1, Math.round(Number(rows) || 1));
  const frames = Math.max(1, Math.round(Number(frameCount) || cols * rowCount));
  const playFps = Number(fps) > 0 ? Number(fps) : DEFAULT_FPS;
  const shown = frame % frames;

  useEffect(() => {
    if (!previewUrl) return undefined;
    let cancelled = false;
    const next = new Image();
    next.onload = () => {
      if (!cancelled) setImg(next);
    };
    next.src = previewUrl;
    return () => {
      cancelled = true;
    };
  }, [previewUrl]);

  useEffect(() => {
    if (frames < 2) return undefined;
    const id = setInterval(() => setFrame((current) => (current + 1) % frames), 1000 / playFps);
    return () => clearInterval(id);
  }, [frames, playFps]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !img) return;
    const cell = spriteSheetCellRect({ columns: cols, rows: rowCount, frameCount: frames }, shown);
    const sw = img.naturalWidth * cell.w;
    const sh = img.naturalHeight * cell.h;
    const scale = PREVIEW_EDGE / Math.max(sw, sh, 1);
    canvas.width = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(
      img,
      img.naturalWidth * cell.x,
      img.naturalHeight * cell.y,
      sw,
      sh,
      0,
      0,
      canvas.width,
      canvas.height,
    );
  }, [img, cols, rowCount, frames, shown]);

  if (!previewUrl || frames < 2) return null;

  return (
    <div className="bb-particle-ai__flipbook-anim">
      <span className="bb-particle-ai__flipbook-anim-label">Animation preview</span>
      <div className="bb-particle-ai__flipbook-anim-stage">
        <canvas
          ref={canvasRef}
          className="bb-particle-ai__flipbook-anim-canvas"
          aria-label="Flipbook animation preview"
        />
      </div>
      <span className="bb-muted">Frame {shown + 1} / {frames}</span>
    </div>
  );
}
