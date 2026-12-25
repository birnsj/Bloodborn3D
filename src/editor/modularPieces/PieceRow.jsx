import { memo, useEffect, useRef, useState } from 'react';
import {
  MODULAR_SHAPES,
  SHAPE_LABELS,
  SHAPE_PARAM_FIELDS,
  shapeDimensionsEu,
} from '../../geometry/modularPiece/shapes.js';
import {
  GRID_SPACINGS,
  GRID_STYLES,
  GRID_STYLE_LABELS,
  TEXEL_DENSITIES,
} from '../../materials/modularGridSpec.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { rowErrors, rowName } from './draftStore.js';
import { PieceMenuSelect } from './PieceMenuSelect.jsx';
import { PREVIEW_YAW_STEP, previewYaw, THUMBNAIL_SIZE_PX } from './thumbnailRenderer.js';

export const ROW_HEIGHT_PX = 132;

function PieceThumbnail({ row, renderer, onOpenPreview }) {
  const canvasRef = useRef(null);
  const dragRef = useRef(null);
  const facing = previewYaw(row.shape);
  const [locked, setLocked] = useState(true);
  const [yaw, setYaw] = useState(facing);
  const [seenShape, setSeenShape] = useState(row.shape);
  if (seenShape !== row.shape) {
    setSeenShape(row.shape);
    setYaw(facing);
    setLocked(true);
  }

  useEffect(() => {
    renderer?.draw(canvasRef.current, row, { yaw, isometric: locked });
  }, [renderer, row, yaw, locked]);

  const resetPreview = () => {
    setYaw(previewYaw(row.shape));
    setLocked(true);
  };

  return (
    <div className="bb-modpiece__preview-cell">
      <div className="bb-modpiece__preview">
        <canvas
          ref={canvasRef}
          className={`bb-modpiece__thumb${locked ? ' is-locked' : ''}`}
          width={THUMBNAIL_SIZE_PX}
          height={THUMBNAIL_SIZE_PX}
          aria-label={`${SHAPE_LABELS[row.shape]} preview`}
          onDoubleClick={() => onOpenPreview?.(row.id)}
          {...helpProps('modularPiece.previewOpen')}
          onPointerDown={(e) => {
            if (locked || e.button !== 0) return;
            dragRef.current = { x: e.clientX, yaw };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const drag = dragRef.current;
            if (drag) setYaw(drag.yaw - (e.clientX - drag.x) * 0.02);
          }}
          onPointerUp={() => { dragRef.current = null; }}
          onPointerCancel={() => { dragRef.current = null; }}
        />
        <div className="bb-modpiece__preview-actions">
          <button
            type="button"
            className={`bb-modpiece__lock${locked ? ' is-locked' : ''}`}
            aria-pressed={locked}
            aria-label={locked ? 'Unlock preview' : 'Lock preview to isometric'}
            title={locked ? 'Unlock preview' : 'Lock preview to isometric'}
            {...helpProps('modularPiece.previewLock')}
            onClick={() => {
              setLocked((on) => {
                if (!on) setYaw(previewYaw(row.shape));
                return !on;
              });
            }}
          >
            {locked ? 'Locked' : 'Lock'}
          </button>
          <button
            type="button"
            className="bb-modpiece__lock"
            aria-label="Rotate preview"
            title="Rotate preview"
            {...helpProps('modularPiece.previewRotate')}
            onClick={() => setYaw((current) => current + PREVIEW_YAW_STEP)}
          >
            Rotate
          </button>
          <button
            type="button"
            className="bb-modpiece__lock"
            aria-label="Reset preview"
            title="Reset preview"
            {...helpProps('modularPiece.previewReset')}
            onClick={resetPreview}
          >
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}

function NameInput({ row, onRename }) {
  const [draft, setDraft] = useState(null);
  return (
    <input
      className="bb-input"
      aria-label="Name"
      value={draft ?? rowName(row)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null && draft !== rowName(row)) onRename(draft);
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') setDraft(null);
      }}
    />
  );
}

