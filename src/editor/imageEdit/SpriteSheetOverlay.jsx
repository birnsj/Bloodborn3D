/**
 * Frame grid over the Edit Image preview: cell lines, frame numbers, and dimmed cells that are not
 * frames (past the frame count). Empty cells (no pixel shows) get a dashed outline. Drawn in picture
 * pixels; lines stay one screen pixel thick at any zoom.
 */
const MIN_NUMBER_CELL_PX = 36;

export function SpriteSheetOverlay({ width, height, draft, cells, cellScreenPx }) {
  const { columns, rows, frameCount } = draft;
  if (!(width > 0) || !(height > 0) || columns * rows < 2) return null;
  const cw = width / columns;
  const ch = height / rows;
  const showNumbers = cellScreenPx >= MIN_NUMBER_CELL_PX;
  const fontSize = Math.min(cw, ch) * 0.16;

  const lines = [];
  for (let c = 1; c < columns; c += 1) lines.push(`M ${c * cw} 0 V ${height}`);
  for (let r = 1; r < rows; r += 1) lines.push(`M 0 ${r * ch} H ${width}`);

  const marks = [];
  for (let i = 0; i < columns * rows; i += 1) {
    const x = (i % columns) * cw;
    const y = Math.floor(i / columns) * ch;
    if (i >= frameCount) {
      marks.push(<rect key={`d${i}`} x={x} y={y} width={cw} height={ch} className="bb-ie-sheet__unused" />);
    } else if (cells[i]?.empty) {
      marks.push(<rect key={`e${i}`} x={x} y={y} width={cw} height={ch} className="bb-ie-sheet__empty" />);
    }
    if (showNumbers && i < frameCount) {
      marks.push(
        <text key={`n${i}`} x={x + fontSize * 0.4} y={y + fontSize * 1.1} fontSize={fontSize} className="bb-ie-sheet__number">
          {i + 1}
        </text>,
      );
    }
  }

  return (
    <svg className="bb-ie__grid bb-ie-sheet__overlay" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden>
      {marks}
      <path d={lines.join(' ')} className="bb-ie-sheet__line" />
    </svg>
  );
}
