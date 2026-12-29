import { memo, useEffect, useRef, useState } from 'react';
import {
  MODULAR_SHAPES,
  SHAPE_LABELS,
  SHAPE_PARAM_FIELDS,
  shapeDimensionsEu,
} from '../../geometry/modularPiece/shapes.js';
import { measureMenuOptions } from './measurePreviewMaps.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { IconReload } from '../../ui/icons.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { rowErrors, rowName } from './draftStore.js';
import { PieceMenuSelect } from './PieceMenuSelect.jsx';
import { PreviewActionButtons } from './PreviewActionButtons.jsx';
import { THUMBNAIL_SIZE_PX } from './thumbnailRenderer.js';
import { usePreviewOrbit } from './usePreviewOrbit.js';

export const ROW_HEIGHT_PX = 160;

function PieceThumbnail({ row, renderer, onOpenPreview, mapsEpoch }) {
  const canvasRef = useRef(null);
  const { locked, yaw, reset, rotate, toggleLock, dragHandlers } = usePreviewOrbit(row.shape);

  useEffect(() => {
    renderer?.draw(canvasRef.current, row, { yaw, isometric: locked });
  }, [renderer, row, yaw, locked, mapsEpoch]);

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
          {...dragHandlers}
        />
        <PreviewActionButtons
          locked={locked}
          onToggleLock={toggleLock}
          onRotate={rotate}
          onReset={reset}
        />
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
      {...helpProps('modularPiece.name')}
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
      <span className="bb-modpiece__readonly" {...helpProps('modularPiece.customSize')}>
        {row.params.geometry ? `${size.x} × ${size.y} × ${size.z} eu` : 'No geometry captured'}
      </span>
    );
  }
  return SHAPE_PARAM_FIELDS[row.shape].map((field) => (
    <label key={field.key} className={`bb-modpiece__field${field.kind === 'choice' ? ' bb-modpiece__field--choice' : ''}`} title={field.title}>
      <span className="bb-field__label">{field.label}</span>
      {field.kind === 'choice' ? (
        <PieceMenuSelect
          value={row.params[field.key]}
          ariaLabel={field.title}
          helpId="modularPiece.archType"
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
          {...helpProps('modularPiece.dimension')}
          onChange={(value) => store.previewRow(row.id, { params: { [field.key]: value } })}
          onCommit={() => store.commitPreview('Change dimension')}
          onCancel={() => store.cancelPreview()}
        />
      )}
    </label>
  ));
}

function PieceRowImpl({ row, selected, store, renderer, onOpenPreview, mapsEpoch }) {
  const errors = rowErrors(row);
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
        {...helpProps('modularPiece.select')}
      />
      <PieceThumbnail row={row} renderer={renderer} onOpenPreview={onOpenPreview} mapsEpoch={mapsEpoch} />
      <div className="bb-modpiece__body">
        <div className="bb-modpiece__topline">
          <label className="bb-modpiece__field bb-modpiece__shape">
            <span className="bb-field__label">Shape</span>
            <PieceMenuSelect
              value={row.shape}
              ariaLabel="Shape"
              helpId="modularPiece.shape"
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
              <span className="bb-field__label bb-modpiece__field-label">Name</span>
              {row.autoName ? (
                <span className="bb-modpiece__hint">Automatic</span>
              ) : null}
            </span>
            <div className="bb-modpiece__namerow">
              <NameInput row={row} onRename={(name) => update({ name }, 'Rename piece')} />
              {row.autoName ? null : (
                <button
                  type="button"
                  className="bb-btn bb-btn--icon"
                  title="Use automatic name"
                  aria-label="Use automatic name"
                  {...helpProps('modularPiece.autoName')}
                  onClick={() => update({ autoName: true }, 'Automatic name')}
                >
                  <IconReload />
                </button>
              )}
            </div>
          </div>
          <label className="bb-modpiece__field bb-modpiece__material">
            <span className="bb-field__label">Material</span>
            <PieceMenuSelect
              value={row.grid.measure}
              ariaLabel="Grid material"
              helpId="modularPiece.material"
              options={measureMenuOptions()}
              onChange={(measure) => update({ grid: { measure } }, 'Change measuring texture')}
            />
          </label>
        </div>
        {errors.length ? <span className="bb-modpiece__error" title={errors.join('\n')}>{errors[0]}</span> : null}
      </div>
    </div>
  );
}

export const PieceRow = memo(PieceRowImpl);
