import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { GRID_SIZES } from './gridSnap.js';
import {
  ZOOM_SLIDER_MAX,
  ZOOM_SLIDER_MIN,
  sliderToZoom,
  zoomToSlider,
} from './viewTransform.js';

/** Zoom, Fit and 100% for the preview (wheel and background drag do the same on the picture). */
export function ViewSection({ ready, zoom, percent, onZoom, onFit, onActual }) {
  return (
    <Collapsible title="View" storageKey="imageEditor.view">
      <div className="bb-ie__group">
        <label className="bb-ie-slider bb-ie-slider--zoom">
          <span className="bb-ie-slider__label">Zoom</span>
          <input
            type="range"
            min={ZOOM_SLIDER_MIN}
            max={ZOOM_SLIDER_MAX}
            step={0.01}
            value={zoomToSlider(zoom)}
            disabled={!ready}
            aria-label="Preview zoom"
            onChange={(e) => onZoom(sliderToZoom(e.target.value))}
            {...helpProps('imageEdit.zoom')}
          />
          <output>{percent}%</output>
        </label>
        <div className="bb-ie__row">
          <button type="button" className="bb-ie__btn" disabled={!ready} onClick={onFit} {...helpProps('imageEdit.fitView')}>Fit</button>
          <button type="button" className="bb-ie__btn" disabled={!ready} onClick={onActual} {...helpProps('imageEdit.actualSize')}>100%</button>
        </div>
        <p className="bb-muted bb-ie__hint">Wheel to zoom. Drag the background to pan.</p>
      </div>
    </Collapsible>
  );
}

/** Grid size, whether to draw it, and whether the crop box and Select Region snap to it. */
export function GridSnapSection({
  ready, showGrid, onShowGrid, gridPx, onGridPx, snapOn, onSnap, gridHidden,
}) {
  return (
    <Collapsible title="Grid &amp; Snap" storageKey="imageEditor.grid">
      <div className="bb-ie__group">
        <label className="bb-ie__check" {...helpProps('imageEdit.showGrid')}>
          <input type="checkbox" checked={showGrid} disabled={!ready} onChange={(e) => onShowGrid(e.target.checked)} />
          <span>Show grid</span>
        </label>
        <label className="bb-ie-field" {...helpProps('imageEdit.gridSize')}>
          <span>Grid</span>
          <select value={gridPx} disabled={!ready} onChange={(e) => onGridPx(Number(e.target.value))}>
            {GRID_SIZES.map((n) => <option key={n} value={n}>{n} px</option>)}
          </select>
        </label>
        <label className="bb-ie__check" {...helpProps('imageEdit.snap')}>
          <input type="checkbox" checked={snapOn} disabled={!ready} onChange={(e) => onSnap(e.target.checked)} />
          <span>Snap crop to grid</span>
        </label>
        {showGrid && gridHidden ? (
          <p className="bb-muted bb-ie__hint">The grid is too fine to draw at this zoom. Zoom in to see it.</p>
        ) : null}
      </div>
    </Collapsible>
  );
}