function DimensionFields({ row, store }) {
  if (row.shape === 'custom') {
    const size = shapeDimensionsEu(row.shape, row.params);
    return (
      <span className="bb-modpiece__readonly">
        {row.params.geometry ? `${size.x} × ${size.y} × ${size.z} eu` : 'No geometry captured'}
      </span>
    );
  }
  return SHAPE_PARAM_FIELDS[row.shape].map((field) => (
    <label key={field.key} className={`bb-modpiece__field${field.kind === 'choice' ? ' bb-modpiece__field--choice' : ''}`} title={field.title}>
      <span>{field.label}</span>
      {field.kind === 'choice' ? (
        <PieceMenuSelect
          value={row.params[field.key]}
          ariaLabel={field.title}
          options={field.choices.map((choice) => ({ value: choice, label: choice }))}
          onChange={(choice) => store.updateRows([row.id], { params: { [field.key]: choice } })}
        />
      ) : (
        <ScrubNumberInput
          value={row.params[field.key]}
          step={field.step}
          min={field.min}
          max={field.max}
          aria-label={field.title}
          onChange={(value) => store.previewRow(row.id, { params: { [field.key]: value } })}
          onCommit={() => store.commitPreview('Change dimension')}
          onCancel={() => store.cancelPreview()}
        />
      )}
    </label>
  ));
}

function PieceRowImpl({ row, selected, store, renderer, onPickColor, onOpenPreview }) {
  const errors = rowErrors(row);
  const solid = row.grid.style === 'solid';
  const update = (patch, label) => store.updateRows([row.id], patch, label);

  return (
    <div
      className={`bb-modpiece__row${selected ? ' is-selected' : ''}${errors.length ? ' is-invalid' : ''}`}
      style={{ height: ROW_HEIGHT_PX }}
      role="row"
    >
      <input
        type="checkbox"
        checked={selected}
        aria-label={`Select ${rowName(row)}`}
        onChange={() => {}}
        onClick={(e) => store.select(row.id, { checked: e.currentTarget.checked, range: e.shiftKey })}
      />
      <PieceThumbnail row={row} renderer={renderer} onOpenPreview={onOpenPreview} />
      <div className="bb-modpiece__body">
        <div className="bb-modpiece__topline">
          <label className="bb-modpiece__field bb-modpiece__shape">
            <span>Shape</span>
            <PieceMenuSelect
              value={row.shape}
              ariaLabel="Shape"
              options={MODULAR_SHAPES.map((shape) => ({
                value: shape,
                label: SHAPE_LABELS[shape],
                disabled: shape === 'custom' && !row.params.geometry,
              }))}
              onChange={(shape) => update({ shape }, 'Change shape')}
            />
          </label>
          <div className="bb-modpiece__dims">
            <DimensionFields row={row} store={store} />
          </div>
        </div>
        <div className="bb-modpiece__botline">
          <div className="bb-modpiece__name">
            <span className="bb-modpiece__nameline">
              <span className="bb-modpiece__field-label">Name</span>
              {row.autoName ? (
                <span className="bb-modpiece__hint">Automatic</span>
              ) : (
                <button type="button" className="bb-modpiece__link" onClick={() => update({ autoName: true }, 'Automatic name')}>
                  Use automatic name
                </button>
              )}
            </span>
            <NameInput row={row} onRename={(name) => update({ name }, 'Rename piece')} />
          </div>
          <label className="bb-modpiece__field bb-modpiece__color">
            <span>Color</span>
            <button
              type="button"
              className="bb-modpiece__swatch"
              style={{ background: row.color }}
              aria-label={`Color ${row.color}`}
              onClick={async () => {
                const color = await onPickColor(row.color);
                if (color) update({ color }, 'Change color');
              }}
            />
          </label>
          <label className="bb-modpiece__field bb-modpiece__material">
            <span>Material</span>
            <PieceMenuSelect
              value={row.grid.style}
              ariaLabel="Grid material"
              options={GRID_STYLES.map((style) => ({ value: style, label: GRID_STYLE_LABELS[style] }))}
              onChange={(style) => update({ grid: { style } }, 'Change grid material')}
            />
          </label>
          <label className="bb-modpiece__field bb-modpiece__spacing-field">
            <span>Spacing</span>
            <PieceMenuSelect
              value={row.grid.spacingEu}
              disabled={solid}
              ariaLabel="Grid spacing"
              options={GRID_SPACINGS.map((spacing) => ({ value: spacing, label: `${spacing} eu` }))}
              onChange={(spacingEu) => update({ grid: { spacingEu } }, 'Change grid spacing')}
            />
          </label>
          <label className="bb-modpiece__field bb-modpiece__density">
            <span>Density</span>
            <PieceMenuSelect
              value={row.grid.texelsPerMeter}
              disabled={solid}
              ariaLabel="Texel density"
              options={TEXEL_DENSITIES.map((density) => ({ value: density, label: `${density} px/m` }))}
              onChange={(texelsPerMeter) => update({ grid: { texelsPerMeter } }, 'Change texel density')}
            />
          </label>
        </div>
        {errors.length ? <span className="bb-modpiece__error" title={errors.join('\n')}>{errors[0]}</span> : null}
      </div>
    </div>
  );
}

export const PieceRow = memo(PieceRowImpl);
