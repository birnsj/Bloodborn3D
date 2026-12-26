/** Virtualized rows: only the visible ones are mounted, so hundreds stay responsive. */
import { useEffect, useRef, useState } from 'react';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { PieceRow, ROW_HEIGHT_PX } from './PieceRow.jsx';

const OVERSCAN = 3;
const FALLBACK_VIEW_PX = 600;

const COLUMNS = [
  'Preview', 'Shape, dimensions, name, and look',
];

export function PieceList({ rows, selected, store, renderer, onPickColor, onOpenPreview, scrollToEndToken }) {
  const scrollRef = useRef(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewHeight, setViewHeight] = useState(FALLBACK_VIEW_PX);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => setViewHeight(element.clientHeight || FALLBACK_VIEW_PX));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = scrollRef.current;
    if (element && scrollToEndToken) element.scrollTop = element.scrollHeight;
  }, [scrollToEndToken]);

  const start = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT_PX) - OVERSCAN);
  const end = Math.min(rows.length, Math.ceil((scrollTop + viewHeight) / ROW_HEIGHT_PX) + OVERSCAN);
  const allSelected = rows.length > 0 && selected.size === rows.length;

  return (
    <div
      ref={scrollRef}
      className="bb-modpiece__scroll"
      role="table"
      aria-rowcount={rows.length + 1}
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
    >
      <div className="bb-modpiece__header" role="row">
        <input
          type="checkbox"
          aria-label="Select all"
          checked={allSelected}
          onChange={(e) => store.selectAll(e.target.checked)}
          {...helpProps('modularPiece.selectAll')}
        />
        {COLUMNS.map((column) => <span key={column} role="columnheader">{column}</span>)}
      </div>
      {rows.length === 0 ? (
        <p className="bb-modpiece__empty">No pieces yet. Use Add Piece to start a set.</p>
      ) : (
        <div className="bb-modpiece__spacer" style={{ height: rows.length * ROW_HEIGHT_PX }}>
          {/* Padding, not a transform: a transformed ancestor makes the native
              Material, Spacing, and Density menus open in the wrong place. */}
          <div style={{ paddingTop: start * ROW_HEIGHT_PX }}>
            {rows.slice(start, end).map((row) => (
              <PieceRow
                key={row.id}
                row={row}
                selected={selected.has(row.id)}
                store={store}
                renderer={renderer}
                onPickColor={onPickColor}
                onOpenPreview={onOpenPreview}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
